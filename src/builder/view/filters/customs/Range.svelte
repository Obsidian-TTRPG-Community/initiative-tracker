<script lang="ts">
    import type { RangeFilterStore } from "src/builder/stores/filter/filter";
    import Slider from "./Slider.svelte";

    interface Props {
        filter: RangeFilterStore;
    }

    let { filter }: Props = $props();

    let min = $derived(`Min ${filter.filter.text}`);
    let max = $derived(`Max ${filter.filter.text}`);
    // Allow incomplete numbers while typing. Only valid bounds reach the
    // filter store. Clamp against the opposite endpoint when editing ends.
    let draft = $state<[string?, string?]>([]);
    function edit(i: 0 | 1, field: HTMLInputElement, finish = false) {
        const low = i === 0 ? filter.options[0] : $filter[0];
        const high = i === 0 ? $filter[1] : filter.options[1];
        const next = field.valueAsNumber;
        draft[i] = finish ? undefined : field.value;
        if (Number.isFinite(next) && (finish || (next >= low && next <= high))) {
            const value = Math.max(low, Math.min(next, high));
            if (value !== $filter[i]) {
                $filter = i === 0 ? [value, $filter[1]] : [$filter[0], value];
            }
        }
        if (finish) field.value = String($filter[i]);
    }
</script>

<div class="range-filter">
    <span>{min}</span>
    <input
        type="number"
        placeholder={min}
        min={filter.options[0]}
        max={filter.options[1]}
        aria-label={min}
        value={draft[0] ?? $filter[0]}
        oninput={event => edit(0, event.currentTarget)}
        onblur={event => edit(0, event.currentTarget, true)}
        onkeydown={event => { if (event.key === "Enter") event.currentTarget.blur(); }}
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
        aria-label={max}
        value={draft[1] ?? $filter[1]}
        oninput={event => edit(1, event.currentTarget)}
        onblur={event => edit(1, event.currentTarget, true)}
        onkeydown={event => { if (event.key === "Enter") event.currentTarget.blur(); }}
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
