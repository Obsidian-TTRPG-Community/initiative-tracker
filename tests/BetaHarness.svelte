<script lang="ts">
    import Combat from "../src/tracker/ui/Combat.svelte";
    import { API } from "../src/api/api";
    import { CombatSession } from "../src/tracker/stores/combat";
    import { preventDefault } from 'svelte/legacy';

    import AddCombatant from "../src/tracker/ui/create/AddCombatant.svelte";
    import Creator from "../src/tracker/ui/create/Creator.svelte";
    import Bestiary from "../src/builder/view/creatures/Creatures.svelte";
    import EncounterNote from "../src/encounter/ui/Encounter.svelte";
    import EncounterTable from "../src/encounter/ui/EncounterTable.svelte";
    import EncounterLine from "../src/encounter/ui/EncounterLine.svelte";
    import EncounterLibrary from "../src/ui/EncounterLibrary.svelte";
    import Controls from "../src/tracker/ui/Controls.svelte";
    import PlayerView from "../src/tracker/player/PlayerView.svelte";
    import { sharesInitiative } from "../src/utils/shared-initiative";
    import { setContext } from "svelte";
    import { Scope } from "obsidian";
    import { get, readable } from "svelte/store";
    import { tracker } from "../src/tracker/stores/tracker";
    import type { InitiativeViewState } from "../src/tracker/view.types";
    import { Creature } from "../src/utils/creature";
    import { DEFAULT_SETTINGS } from "../src/utils/constants";
    import { recentColours } from "../src/utils/recent-colours";
    import CreatureRow from "../src/tracker/ui/creatures/Creature.svelte";
    import TrackerTable from "../src/tracker/ui/creatures/Table.svelte";
    import QuickHealth from "../src/tracker/ui/QuickHealth.svelte";
    import Updating from "../src/tracker/ui/Updating.svelte";
    import Metadata from "../src/tracker/ui/Metadata.svelte";
    import { dnd55DifficultyScale, systemDifficultyScale } from "../src/utils/difficulty-scale";
    import { getRpgSystem } from "../src/utils/rpg-system";
    import { showCreatureMenu } from "../src/tracker/ui/creatures/creature-menu";
    import BuilderLayout from "../src/builder/view/BuilderLayout.svelte";
    import { encounter } from "../src/builder/stores/encounter";
    import { players as builderPlayers } from "../src/builder/stores/players";
    import { expandEncounter, groupEncounterCreatures, encounterBlockCreatures } from "../src/builder/encounter-creatures";
    import { EncounterParser, equivalent } from "../src/encounter";
    import { expandEncounterCreatures } from "../src/encounter/encounter-creatures";
    import { EncounterSuggester } from "../src/encounter/editor-suggestor";
    import { createFilterStore } from "../src/builder/stores/filter/filter";
    import FilterContainer from "../src/builder/view/filters/customs/FilterContainer.svelte";
    import { createTable } from "../src/builder/stores/table/table";
    import BestiaryCreature from "../src/builder/view/creatures/Creature.svelte";
    import { SyncedSettings } from "../src/settings/synced-settings";

    const { quickHealth, updateSession, updating } = tracker;
    const saved = JSON.parse(localStorage.getItem("beta-fixture") ?? "null");
    const scope = new Scope();
    const scopes = [scope];
    window.addEventListener("keydown", event => {
        if (scopes.at(-1).handleKey(event) !== false) return;
        event.preventDefault();
        event.stopPropagation();
    }, true);
    const plugin: any = {
        app: {
            scope,
            keymap: {
                pushScope(scoped: Scope) { scopes.push(scoped); },
                popScope(scoped: Scope) { scopes.splice(scopes.indexOf(scoped), 1); }
            }
        },
        data: { ...structuredClone(DEFAULT_SETTINGS), ...(saved ?? {}), autoStatus: false },
        async saveSettings() { localStorage.setItem("beta-fixture", JSON.stringify(this.data)); tracker.setData(this.data); },
        getCreatureFromBestiary() { return null; },
        getPlayersForParty() { return []; },
        getPlayerByName() { return null; },
        async saveEncounter(name: string, state: any, overwrite = false) {
            if (!overwrite && Object.hasOwn(this.data.encounters, name)) return false;
            this.data.encounters[name] = state;
            await this.saveSettings();
            return true;
        },
        saveSettingsWithNotice() { Promise.resolve(this.saveSettings()).catch(console.error); },
        async removeEncounter(name: string) { delete this.data.encounters[name]; await this.saveSettings(); },
        view: { leaf: {} },
        prepareTrackerAdd: () => true,
        startEncounter(state: InitiativeViewState, useSavedRoster: boolean) {
            tracker.new(this, state, { useSavedRoster });
        },
        canUseDiceRoller: false,
        getInitiativeValue() { return 10; },
        players: new Map(), bestiary: [{name:"Ogre",hp:59,ac:11,modifier:1}],
        openCombatant(creature: Creature) { (window as any).openedCombatant = creature.id; },
        attachCombatantDetails(creature: Creature, target: HTMLElement) {
            (window as any).openedCombatant = creature.id;
            target.textContent = `Statblock for ${creature.getName()}`;
            return () => {};
        }
    };
    plugin.app.workspace = { trigger: (_name: string, state: unknown) => {
        plugin.data.state = state; void plugin.saveSettings();
    }, revealLeaf() {} };
    (window as any).app = plugin.app;
    const log: unknown[] = [];
    tracker.setData(plugin.data, plugin.app.workspace);
    tracker.setLogger({ reset: () => {}, new: async () => {}, log: (message: unknown) => log.push(message),
        logUpdate: (message: unknown) => log.push(message), join: (names: string[]) => names.join(", "), getLogFile: () => null } as any);
    const first = new Creature({ name: "Goblin", hp: 30, ac: 14, baseColor: "#FF0000" });
    const second = new Creature({ name: "Goblin", hp: 30, ac: 14, baseColor: "#0000FF" });
    first.number = 1; second.number = 2;
    first.initiative = 15; second.initiative = 10;
    tracker.set([first, second]);
    setContext("plugin", plugin);
    let showDifficulty = $state(false);
    let showAdd = $state(false), showPlayer = $state(false);
    let library: "save" | "load" | null = $state(null);
    const setDifficultyScenario = (levels: number[], xp: number, system = "dnd5e-55") => {
        plugin.data.rpgSystem = system;
        tracker.setData(plugin.data);
        tracker.set([
            ...levels.map((level, i) => new Creature({ name: `Player ${i+1}`, hp: 30, level, player: true })),
            new Creature({ name: "Encounter", hp: 30, xp })
        ]);
        tracker.name.set("Test encounter");
        showDifficulty = true;
    };
    (window as any).fixture = { tracker, first, second, plugin, log, get, recentColours,
        dnd55DifficultyScale, systemDifficultyScale, getRpgSystem, setDifficultyScenario, Creature, sharesInitiative, SyncedSettings, EncounterSuggester, equivalent };
    const builderMode = new URLSearchParams(location.search).has("builder");
    const filterMode = new URLSearchParams(location.search).has("filter-control");
    function typeFilter() {
        const source = createTable(plugin, [
            { name: "Scout", type: "beast" }, { name: "Drake", type: "dragon" }
        ]);
        const filters = createFilterStore(source.creatures, plugin);
        setContext("filters", filters);
        (window as any).fixture.refreshOptions = filters.refreshOptions;
        return get(filters.filters);
    }
    const choices = filterMode ? typeFilter() : null;
    const typeChoice = choices?.get("ID_DEFAULT_TYPE_FILTER");
    const trackerDrawer = new URLSearchParams(location.search).has("tracker-drawer");
    const realTable = new URLSearchParams(location.search).has("bestiary");
    const editMode = new URLSearchParams(location.search).has("edit");
    let editing = $state(true);
    const noteMode = new URLSearchParams(location.search).has("notes");
    if (noteMode) {
        plugin.register = () => {};
        plugin.api = new API(plugin);
    }
    const note = { name: "Forest", players: [], playerLevels: [3], hide: [], creatures: new Map([[first, 2]]) };
    const catalogueGoblin = { name: "Goblin", hp: 30, ac: 14, cr: "1/4", xp: 50 };
    if (builderMode) {
        plugin.data.rpgSystem = "dnd5e-55";
        plugin.data.builder.showXP = true;
        plugin.data.encounters = {};
        plugin.data.parties = [{name: "Test party", players: ["Aria", "Borin"]}];
        plugin.getPlayersForParty = (name: string) => name === "Test party" ? [
            new Creature({name:"Aria",level:3,player:true}), new Creature({name:"Borin",level:5,player:true})
        ] : [];
        tracker.setData(plugin.data);
        builderPlayers.empty(); encounter.empty();
        builderPlayers.add({ isPlayer: false, enabled: true, count: 4, level: 1 });
        encounter.add(catalogueGoblin);
        Object.assign((window as any).fixture, { encounter, builderPlayers, catalogueGoblin,
            expandEncounter, groupEncounterCreatures, encounterBlockCreatures, expandEncounterCreatures, parser: new EncounterParser(plugin) });
    }
    const table = builderMode ? createTable(plugin, [catalogueGoblin,
        { name: "Zero XP", hp: 30, ac: 14, cr: "5", xp: 0 },
        { name: "Ogre", hp: 59, ac: 11, cr: "2" }]) : null;
    const headers = table?.allHeaders ?? readable([]);
    const bestiary = table?.creatures ?? readable([]);
    setContext("table", table);
    if (realTable && table) setContext("filters", createFilterStore(table.creatures, plugin));
    if (builderMode) Object.assign((window as any).fixture, { table, createTable, createFilterStore });
    const combat = new URLSearchParams(location.search).has("combat");
    let dock = $state(false);
    if (combat) {
        plugin.combat = new CombatSession();
        plugin.combat.watch();
        plugin.showCombat = (compact = false) => dock = compact;
        plugin.combatNote = (row: Creature) => row.path ? { path: row.path } : null;
        plugin.combatPortrait = () => undefined;
        plugin.attachCombatantDetails = (row: Creature, node: HTMLElement) => {
            for (const title of ["Actions", "Bonus actions", "Reactions", "Legendary actions"]) {
                const heading = document.createElement("h3");
                heading.textContent = row.name + " · " + title;
                const text = document.createElement("p");
                text.textContent = "When the bell tolls, each guard steps towards the doorway. ".repeat(16);
                node.append(heading, text);
            }
            return () => node.replaceChildren();
        };
        const actors = ["Vesper", "Guard Red", "Mira", "Guard Blue", "Aria", "Borin", "Ashwing", "Keeper", "Scout", "Gatekeeper"].map((name, i) =>
            new Creature({ name, hp: 28, ac: i === 2 ? 0 : 15, player: i === 2, level: 3, xp: 50,
                path: !i ? "Bell.md" : undefined, baseColor: i === 1 ? "#ff6666" : i === 3 ? "#3082ec" : undefined }, 19 - i * 2));
        actors[0].active = true;
        actors[3].temp = 2;
        tracker.name.set("The Hollow Bell");
        tracker.set(actors);
        tracker.setState(true);
        plugin.writes = 0;
        plugin.app.workspace.trigger = (key: string) => { if (key === "initiative-tracker:save-state") plugin.writes++; };
        log.length = 0;
    }
