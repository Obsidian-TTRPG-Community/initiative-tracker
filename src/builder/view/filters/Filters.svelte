<script lang="ts">
    import { fromAction } from "svelte/attachments";
    import { setIcon } from "obsidian";
    import { getContext } from "svelte";
    import { slide } from "svelte/transition";
    import { linear } from "svelte/easing";

    import type { BuiltFilterStore } from "../../stores/filter/filter";
    import FilterContainer from "./customs/FilterContainer.svelte";
    import String from "./customs/Search.svelte";

    let open = $state(false);

    const filterStore = getContext<BuiltFilterStore>("filters");
    const { active, name, layout } = filterStore;

    const resetIcon = (node: HTMLElement) => {
        setIcon(node, "reset");
    };
    const filter = (node: HTMLElement) => {
        setIcon(node, "filter");
    };
    const settingsIcon = (node: HTMLElement) => {
        setIcon(node, "settings");
    };
    interface Props {
        onSettings?: (value: MouseEvent) => void;
    }
    let { onSettings }: Props = $props();
</script>

<div class="filters-container">
    <div class="controls">
        <String filter={name} />
        <button type="button" aria-label="Show filters" aria-expanded={open} class="filter-button" onclick={() => (open = !open)}>
            <span {@attach fromAction(filter)}></span>
            <span class="filter-number">{$active}</span>
        </button>
        <button type="button" aria-label="Reset filters" class="clickable-icon" {@attach fromAction(resetIcon)} onclick={() => filterStore.reset()}></button>
        <button type="button" aria-label="Bestiary settings" class="clickable-icon" {@attach fromAction(settingsIcon)} onclick={(evt) => onSettings?.(evt)}></button>
    </div>
    {#if open}
        <div class="filters" transition:slide={{ easing: linear }}>
            {#each $layout as item}
                <FilterContainer layout={item} />
            {/each}
        </div>
    {/if}
</div>

<style scoped>
    .filters-container {
        display: flex;
        flex-flow: column nowrap;
        gap: 1rem;
    }
    .controls {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 0.5rem;
    }

    .filter-button {
        position: relative;
    }
    .filter-number {
        position: absolute;
        bottom: 0;
        right: 0;
        background-color: var(--interactive-normal);
        border-radius: 50%;
        width: 14px;
        height: 14px;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: var(--font-smallest);
        pointer-events: none;
    }

    .filters {
        display: flex;
        flex-flow: column nowrap;
        gap: 1rem;
    }
</style>
