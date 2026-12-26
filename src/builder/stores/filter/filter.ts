import { copy } from "fast-copy";
import { bestiaryValue } from "../bestiary-value";
import type { SRDMonster } from "src/types/creatures";
import { prepareSimpleSearch } from "obsidian";
import type InitiativeTracker from "src/main";
import { convertFraction } from "src/utils";
import { getId } from "src/utils/creature";
import {
    derived,
    get,
    type Readable,
    type Updater,
    type Writable,
    writable
} from "svelte/store";

export enum FilterType {
    Range,
    Search,
    Options
}

interface BaseFilter {
    type: FilterType;
    fields: string[];
    text: string;
    id: string;
    derive: boolean;
    contextual?: boolean;
}
interface RangeFilter extends BaseFilter {
    type: FilterType.Range;
    options: [number, number];
}
interface OptionsFilter extends BaseFilter {
    type: FilterType.Options;
    options: (string | number)[];
}
interface StringFilter extends BaseFilter {
    type: FilterType.Search;
    options: string;
}
export type Filter = RangeFilter | OptionsFilter | StringFilter;
export const DEFAULT_NEW_FILTER: Filter = {
    type: FilterType.Search,
    fields: [],
    text: "New Filter",
    options: "",
    id: getId(),
    derive: false
};

interface BaseFilterStore<T extends Filter, S> extends Writable<T["options"]> {
    isDefault: Readable<boolean>;
    getIsDefault: () => boolean;
    reset: () => void;
    compare: (value: S) => boolean;
    filter: Filter;
    type: T["type"];
    options: T["options"];
    text: T["text"];
}
export interface RangeFilterStore
    extends BaseFilterStore<RangeFilter, number | string> {
    type: FilterType.Range;
}
export interface OptionsFilterStore
    extends BaseFilterStore<OptionsFilter, unknown> {
    type: FilterType.Options;
}
export interface StringFilterStore
    extends BaseFilterStore<StringFilter, number | string> {
    type: FilterType.Search;
}

type FilterStore = RangeFilterStore | OptionsFilterStore | StringFilterStore;

type FilterFactory<T extends Filter> = (filter: T) => FilterStore;

const createRangeFilter: FilterFactory<RangeFilter> = (filter) => {
    const store = writable<[number, number]>([...filter.options]);
    const { update, set, subscribe } = store;
    const isDefault = derived(store, (existing) => {
        if (
            filter.options[0] == existing[0] &&
            filter.options[1] == existing[1]
        )
            return true;
        return false;
    });
    return {
        isDefault,
        getIsDefault: () => get(isDefault),

        update,
        set,
        subscribe,

        reset: () => set([...filter.options]),

        compare: (value: number | string) => {
            if (get(isDefault)) return true;
            const values = get(store);
            return (
                convertFraction(value) >= values[0] &&
                convertFraction(value) <= values[1]
            );
        },
        filter,
        ...filter
    };
};

function normalize(value: string | number) {
    return typeof value === "string" ? value.toLowerCase() : value;
}
const createOptionsFilter: FilterFactory<OptionsFilter> = (filter) => {
    const store = writable<OptionsFilter["options"]>([]);
    const { subscribe, set, update } = store;

    const isDefault = derived(store, (existing) => {
        return !existing.length;
    });
    return {
        isDefault,
        getIsDefault: () => get(isDefault),
        subscribe,
        set,
        reset: () => set([]),
        compare: (value: unknown) => {
            if (get(isDefault)) return true;
            const values = get(store);
            if (Array.isArray(value)) {
                return value.some((item: unknown) => (typeof item === "string" || typeof item === "number") && values.includes(normalize(item)));
            }
            return (typeof value === "string" || typeof value === "number") && values.includes(normalize(value));
        },
        update,
        filter,
        ...filter
    };
};

