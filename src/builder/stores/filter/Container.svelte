<script lang="ts">
    import { untrack } from "svelte";
    import { fromAction } from "svelte/attachments";
    import { onDestroy, setContext } from "svelte";
    import {
        type BuiltFilterStore,
        DEFAULT_NEW_FILTER,
        type FilterLayout
    } from "./filter";
    import Filters from "./Filters.svelte";
    import { Setting, type App } from "obsidian";
    import { copy } from "fast-copy";
    import { getId } from "src/utils/creature";

    interface Props {
        onCancel?: () => void;
        onSave?: (value: FilterLayout) => void;
        filterStore: BuiltFilterStore;
        ownerApp: App;
    }

    let { onCancel, onSave, filterStore, ownerApp }: Props = $props();
    const { layout, filters } = untrack(() => filterStore);

    setContext<BuiltFilterStore>("filterStore", untrack(() => filterStore));
    setContext<App>("initiative-tracker-modal-app", untrack(() => ownerApp));

    let copied = $derived(copy($layout));

    onDestroy(filters.subscribe(() => {
        if (copied) copied = [...copied];
    }));

    const reset = (node: HTMLElement) => {
        new Setting(node)
            .setName("Restore Default Layout")
            .addExtraButton((b) => {
                b.setIcon("reset").onClick(() => {
                    filterStore.resetLayout(true);
                });
            });
    };
    const add = (node: HTMLElement) => {
        new Setting(node).setName("Add New Filter").addExtraButton((b) => {
            b.setIcon("plus-circle").onClick(() => {
                const id = getId();
                const filter = {
                    ...DEFAULT_NEW_FILTER,
                    id
                };
                copied.push({
                    type: "nested",
                    id: getId(),
                    nested: [
                        {
                            type: "filter",
                            id
                        }
                    ]
                });
                filterStore.add(filter);
            });
        });
    };
</script>

<div {@attach fromAction(reset)}></div>
<div {@attach fromAction(add)}></div>

{#key copied}
    {#each copied as block}
        <Filters
            layout={copied}
            {block}
            inline={true}
            onUpdate={() => copied = [...copied]}
        />
    {/each}
{/key}
<div class="cancel-button">
    <button type="button" onclick={() => onCancel?.()}>Cancel</button>
    <button type="button" class="mod-cta" onclick={() => onSave?.(copied)}>Save filters</button>
</div>
