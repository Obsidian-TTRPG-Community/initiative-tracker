<script lang="ts">
    import { fromAction } from "svelte/attachments";
    import { preventDefault } from 'svelte/legacy';

    import { onMount } from "svelte";
    import { get } from "svelte/store";
    import NumberEntry from "src/ui/NumberEntry.svelte";
    import { accessibleName } from "src/ui/tooltip";
    import { tracker } from "../stores/tracker";
    import { floatingPanel } from "./floating-panel";

    const limit = Number.MAX_SAFE_INTEGER;
    const title = "Set player initiative";
    let panel: HTMLDivElement = $state();

    // Keep the order from opening the panel while the new rolls are entered.
    let rows = $state(tracker.getOrderedCreatures()
        .filter((creature) => creature.player)
        .map((creature) => ({
            creature,
            name: creature.getName(),
            original: creature.initiative,
            initiative: creature.initiative
        })));

    let valid = $derived(rows.every(({ initiative }) => Number.isFinite(initiative) && Math.abs(initiative) <= limit));

    onMount(() => (panel.querySelector<HTMLInputElement>(".initiative-row input") ?? panel).focus());

    function apply() {
        if (!valid) return;
        const current = new Set(get(tracker));
        const updates = rows
            .filter(({ creature, original, initiative }) =>
                current.has(creature) && creature.player && initiative !== original && initiative !== creature.initiative
            )
            .map(({ creature, initiative }) => ({ creature, change: { initiative } }));
        if (updates.length) tracker.updateCreatures(...updates);
        onClose?.();
    }
    interface Props {
        onClose?: () => void;
    }
    let { onClose }: Props = $props();
</script>

<div class="coz-tracker-panel player-initiative" role="dialog" tabindex="-1" aria-modal="false"
    bind:this={panel} {@attach fromAction(accessibleName, () => (title))} {@attach fromAction(floatingPanel, () => ({ centred: true }))}
    onkeydown={(event) => {
        if (event.key !== "Escape") return;
        event.stopPropagation();
        onClose?.();
    }}>
    <header>
        <strong>{title}</strong>
        <button type="button" aria-label="Close player initiative" onclick={() => onClose?.()}>×</button>
    </header>
    <form class="panel-form" onsubmit={preventDefault(apply)}>
        <div class="panel-scroll">
            {#each rows as row (row.creature)}
                <div class="initiative-row">
                    <span>{row.name}</span>
                    <NumberEntry label={`Initiative for ${row.name}`} value={row.initiative} showLabel={false}
                        decimal sign="minus" compact onSet={(event) => row.initiative = Number(event)}>
                        <input type="number" step="any" min={-limit} max={limit} required
                            aria-label={`Initiative for ${row.name}`} bind:value={row.initiative}
                            onfocus={(event) => event.currentTarget.select()} />
                    </NumberEntry>
                </div>
            {/each}
        </div>
        {#if !valid}<p role="alert">Enter a valid initiative for each player.</p>{/if}
        <footer>
            <button type="button" onclick={() => onClose?.()}>Cancel</button>
            <button type="submit" class="mod-cta" disabled={!valid}>Apply initiative</button>
        </footer>
    </form>
</div>

<style>
    .player-initiative { width: 360px; }
    .panel-form { display: flex; flex-direction: column; }
    .initiative-row {
        display: grid;
        grid-template-columns: minmax(0, 1fr) 5.5rem;
        align-items: center;
        gap: 0.5rem;
        padding: 0.25rem 0;
    }
    .initiative-row span { overflow-wrap: anywhere; }
    input { width: 100%; text-align: center; }
    p { margin: 0.35rem 0; }
</style>