const createStringFilter: FilterFactory<StringFilter> = (filter) => {
    const store = writable("");
    const { subscribe, set, update } = store;

    const isDefault = derived(store, (existing) => {
        return !existing.length;
    });
    let search = prepareSimpleSearch("");
    store.subscribe((value) => (search = prepareSimpleSearch(value)));
    return {
        isDefault,
        getIsDefault: () => get(isDefault),
        subscribe,
        set,
        reset: () => set(""),
        compare: (value: number | string) => {
            if (get(isDefault)) return true;
            return typeof value === "string" && search(value) != null;
        },
        update,
        filter,
        ...filter
    };
};

function getFilterStore(filter: Filter) {
    switch (filter.type) {
        case FilterType.Options:
            return createOptionsFilter(filter);
        case FilterType.Range:
            return createRangeFilter(filter);
        case FilterType.Search:
            return createStringFilter(filter);
    }
}
export type BuiltFilterStore = ReturnType<typeof createFilterStore>;

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
const sortOptions = (values: (string | number)[]) =>
    values.sort((a, b) => collator.compare(String(a), String(b)));

function deriveOptions(filter: Filter, creatures: SRDMonster[]) {
    if (!filter.derive || filter.type === FilterType.Search) return;
    const values = creatures.flatMap(creature => filter.fields.map(field => bestiaryValue(creature, field)));
    if (filter.type === FilterType.Range) {
        const range = values.reduce<[number, number] | undefined>((range, value) => {
            if (typeof value !== "string" && typeof value !== "number") return range;
            const number = convertFraction(value);
            if (!Number.isFinite(number)) return range;
            return range ? [Math.min(range[0], number), Math.max(range[1], number)] : [number, number];
        }, undefined);
        if (range) filter.options = range;
        return;
    }
    const options = new Set<string | number>();
    for (const value of values) {
        if (typeof value === "string") options.add(normalize(value));
        else if (typeof value === "number" && Number.isFinite(value)) options.add(value);
        else if (Array.isArray(value)) {
            for (const item of value as unknown[]) {
                if (typeof item === "string" || (typeof item === "number" && Number.isFinite(item))) {
                    options.add(normalize(item));
                }
            }
        }
    }
    filter.options = sortOptions([...options]);
}

function matches(creature: SRDMonster, filter: FilterStore) {
    // Existing multi-field filters use the first available field, skipping
    // unrelated layouts. A virtual PF2e column applies to every row.
    const field = filter.filter.fields.find(key =>
        key in creature || key === "pf2.type" || key === "pf2.level" || key === "pf2.traits"
    );
    if (field === undefined) return true;
    const value = bestiaryValue(creature, field);
    if (filter.type === FilterType.Options && Array.isArray(value)) return filter.compare(value);
    return (typeof value === "string" || typeof value === "number") && filter.compare(value);
}

