<script lang="ts">
    import { fromAction } from "svelte/attachments";


    import { tooltip } from "src/ui/tooltip";
    import { tweened } from "svelte/motion";
    import { cubicOut } from "svelte/easing";
    import { ADD_PARTY_LEVELS, ADD_PARTY_LEVELS_HELP, dnd55DifficultyScale, systemDifficultyScale } from "src/utils/difficulty-scale";
    import type { DifficultyLevel, DifficultyThreshold } from "src/utils/rpg-system";

    interface Props {
        difficulty: DifficultyLevel;
        thresholds: DifficultyThreshold[];
        labels?: string[];
        system: string;
        formattedXp: string;
        detailed?: boolean;
        unit?: string;
        details?: import('svelte').Snippet;
    }

    let {
        difficulty,
        thresholds,
        labels = [],
        system,
        formattedXp,
        detailed = false,
        unit = "XP",
        details
    }: Props = $props();
    let showDetails = $state(false);
    const difficultyBar = tweened(0, { duration: 400, easing: cubicOut });
    let scale = $derived(!Number.isFinite(difficulty.value) ? null : system === "dnd5e-55"
        ? dnd55DifficultyScale(difficulty.value, thresholds)
        : systemDifficultyScale(difficulty.value, thresholds, system === 'dnd5e' ? 'Trivial' : labels[0]));
    let ready = $derived(scale !== null);
    $effect.pre(() => {
        difficultyBar.set(ready ? scale.position / 100 : 0);
    });
    let override = $derived(ready && difficulty.displayName !== scale.current.name);
    let summary = $derived(ready ? difficulty.summary : "Add enabled party members with levels to calculate difficulty.");
    function bandHelp(band: any) {
        return band.max === null ? `${band.name}: ${band.exclusive ? 'above' : 'at least'} ${band.min.toLocaleString()} ${unit}. No upper limit.`
            : `${band.name}: ${band.min.toLocaleString()} to ${band.maxExclusive === false ? 'at most' : 'below'} ${band.max.toLocaleString()} ${unit}.`;
    }
    function bandRange(band: any) {
        const minimum = `${band.exclusive ? '>' : ''}${band.min.toLocaleString()}`;
        return band.max === null ? `${minimum}${band.exclusive ? '' : '+'} ${unit}`
            : `${minimum}–${band.maxExclusive === false ? '≤' : '<'}${band.max.toLocaleString()} ${unit}`;
    }
    let unavailable = $derived(Number.isFinite(difficulty.value) ? ADD_PARTY_LEVELS : 'Difficulty unavailable');
