<script lang="ts">
    import { fromAction } from "svelte/attachments";


    import { tooltip } from "src/ui/tooltip";
    import Creature from "./Creature.svelte";
    import { getContext } from "svelte";
    import Filters from "../filters/Filters.svelte";
    import { Menu, setIcon } from "obsidian";
    import Pagination from "./Pagination.svelte";
    import { createFilterStore, NAME_FILTER_ID, FilterType, type Filter, type BuiltFilterStore } from "../../stores/filter/filter";
    import { SortFunctions } from "../../builder.types";
    import { getId } from "src/utils/creature";

    import type { BuiltTableStore } from "../../stores/table/table";
    import { HeadersModal } from "src/builder/stores/table/headers-modal";
    import { FiltersModal } from "src/builder/stores/filter/filters-modal";
    import type InitiativeTracker from "src/main";
    import validateBuilder from "../../stores/filter/generated-filter-validator";

    const table = getContext<BuiltTableStore>("table");
    const { sortDir, allHeaders, creatures } = table;
    const filterStore = getContext<BuiltFilterStore>("filters");
    const { filtered, layout } = filterStore;
    const plugin = getContext<InitiativeTracker>("plugin");

    let slice = $state(50);

    const sortUp = (node: HTMLElement) => {
        setIcon(node, "chevron-up");
    };
    const sortDown = (node: HTMLElement) => {
        setIcon(node, "chevron-down");
    };

    function addPathfinderFields() {
        const fields = [
            { field: "pf2.level", text: "Level", type: SortFunctions.CONVERT_FRACTION },
            { field: "pf2.type", text: "Category", type: SortFunctions.LOCAL_COMPARE },
            { field: "pf2.traits", text: "Traits", type: SortFunctions.LOCAL_COMPARE }
        ];
        const headers = $table.map(header => header.toState());
        const missing = fields.filter(f => !headers.some(h => h.field === f.field));
        if (missing.length) table.setHeadersFromState([...headers, ...missing]);
        const additions: Filter[] = [];
        for (const { field, text } of fields) {
            if ([...filterStore.filterMap.values()].some(f => f.fields.includes(field))) continue;
            const base = { text, id: getId(), fields: [field], derive: true };
            additions.push(field === "pf2.level"
                ? { ...base, type: FilterType.Range, options: [-1, 25] }
                : { ...base, type: FilterType.Options, options: [] });
        }
        if (additions.length) filterStore.appendGroup(additions);
    }

    const settingsMenu = (evt: MouseEvent) => {
        const menu = new Menu();
        if (plugin.data.rpgSystem === "pathfinder2e") {
            menu.addItem(item => item.setTitle("Add PF2e columns and filters").onClick(addPathfinderFields));
        }
        menu.addItem((item) => {
            item.setTitle("Edit Headers").onClick(() => {
                openHeadersModal();
            });
        })
            .addItem((item) => {
                item.setTitle("Edit Filters").onClick(() => {
                    openFiltersModal();
                });
            })
            .addSeparator()
            .addItem((item) => {
                item.setTitle("Export").onClick(() => {
                    const link = createEl("a");
                    const file = new Blob(
                        [JSON.stringify(plugin.data.builder)],
                        {
                            type: "application/json"
                        }
                    );
                    const url = URL.createObjectURL(file);
                    link.href = url;
                    link.download = `initiative-tracker-encounter-builder.json`;
                    try { link.click(); } finally { URL.revokeObjectURL(url); }
                });
            })
            .addItem((item) => {
                item.setTitle("Import").onClick(chooseImport);
            });
        menu.showAtMouseEvent(evt);
    };
    let importing = false;
    let importFeedback = $state("");
    let importFailed = $state(false);

    function showImportFeedback(message: string, failed = true) {
        importFailed = failed;
        importFeedback = message;
    }

    function chooseImport() {
        if (importing) return;
        const input = createEl("input", { attr: { type: "file", accept: ".json" } });
        input.addEventListener("change", () => {
            const file = input.files?.item(0);
            if (!file || importing) return;
            importSettings(file).catch((error: unknown) => {
                console.error("Could not refresh the builder after import.", error);
                showImportFeedback("The settings were saved, but the builder could not refresh. Reopen the builder.");
            });
        }, { once: true });
        input.click();
    }

    async function importSettings(file: File) {
        importing = true;
        importFeedback = "";
        try {
            let data: unknown;
            try {
                data = JSON.parse(await file.text());
            } catch (error) {
                showImportFeedback(error instanceof SyntaxError
                    ? "This file is not valid JSON."
                    : "Could not read the import file.");
                return;
            }
            if (!validateBuilder(data)) {
                showImportFeedback("This file does not match the supported builder settings format.");
                return;
            }
            const groups = data.filters?.layout ?? [];
            const duplicateGroup = new Set(groups.map((group) => group.id)).size !== groups.length;
            const duplicateInGroup = groups.some(({ nested }) => new Set(nested.map((item) => item.id)).size !== nested.length);
            if (duplicateGroup || duplicateInGroup) {
                showImportFeedback("This file has duplicate filter layout IDs.");
                return;
            }
            const definitions = data.filters?.filters ?? [];
            const ids = new Set(definitions.map((filter) => filter.id));
            if (ids.size !== definitions.length) {
                showImportFeedback("This file has duplicate filter definitions.");
                return;
            }
            ids.add(NAME_FILTER_ID);
            if (groups.some(({ nested }) => nested.some(({ id }) => !ids.has(id)))) {
                showImportFeedback("This file’s layout refers to a missing filter.");
                return;
            }
            try {
                await plugin.importBuilderSettings(data);
            } catch (error) {
                console.error("Could not save the imported builder settings.", error);
                showImportFeedback("Could not save the imported builder settings. Your previous settings were kept.");
                return;
            }
            table.reloadHeaders();
            filterStore.resetLayout(false, false);
            showImportFeedback("Builder settings imported.", false);
        } finally {
            importing = false;
        }
    }

    const openFiltersModal = () => {
        const draft = createFilterStore(creatures, {
            data: { builder: structuredClone(plugin.data.builder) },
            saveSettingsWithNotice() {}
        });
        new FiltersModal(plugin.app, draft, filterStore.applyDraft).open();
    };
    const openHeadersModal = () => {
        new HeadersModal(plugin.app, $table.map(t => t.toState()), table.setHeadersFromState).open();
    };

    // Sort toggles mutate the original TableHeader, including when the direction stays ascending.
    let headerRows = $derived($allHeaders.map(header => ({ header, active: header.active })));
    let page = $state(1);
    let pages = $derived(Math.ceil($filtered.length / slice));
    $effect.pre(() => {
        page = Math.max(1, Math.min(page, pages));
    });
