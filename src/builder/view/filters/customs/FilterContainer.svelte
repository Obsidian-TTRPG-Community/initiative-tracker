<script lang="ts">
    import FilterContainer from './FilterContainer.svelte';


    import {
        type BuiltFilterStore,
        FilterType,
        type LayoutItem,
    } from "src/builder/stores/filter/filter";
    import { getContext } from "svelte";
    import Range from "./Range.svelte";
    import Options from "./Options.svelte";
    import Search from "./Search.svelte";

    const filterStore = getContext<BuiltFilterStore>("filters");
    const { filters } = filterStore;
    interface Props {
        layout: LayoutItem;
    }

    let { layout }: Props = $props();

    let filter = $derived.by(() => {
        if ("nested" in layout) return;
        const store = $filters.get(layout.id);
        // Catalogue refreshes replace the options on the same writable.
        // Publish fresh metadata while retaining the selection and subscription.
        return store && { ...store };
    });
</script>

{#if "nested" in layout}
    <div class="nested-filter-container">
        {#each layout.nested as nested}
            <FilterContainer layout={nested} />
        {/each}
    </div>
{:else if filter}
    <div class="filter-container">
        {#if filter.type == FilterType.Range}
            <Range {filter} />
        {/if}
        {#if filter.type == FilterType.Options}
            <Options {filter} />
        {/if}
        {#if filter.type == FilterType.Search}
            <Search {filter} />
        {/if}
    </div>
{/if}

<style scoped>
    :global(.nested-filter-container) {
        display: flex;
        flex-flow: row wrap;
        gap: 0.5rem;
    }
    .filter-container {
        flex-grow: 1;
        flex-basis: 0;
    }
</style>
