<script lang="ts">
    import { fromAction } from "svelte/attachments";
    import { preventDefault } from 'svelte/legacy';

    import { getContext } from "svelte";
    import { Notice, setIcon, stringifyYaml } from "obsidian";
    import { tooltip } from "src/ui/tooltip";
    import EncounterLibrary from "src/ui/EncounterLibrary.svelte";
    import { START_ENCOUNTER } from "src/utils";
    import { recoverBattle, validateEncounterState, type InitiativeViewState } from "src/tracker/view.types";
    import { Creature as CreatureModel } from "src/utils/creature";
    import { encounter } from "../../stores/encounter";
    import { expandPlayers, savePlayerSelection } from "../../stores/players";
    import { expandEncounter, encounterBlockCreatures, groupEncounterCreatures } from "../../encounter-creatures";
    import Experience from "../party/Experience.svelte";
    import Creature from "./Creature.svelte";

    const plugin = getContext("plugin");
    const { players, name } = encounter;
    let draftName = $state(""), editingName = $state(false);
    let rollHP = plugin.data.rollHP;
    let library: "save" | "load" | null = $state(null);
    const icon = (node: HTMLElement, value: string) => setIcon(node, value);
    let items = $derived(Array.from($encounter, ([source, count]) => ({ source, count, creature: { ...source } })));

    function rename() {
        $name = draftName.trim() || $name;
        editingName = false;
    }
    const snapshot = (): InitiativeViewState => ({
        creatures: [...expandPlayers($players, (player) => plugin.getPlayerByName(player)), ...expandEncounter($encounter)]
            .map((creature) => creature.toJSON()),
        builderPlayers: savePlayerSelection($players), name: $name, round: 1,
        state: false, logFile: null, newLog: true, roll: true, rollHP
    });
    function start() {
        return plugin.startEncounter(snapshot(), true);
    }
    function load(saved: InitiativeViewState) {
        saved = recoverBattle(saved);
        validateEncounterState(saved);
        const groups = groupEncounterCreatures(saved.creatures.filter((creature) => !creature.player)
            .map((creature) => CreatureModel.fromJSON(creature, plugin)));
        players.restore(saved.creatures, saved.builderPlayers);
        $name = saved.name ?? "Encounter";
        encounter.setMultiple(groups);
        rollHP = saved.rollHP ?? plugin.data.rollHP;
    }
    function clear() {
        encounter.empty();
        $name = "Encounter";
    }
    async function copy() {
        const block = {
            name: $name,
            players: $players.filter((player) => player.enabled && player.isPlayer).map((player) => player.name),
            creatures: encounterBlockCreatures($encounter)
        };
        try {
            await navigator.clipboard.writeText("```encounter\n" + stringifyYaml(block).trimEnd() + "\n```");
            new Notice("Encounter copied to clipboard.");
        } catch (error) {
            console.error(error);
            new Notice("Could not copy the encounter.");
        }
    }
</script>

<div class="encounter-header">
    <div class="encounter-name">
        {#if editingName}
            <form onsubmit={preventDefault(rename)}>
                <input type="text" bind:value={draftName} aria-label="Encounter title" onkeydown={(event) => { if (event.key === 'Escape') editingName = false; }} />
                <button type="submit" aria-label="Apply encounter name" {@attach fromAction(icon, () => ("check"))}></button>
                <button type="button" aria-label="Cancel renaming" {@attach fromAction(icon, () => ("x"))} onclick={() => editingName = false}></button>
            </form>
        {:else}
            <h3 class="built-encounter builder-section-heading">{$name}</h3>
            <button aria-label={"Rename this encounter"} type="button" {@attach fromAction(tooltip, () => ({text:"Rename this encounter",label:"Rename this encounter"}))} {@attach fromAction(icon, () => ("pencil"))} onclick={() => { draftName = $name; editingName = true; }}></button>
        {/if}
    </div>
    <button class="mod-cta start-encounter" type="button" disabled={!items.length}
        {@attach fromAction(tooltip, () => ({text:"Start this encounter in the initiative tracker",label:"Start this encounter in the initiative tracker"}))} onclick={start}>
        <span {@attach fromAction(icon, () => (START_ENCOUNTER))} aria-hidden="true"></span> Start encounter
    </button>
</div>
<div class="encounter-controls">
    <button type="button" disabled={!items.length}
        {@attach fromAction(tooltip, () => ({text:"Save this encounter and its Mini Colour Indicators",label:"Save this encounter and its Mini Colour Indicators"}))} onclick={() => library = 'save'}>Save</button>
    <button type="button" {@attach fromAction(tooltip, () => ({text:"Load a saved encounter, replacing the current builder contents",label:"Load a saved encounter, replacing the current builder contents"}))} onclick={() => library = 'load'}>Load</button>
    <button type="button" disabled={!items.length} {@attach fromAction(tooltip, () => ({text:"Copy an encounter block, including Mini Colour Indicators, to paste into a note",label:"Copy an encounter block, including Mini Colour Indicators, to paste into a note"}))} onclick={copy}>Copy block</button>
    <button type="button" disabled={!items.length} {@attach fromAction(tooltip, () => ({text:"Clear the encounter creatures and keep the selected party",label:"Clear the encounter creatures; keep the selected party"}))} onclick={clear}>Clear</button>
</div>
<Experience />
{#if !items.length}
    <p class="empty-encounter">Add creatures from the bestiary to build your encounter.</p>
{:else}
    <div class="encounter-creatures">
        {#each items as { source, creature, count } (source)}
            <Creature {source} {creature} {count} />
        {/each}
    </div>
{/if}
{#if library}
    <EncounterLibrary mode={library} initialName={$name === 'Encounter' ? '' : $name} getSnapshot={snapshot}
        onCancel={() => library = null} onSaved={(event) => $name = event} restore={load} />
{/if}

<style>
    .encounter-name { display:flex; align-items:center; gap:0.4rem; min-width:0; overflow-wrap:anywhere; }
    .encounter-name form { display:flex; flex-wrap:wrap; gap:0.35rem; min-width:0; }
    .encounter-name input { width:min(100%,16rem); }
    .encounter-header { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:0.55rem;
        padding-bottom:0.55rem; margin-bottom:0.55rem; border-bottom:1px solid var(--background-modifier-border); }
    .encounter-creatures { display:flex; flex-direction:column; gap:0.5rem; margin-top:0.65rem; }
    .encounter-controls { display:flex; flex-wrap:wrap; gap:0.35rem; align-items:center; margin-bottom:0.65rem; }
    .start-encounter { display:inline-flex; align-items:center; gap:0.4rem; white-space:normal; }
    .start-encounter span { display:flex; }
    .empty-encounter { color:var(--text-muted); margin:0.65rem 0 0; }
</style>
