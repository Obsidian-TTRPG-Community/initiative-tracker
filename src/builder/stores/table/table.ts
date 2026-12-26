import { type Updater, derived, get, writable } from "svelte/store";
import {
    SortFunctions,
    type TableHeaderState
} from "src/builder/builder.types";
import { type SRDMonster } from "src/types/creatures";
import { convertFraction, getRpgSystem } from "../../../utils";
import { players } from "../players";
import type InitiativeTracker from "../../../main";
import { copy } from "fast-copy";
import { getId } from "../../../utils/creature";
import { bestiaryValue } from "../bestiary-value";

export const playerCount = writable(0);

export class TableHeader {
    public active: boolean;
    id = getId();
    constructor(
        public text: string,
        public field: string,
        public type: SortFunctions,
        public func?: string
    ) {}
    public sortAsc(a: SRDMonster, b: SRDMonster) {
        if (this.type === SortFunctions.CONVERT_FRACTION) {
            const first = convertFraction(bestiaryValue(a, this.field) ?? 0);
            const second = convertFraction(bestiaryValue(b, this.field) ?? 0);
            return (Number.isFinite(first) ? first : 0) -
                (Number.isFinite(second) ? second : 0);
        }
        // Scripted and unknown legacy types use the linked field's text.
        return String(bestiaryValue(a, this.field) ?? "").localeCompare(String(bestiaryValue(b, this.field) ?? ""));
    }

    public sortDesc(a: SRDMonster, b: SRDMonster) {
        return this.sortAsc(b, a);
    }

    public toState(): TableHeaderState {
        return {
            text: this.text,
            field: this.field,
            type: this.type,
            ...(typeof this.func === "string" ? { func: this.func } : {})
        };
    }

    public static fromState(this: void, state: TableHeaderState): TableHeader {
        return new TableHeader(state.text, state.field, state.type, state.func);
    }
    public static get defaultState() {
        return {
            text: "",
            field: "",
            type: SortFunctions.LOCAL_COMPARE
        };
    }
}

export const DEFAULT_HEADERS: TableHeaderState[] = [
    {
        text: "CR",
        field: "cr",
        type: SortFunctions.CONVERT_FRACTION
    },
    {
        text: "XP",
        field: "xp",
        type: SortFunctions.CONVERT_FRACTION
    },
    {
        text: "Type",
        field: "type",
        type: SortFunctions.LOCAL_COMPARE
    },
    {
        text: "Size",
        field: "size",
        type: SortFunctions.LOCAL_COMPARE
    },
    {
        text: "Alignment",
        field: "alignment",
        type: SortFunctions.LOCAL_COMPARE
    }
];

export const NAME_HEADER = TableHeader.fromState({
    text: "Name",
    field: "name",
    type: SortFunctions.LOCAL_COMPARE
});

export type BuiltTableStore = ReturnType<typeof createTable>;
export function createTable(plugin: InitiativeTracker, monsters: SRDMonster[]) {
    if (!plugin.data.builder) {
        plugin.data.builder = {
            sidebarIcon: true,
            showParty: true,
            showXP: true
        };
    }
    if (!plugin.data.builder.headers) {
        plugin.data.builder.headers = copy(DEFAULT_HEADERS);
    }
    if (!plugin.data.builder.xpColumnAdded) {
        const headers = plugin.data.builder.headers;
        if (!headers.some((header) => header.field === "xp")) {
            const position = headers.findIndex((header) => header.field === "cr");
            headers.splice(position < 0 ? headers.length : position + 1, 0,
                copy(DEFAULT_HEADERS.find((header) => header.field === "xp")));
        }
        plugin.data.builder.xpColumnAdded = true;
        plugin.saveSettingsWithNotice();
    }

    const store = writable<TableHeader[]>(
        plugin.data.builder.headers.map((h) => TableHeader.fromState(h))
    );
    const { subscribe, set, update } = store;
    const creatures = writable<SRDMonster[]>(copy(monsters));
    const xpFor = (creature: SRDMonster, levels = get(players.levels)): number | null => {
        const system = getRpgSystem(plugin);
        // CR-based systems do not express their difficulty values in XP.
        const value = system.valueUnit === "XP" ? system.getCreatureDifficulty(creature, levels) : creature.xp;
        return typeof value === "number" && Number.isFinite(value) ? value : null;
    };

    const sortDir = writable(true); //true == asc, false == des
    const allHeaders = derived(store, (headers) => {
        return [NAME_HEADER, ...headers];
    });
    const sortCreatures = (rows: SRDMonster[], field: TableHeader) => {
        const ascending = get(sortDir);
        if (field.field === "xp" && field.type === SortFunctions.CONVERT_FRACTION) {
            const levels = get(players.levels);
            const experience = new Map(rows.map((creature) => [creature, xpFor(creature, levels)]));
            return rows.sort((a, b) => {
                const first = experience.get(a), second = experience.get(b);
                if (first === null) return second === null ? 0 : 1;
                if (second === null) return -1;
                return (first - second) * (ascending ? 1 : -1);
            });
        }
        return rows.sort(ascending ? field.sortAsc.bind(field) : field.sortDesc.bind(field));
    };
    const sort = (field: TableHeader) =>
        update((headers) => {
            if (field.active) {
                sortDir.update((v) => !v);
            } else {
                const curr = get(allHeaders).find((h) => h.active);
                if (curr) curr.active = false;
                field.active = true;
                sortDir.set(true);
            }

            creatures.update((rows) => sortCreatures(rows, field));
            return headers;
        });
    function updateAndSave(updater: Updater<TableHeader[]>): void {
        update(updater);
        plugin.saveSettingsWithNotice();
    }
    return {
        allHeaders,
        subscribe,
        set,
        update,
        sort,
        sortDir,
        creatures,
        replaceCreatures: (entries: SRDMonster[]) => {
            monsters = entries;
            const next = copy(entries);
            const active = get(allHeaders).find((header) => header.active);
            creatures.set(active ? sortCreatures(next, active) : next);
        },
        xpFor,
        reloadHeaders: () => {
            NAME_HEADER.active = false;
            sortDir.set(true);
            set((plugin.data.builder.headers ?? DEFAULT_HEADERS).map(TableHeader.fromState));
            creatures.set(copy(monsters));
        },
        reset: () =>
            creatures.update(() => {
                return copy(monsters);
            }),
        setHeadersFromState: (headers: TableHeaderState[]) =>
            updateAndSave((prior) => {
                plugin.data.builder.headers = headers;
                const newHeaders = headers.map((h) => TableHeader.fromState(h));
                const active = prior.findIndex((h) => h.active);
                if (active >= 0 && active < newHeaders.length) {
                    newHeaders[active].active = true;
                }
                return newHeaders;
            }),
        resetToDefault: () =>
            updateAndSave(() => {
                plugin.data.builder.headers = copy(DEFAULT_HEADERS);
                return plugin.data.builder.headers.map((h) =>
                    TableHeader.fromState(h)
                );
            })
    };
}