</script>

<h3 class="builder-section-heading">Bestiary</h3>
<div class="filters">
    <Filters onSettings={(evt) => settingsMenu(evt)} />
</div>
{#if importFeedback}
    <div class="import-feedback">
        <span role={importFailed ? "alert" : "status"}>{importFeedback}</span>
        <button type="button" aria-label="Dismiss import message" onclick={() => importFeedback = ""}>×</button>
    </div>
{/if}

{#if !$filtered.length}
    <p class="no-creatures">{$creatures.length ? 'No creatures match your filters.' : 'No bestiary creatures available.'}</p>
{:else if $allHeaders.length}
    <div class="bestiary-scroll" role="region" aria-label="Bestiary results">
    <table>
        <thead>
            <tr>
                {#each headerRows as { header, active } (header.id)}
                    <th aria-sort={active ? ($sortDir ? 'ascending' : 'descending') : 'none'}>
                        <button type="button" class="table-header"
                            {@attach fromAction(tooltip, () => (header.field === "xp" ? "XP per creature. Click to sort by XP." : `Sort by ${header.text}`))}
                            onclick={() => table.sort(header)}>
                            <span class="table-header-content">{header.text}</span>
                            {#if active}
                                {#if $sortDir}
                                    <div class="has-icon" {@attach fromAction(sortUp)}></div>
                                {:else}
                                    <div class="has-icon" {@attach fromAction(sortDown)}></div>
                                {/if}
                            {/if}
                        </button>
                    </th>
                {/each}
            </tr>
        </thead>
        <tbody>
            {#each $filtered.slice((page - 1) * slice, page * slice) as creature}
                <Creature {creature} />
            {/each}
        </tbody>
    </table>
    </div>
{/if}

{#if pages > 1}
<Pagination
    {slice}
    {page}
    {pages}
    onSlice={(evt) => { slice = evt; page = 1; }}
    onPrevious={() => (page = page - 1)}
    onNext={() => (page = Math.min(page + 1, pages))}
    onPage={(evt) => (page = evt)}
/>
{/if}

<style scoped>
    .filters {
        margin:0.55rem 0;
    }
    .import-feedback {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.5rem;
        margin-bottom: 0.55rem;
    }
    .table-header {
        display: flex;
        gap:0.25rem; align-items:center; padding:0.3rem 0.45rem; box-shadow:none; background:transparent;
    }

    .has-icon {
        display: flex;
        align-items: center;
    }

    table {
        width: 100%;
    }
    .bestiary-scroll { overflow-x:auto; max-width:100%; }
    .no-creatures { color:var(--text-muted); }
</style>
