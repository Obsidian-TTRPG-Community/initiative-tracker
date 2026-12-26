<script lang="ts">
    import { untrack } from "svelte";
    import type InitiativeTracker from "src/main";
    import { setContext } from "svelte";
    import Controls from "./Controls.svelte";
    import Table from "./creatures/Table.svelte";
    import Metadata from "./Metadata.svelte";
    import EncounterLibrary from "src/ui/EncounterLibrary.svelte";
    import { tracker } from "../stores/tracker";
    import Updating from "./Updating.svelte";
    import QuickHealth from "./QuickHealth.svelte";
    import Combat from "./Combat.svelte";
    import { AddCreatureModal } from "./create/modal";
    import type { Creature } from "src/utils/creature";

    interface Props {
        onPlayerView?: () => void;
        plugin: InitiativeTracker;
    }

    let { onPlayerView, plugin: initialPlugin }: Props = $props();
    const plugin = untrack(() => initialPlugin);
    const { name, quickHealth, updateSession } = tracker;
    setContext("plugin", plugin);

    plugin.initialiseTracker();
    const { docked } = plugin.combat;

    let library: "save" | "load" | null = $state(null);
    const editOrAdd = (creature?: Creature) => new AddCreatureModal(plugin, creature).open();
</script>

{#if $docked}
    <Combat {plugin} dock />
{:else}
    <div class="obsidian-initiative-tracker">
        <Controls onSave={() => library = 'save'} onLoad={() => library = 'load'}
            onAddCreatures={() => editOrAdd()} {onPlayerView}  />
        <Metadata />
        <Table onEdit={(event) => editOrAdd(event)}
            onOpenCombatant={(event) => plugin.openCombatant(event.creature, event.newLeaf)} />
        {#key $updateSession}<Updating />{/key}
        {#if $quickHealth}{#key $quickHealth}<QuickHealth session={$quickHealth} />{/key}{/if}
        {#if library}
            <EncounterLibrary mode={library} initialName={$name} getSnapshot={tracker.getEncounterState}
                onCancel={() => library = null} onSaved={(event) => { $name = event; tracker.updateAndSave(); }}
                showRecovery restore={(encounter) => plugin.switchBattle(encounter, true)} />
        {/if}
    </div>
{/if}

<style>
    .obsidian-initiative-tracker { margin:0.5rem; min-width:0; }
</style>