</script>

    <div class="difficulty-bands-container">
        <div class="difficulty-caption">
            <strong>{ready ? difficulty.displayName : unavailable}</strong>
            <span>{formattedXp}</span>
            <button type="button" class="difficulty-details-toggle" aria-expanded={showDetails} onclick={() => showDetails = !showDetails} aria-label="Calculation details">Details</button>
        </div>
        {#if ready}
            <div class="difficulty-bands" role="meter"
                aria-valuemin="0" aria-valuemax="100" aria-valuenow={$difficultyBar * 100}
                aria-valuetext={`${difficulty.displayName}, ${formattedXp}. ${summary}`} {@attach fromAction(tooltip, () => ({ text: summary, label: "Encounter difficulty" }))}>
                {#each scale.bands as band}
                    <span class="difficulty-band" data-tier={band.name} style:width={`${band.width}%`}
                        {@attach fromAction(tooltip, () => (bandHelp(band)))}></span>
                {/each}
                <span class="difficulty-marker" style:left={`${$difficultyBar * 100}%`} aria-hidden="true"></span>
            </div>
            <div class={["difficulty-legend", { "detailed": detailed }]}  style:grid-template-columns={`repeat(${scale?.bands.length ?? 4}, minmax(0, 1fr))`}>
                {#each scale.bands as band}
                    <span class={["legend-item", { "current": detailed && (difficulty.displayName === band.name || difficulty.displayName.startsWith(band.name + " (")) }]}  {@attach fromAction(tooltip, () => (bandHelp(band)))}>
                        <span class="legend-name"><i data-tier={band.name} aria-hidden="true"></i>{band.name}</span>
                        {#if detailed}<small>{bandRange(band)}</small>{/if}
                    </span>
                {/each}
            </div>
            {#if override}<p class="difficulty-override">{difficulty.displayName}. The bar shows the total budget; inspect Details for the additional rule.</p>{/if}
            {#if detailed && !override}
            <div class="difficulty-distance">
                <span class="next-bracket">{#if scale.next}<strong>{("exclusive" in scale.next && scale.next.exclusive) ? "More than " : ""}{scale.next.add.toLocaleString()} {unit}</strong> to {scale.next.name}{:else}Highest bracket{/if}</span>
                <span class="previous-bracket">{#if scale.previous}{#if 'remove' in scale.previous}Remove <strong>{scale.previous.remove.toLocaleString()} {unit}</strong>{:else}<strong>{scale.previous.inclusive ? 'At most' : 'Below'} {scale.previous.boundary.toLocaleString()} {unit}</strong>{/if} for {scale.previous.name}{:else}Lowest bracket{/if}</span>
            </div>
            {/if}
        {:else}
            <div class="difficulty-empty"></div><small>{Number.isFinite(difficulty.value) ? ADD_PARTY_LEVELS_HELP : "Check creature and party levels: this calculator cannot evaluate one or more entries."}</small>
        {/if}

        {#if showDetails}
            <pre class="difficulty-calculation">{ready ? difficulty.summary : 'Check enabled party levels and supported creature data.'}</pre>
            {@render details?.()}
        {/if}
    </div>
<style>
    .difficulty-bands-container { box-sizing: border-box; width: 100%; padding: 0 0.5rem; margin-bottom: 0.65rem; container-type:inline-size; }
    .difficulty-caption { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.4rem;
        align-items: baseline; margin-bottom: 0.45rem; font-size: var(--font-ui-small); }
    .difficulty-caption span { color: var(--text-muted); margin-left:auto; }
    .difficulty-bands { display: flex; position: relative; width: 100%; height: 8px; border-radius: 4px; }
    .difficulty-band { display: block; border-right: 2px solid var(--background-primary); box-sizing: border-box; }
    .difficulty-band:first-child { border-radius: 4px 0 0 4px; }
    .difficulty-band:nth-last-child(2) { border-radius: 0 4px 4px 0; border-right: 0; }
    .difficulty-band, :where(:global(.difficulty-legend i)) { background: var(--color-orange, #cf8c49); }
    [data-tier="Easy"], [data-tier="Not Deadly"], [data-tier="Mild"] { background: var(--color-green, #60a96a); }
    [data-tier="Medium"], [data-tier="Standard"], [data-tier="Bruising"], [data-tier="Bloody"] { background: var(--color-yellow, #d5a33b); }
    [data-tier="Deadly"], [data-tier="Extreme"], [data-tier="Oppressive"] { background: var(--color-red, #d76868); }
    .difficulty-details-toggle { padding:0 4px; height:auto; min-height:0; font-size:var(--font-ui-smaller); }
    .difficulty-override { font-size:var(--font-ui-small);color:var(--text-normal); }
    .difficulty-calculation { white-space:pre-wrap; overflow-wrap:anywhere; font:inherit; font-size:var(--font-ui-small); }
    @container (max-width: 27rem) { .difficulty-legend.detailed { grid-template-columns:repeat(2,minmax(0,1fr)) !important; } }
    [data-tier="Trivial"] { background: var(--text-faint, #8b8b8b); }
    [data-tier="Low"] { background: var(--color-green, #60a96a); }
    [data-tier="Moderate"] { background: var(--color-yellow, #d5a33b); }
    [data-tier="High"] { background: var(--color-red, #d76868); }
    .difficulty-marker { position: absolute; top: -3px; bottom: -3px; width: 3px; transform: translateX(-50%);
        background: var(--text-normal); border: 1px solid var(--background-primary); border-radius: 2px;
        box-shadow: 0 0 0 1px var(--text-normal); pointer-events: none; }
    .difficulty-legend { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.35rem 0.55rem;
        margin-top: 0.45rem; color: var(--text-muted); font-size: var(--font-ui-smaller); }
    .difficulty-legend.detailed { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0.35rem; }
    .legend-item { display: flex; flex-direction: column; gap: 0.2rem; }
    .detailed .legend-item { padding-bottom: 0.25rem; border-bottom: 2px solid transparent; }
    .legend-item.current { color: var(--text-normal); border-bottom-color: var(--text-muted); }
    .legend-name { display: inline-flex; align-items: center; gap: 0.25rem; }
    .legend-item small { font-family: inherit; font-size: 0.9em; overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
    .difficulty-legend i { width: 0.45rem; height: 0.45rem; border-radius: 50%; }
    .difficulty-distance { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.3rem 0.7rem; margin-top: 0.5rem;
        color: var(--text-muted); font-size: var(--font-ui-smaller); }
    .difficulty-distance strong { color: var(--text-normal); font-weight: 500; }
    .difficulty-empty { height: 8px; border-radius: 4px; background: var(--background-modifier-border); }
</style>