</script>

{#if combat}
    {#key dock}<div class="test-combat" style:width={dock ? "min(410px, 100vw)" : "100vw"}><Combat {plugin} {dock} /></div>{/key}
{:else}
<main class="obsidian-initiative-tracker">
    {#if editMode}
        {#if editing}<Creator {plugin} creature={first} isEditing onClose={() => editing = false} />{/if}
    {:else if noteMode}
        <div class="note"><EncounterNote {plugin} {...note} /></div>
        <div class="note-table"><EncounterTable {plugin} encounters={[note]} /></div>
        <div class="note-line"><EncounterLine {plugin} creatures={note.creatures} /></div>
    {:else if filterMode}
        <FilterContainer layout={{ type: "filter", id: "ID_DEFAULT_TYPE_FILTER" }} />
        <output>{JSON.stringify($typeChoice)}</output>
        <FilterContainer layout={{ type: "filter", id: "ID_DEFAULT_CR_FILTER" }} />
    {:else if builderMode}
        <div class="builder-fixture initiative-tracker encounter-builder markdown-rendered">
            <h2>Encounter Builder Beta</h2>
            <BuilderLayout>
            <button onclick={() => encounter.add(catalogueGoblin)}>Add Goblin from bestiary</button>
            {#if realTable}
                <Bestiary />
            {:else}
            <div class="bestiary-test-scroll">
                <table class="bestiary-test-table"><thead><tr>{#each $headers as header}
                    <th><button onclick={() => table.sort(header)}>{header.text}</button></th>
                {/each}</tr></thead><tbody>{#each $bestiary as creature}<BestiaryCreature {creature} />{/each}</tbody></table>
            </div>
            {/if}
            </BuilderLayout>
        </div>
    {:else}
    <Controls onSave={() => library = 'save'} onLoad={() => library = 'load'} onAddCreatures={() => showAdd = true} />
    {#if showDifficulty}<Metadata />{:else}<h2>Initiative Tracker Beta</h2>{/if}
    {#if trackerDrawer}
        <TrackerTable onOpenCombatant={(event) => plugin.openCombatant(event.creature)} />
    {:else}
    <table class="initiative-tracker-table"><thead><tr><th>Colour</th><th>Init</th><th>Name</th><th>HP</th><th>AC</th></tr></thead>
        <tbody>{#each $tracker as creature (creature.id)}
            <tr oncontextmenu={preventDefault((event) => showCreatureMenu(creature, () => {}, event))}>
                <CreatureRow {creature} />
            </tr>
        {/each}</tbody>
    </table>
    {/if}
    {#key $updateSession}<Updating />{/key}
    {#if $quickHealth}{#key $quickHealth}<QuickHealth session={$quickHealth} />{/key}{/if}
    <button class="outside">Outside panel</button>
    <button onclick={() => showPlayer = !showPlayer}>Test player view</button>
    {#if showAdd}<div class="test-add"><AddCombatant {plugin} onClose={() => showAdd = false} /></div>{/if}
    {#if library}
        <EncounterLibrary mode={library} initialName="" getSnapshot={tracker.getEncounterState}
            onCancel={() => library = null} restore={(battle) => tracker.new(plugin, battle, {useSavedRoster:true})} />
    {/if}
    {#if showPlayer}<div class="test-player"><PlayerView /></div>{/if}
    {/if}
</main>
{/if}

<style>
    .bestiary-test-scroll { overflow-x: auto; margin-top: 1rem; }
    .test-combat { position:fixed; inset:0 0 0 auto; }
</style>
