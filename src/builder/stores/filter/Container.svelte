<script lang="ts">
    import { createEventDispatcher, onDestroy, setContext } from "svelte";
    import {
        type BuiltFilterStore,
        DEFAULT_NEW_FILTER,
        type FilterLayout
    } from "./filter";
    import Filters from "./Filters.svelte";
    import { Setting, type App } from "obsidian";
    import copy from "fast-copy";
    import { getId } from "src/utils/creature";

    export let filterStore: BuiltFilterStore;
    export let ownerApp: App;
    const { layout, filters } = filterStore;
    const dispatch = createEventDispatcher<{
        cancel: null;
        save: FilterLayout;
    }>();

    setContext<BuiltFilterStore>("filterStore", filterStore);
    setContext<App>("initiative-tracker-modal-app", ownerApp);

    $: copied = copy($layout);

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

<div use:reset />
<div use:add />

{#key copied}
    {#each copied as block}
        <Filters
            layout={copied}
            {block}
            inline={true}
            on:update={() => copied = [...copied]}
        />
    {/each}
{/key}
<div class="cancel-button">
    <button type="button" on:click={() => dispatch("cancel")}>Cancel</button>
    <button type="button" class="mod-cta" on:click={() => dispatch("save", copied)}>Save filters</button>
</div>
