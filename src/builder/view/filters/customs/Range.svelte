<script lang="ts">
    import type { RangeFilterStore } from "src/builder/stores/filter/filter";
    import Slider from "./Slider.svelte";

    interface Props {
        filter: RangeFilterStore;
    }

    let { filter }: Props = $props();

    let min = $derived(`Min ${filter.filter.text}`);
    let max = $derived(`Max ${filter.filter.text}`);
</script>

<div class="range-filter">
    <span>{min}</span>
    <input
        type="number"
        placeholder={min}
        min={filter.options[0]}
        max={filter.options[1]}
        bind:value={$filter[0]}
    />
    <Slider
        bind:value={$filter}
        name={[min, max]}
        min={filter.options[0]}
        max={filter.options[1]}
    />
    <input
        type="number"
        placeholder={max}
        min={filter.options[0]}
        max={filter.options[1]}
        bind:value={$filter[1]}
    />
    <span>{max}</span>
</div>

<style scoped>
    .range-filter {
        display: flex;
        align-items: center;
        gap: 1rem;
        width: 100%;
        white-space: nowrap;
    }
</style>