export function createFilterStore(
    creatures: Writable<SRDMonster[]>,
    plugin: { data: Pick<InitiativeTracker["data"], "builder">; saveSettingsWithNotice: () => void }
) {
    const buildAndSubscribe = (filter: Filter) => {
        const store = getFilterStore(filter);
        map.set(filter.id, store);
        subscriptions.set(
            filter.id,
            store.subscribe(() => {
                filters$.update((f) => f);
            })
        );
        return store;
    };

    const map = new Map<string, FilterStore>();
    const filters$ = writable(map);
    const filterMap: Map<string, Filter> = new Map();
    filters$.subscribe((f) => {
        filterMap.clear();
        for (const [id, filter] of f) {
            filterMap.set(id, filter.filter);
        }
    });

    const subscriptions = new Map<string, () => void>();
    if (!plugin.data.builder) {
        plugin.data.builder = {
            sidebarIcon: true,
            showParty: true,
            showXP: true
        };
    }
    const getDefaultLayout = () => {
        return copy(
            plugin.data.builder?.filters?.layout ?? ORIGINAL_DEFAULT_LAYOUT
        );
    };
    const getDefaultFilters = () => {
        return copy(plugin.data.builder?.filters?.filters ?? DEFAULT_FILTERS);
    };
    if (!plugin.data.builder.filters) {
        plugin.data.builder.filters = {
            filters: getDefaultFilters(),
            layout: getDefaultLayout()
        };
    }
    const filters = plugin.data.builder?.filters?.filters ?? DEFAULT_FILTERS;
    const layouts = plugin.data.builder?.filters?.layout ?? getDefaultLayout();
    for (const filter of filters) {
        deriveOptions(filter, get(creatures));
        if (filter.id !== NAME_FILTER_ID) buildAndSubscribe(filter);
    }
    const filtered = derived([creatures, filters$], ([creatures, filters$]) => {
        const filters = Array.from(filters$.values());
        const active = filters.filter(filter => !filter.getIsDefault());
        for (const store of filters) {
            if (store.type !== FilterType.Options || !store.filter.derive || !store.filter.contextual) continue;
            const options = { ...store.filter };
            deriveOptions(options, creatures.filter(c => active.every(f => f === store || matches(c, f))));
            store.options = sortOptions([...new Set([...options.options, ...get(store)])]);
        }
        return creatures.filter(c => active.every(f => matches(c, f)));
    });

    const layout = writable(layouts ?? getDefaultLayout());
    const setLayout = (newLayout: FilterLayout) => {
        layout.set(newLayout);
        saveFilters();
    };
    const resetLayout = (useDefaults = false, persist = true) => {
        const next = useDefaults ? copy(DEFAULT_FILTERS) : getDefaultFilters();
        for (const id of map.keys()) if (id !== NAME_FILTER_ID) remove(id, map);
        for (const filter of next) if (filter.id !== NAME_FILTER_ID) add(filter, map);
        filters$.set(map);
        layout.set(useDefaults ? copy(ORIGINAL_DEFAULT_LAYOUT) : getDefaultLayout());
        if (persist) saveFilters();
    };
    function saveFilters() {
        plugin.data.builder.filters = {
            layout: get(layout),
            filters: [...map.values()].map((store) => store.filter)
                .filter((filter) => filter.id !== NAME_FILTER_ID)
        };
        plugin.saveSettingsWithNotice();
    }
    function updateAndSave(updater: Updater<Map<string, FilterStore>>) {
        filters$.update(updater);
        saveFilters();
    }
    const active = derived(filters$, (filters$) => {
        let active = 0;
        for (const filter of filters$.values()) {
            if (!filter.getIsDefault()) {
                active++;
            }
        }
        return active;
    });

    const name: StringFilterStore = buildAndSubscribe(
        NAME_FILTER
    ) as StringFilterStore;

    const add = (filter: Filter, filters: Map<string, FilterStore>) => {
        deriveOptions(filter, get(creatures));
        const store = getFilterStore(filter);
        filters.set(filter.id, store);
        subscriptions.set(
            filter.id,
            store.subscribe(() => filters$.update((f) => f))
        );
        return filters;
    };
    const remove = (filter: string, filters: Map<string, FilterStore>) => {
        filters.delete(filter);
        if (subscriptions.has(filter)) {
            subscriptions.get(filter)();
            subscriptions.delete(filter);
        }
        return filters;
    };
    function refreshOptions(entries: SRDMonster[]) {
        for (const store of map.values()) {
            const { filter } = store;
            if (!filter.derive) continue;
            if (store.type === FilterType.Range && filter.type === FilterType.Range) {
                const wasDefault = store.getIsDefault();
                const selected = get(store);
                deriveOptions(filter, entries);
                store.options = wasDefault ? filter.options : [
                    Math.min(filter.options[0], selected[0]),
                    Math.max(filter.options[1], selected[1])
                ];
                if (wasDefault) store.reset();
                else store.set(selected);
            } else if (store.type === FilterType.Options && filter.type === FilterType.Options) {
                deriveOptions(filter, entries);
                store.options = sortOptions([...new Set([...filter.options, ...get(store)])]);
            }
        }
        filters$.set(map);
    }

    return {
        applyDraft: (nextLayout: FilterLayout, definitions: Map<string, Filter>) => {
            const ids = new Set(nextLayout.flatMap(group => group.nested.map(item => item.id)));
            for (const group of get(layout)) {
                for (const {id} of group.nested) {
                    if (id !== NAME_FILTER_ID && !ids.has(id)) remove(id, map);
                }
            }
            for (const id of ids) {
                const definition = definitions.get(id);
                if (id === NAME_FILTER_ID || !definition ||
                    JSON.stringify(map.get(id)?.filter) === JSON.stringify(definition)) continue;
                remove(id, map);
                add(copy(definition), map);
            }
            filters$.set(map);
            setLayout(copy(nextLayout));
        },
        appendGroup: (filters: Filter[]) => {
            for (const filter of filters) add(filter, map);
            filters$.set(map);
            setLayout([...get(layout), {
                id: getId(), type: "nested",
                nested: filters.map(({id}) => ({id, type: "filter"}))
            }]);
        },
        add: (filter: Filter) =>
            updateAndSave((filters) => add(filter, filters)),
        update: (id: string, newFilter: Filter) =>
            updateAndSave((filters) => {
                remove(id, filters);
                return add(newFilter, filters);
            }),
        remove: (filter: Filter) =>
            updateAndSave((filters) => remove(filter.id, filters)),
        reset: () =>
            updateAndSave((filters) => {
                for (const filter of filters.values()) {
                    filter.reset();
                }
                return filters;
            }),
        active,
        filtered,
        filters: filters$,
        filterMap,

        layout: {
            subscribe: layout.subscribe,
            set: setLayout
        },
        resetLayout,
        refreshOptions,
        getOrDefault(id: string): Filter {
            return filterMap?.get(id) ?? copy(DEFAULT_NEW_FILTER);
        },

        name
    };
}

