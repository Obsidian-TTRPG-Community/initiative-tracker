<script lang="ts">
    interface Props {
        value: [number, number];
        min: number;
        max: number;
        name: [string, string];
    }

    let { value = $bindable(), min, max, name }: Props = $props();

    function move(i: number, next: number) {
        value = i === 0 ? [Math.min(next, value[1]), value[1]] : [value[0], Math.max(next, value[0])];
    }
</script>

<div class="track-container">
    {#each name as label, i}
        <input type="range" aria-label={label} {min} {max} step="1" value={value[i]}
            oninput={event => move(i, event.currentTarget.valueAsNumber)} />
    {/each}
</div>

<style>
    .track-container { display:grid; flex:1; min-width:4rem; gap:0.25rem; }
    .track-container input { width:100%; min-width:0; margin:0; }
    @media (pointer:coarse) { .track-container { gap:1rem; } }
</style>