export const name = writable<string>();

export const NAME_FILTER_ID = "ID_DEFAULT_NAME_FILTER";

const NAME_FILTER: StringFilter = {
    type: FilterType.Search,
    text: "Name",
    fields: ["name"],
    options: "",
    id: NAME_FILTER_ID,
    derive: false
};

export const DEFAULT_FILTERS: Filter[] = [
    {
        type: FilterType.Range,
        text: "CR",
        fields: ["cr"],
        options: [0, 30],
        id: "ID_DEFAULT_CR_FILTER",
        derive: true
    },
    {
        type: FilterType.Options,
        text: "Size",
        fields: ["size"],
        options: [],
        id: "ID_DEFAULT_SIZE_FILTER",
        derive: true
    },
    {
        type: FilterType.Options,
        text: "Type",
        fields: ["type"],
        options: [],
        id: "ID_DEFAULT_TYPE_FILTER",
        derive: true
    },
    {
        type: FilterType.Options,
        text: "Alignment",
        fields: ["alignment"],
        options: [],
        id: "ID_DEFAULT_ALIGNMENT_FILTER",
        derive: true
    }
];

const ORIGINAL_DEFAULT_LAYOUT: FilterLayout = [
    {
        nested: [{ id: "ID_DEFAULT_CR_FILTER", type: "filter" }],
        id: "ID_DEFAULT_NESTED_CR",
        type: "nested"
    },
    {
        id: "ID_DEFAULT_NESTED_LAYOUT",
        type: "nested",
        nested: [
            { id: "ID_DEFAULT_SIZE_FILTER", type: "filter" },
            { id: "ID_DEFAULT_TYPE_FILTER", type: "filter" },
            { id: "ID_DEFAULT_ALIGNMENT_FILTER", type: "filter" }
        ]
    }
];

export type BaseLayoutItem = {
    id: string; //filter id
    type: "filter" | "nested";
};
export type FilterLayoutItem = {
    id: string; //filter id
    type: "filter";
};
export type NestedFilterLayoutItem = BaseLayoutItem & {
    nested: FilterLayoutItem[];
    type: "nested";
};
export type LayoutItem = NestedFilterLayoutItem | FilterLayoutItem;

export type FilterLayout = NestedFilterLayoutItem[];
