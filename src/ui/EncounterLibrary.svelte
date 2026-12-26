<script lang="ts">
    import { untrack } from "svelte";
    import { fromAction } from "svelte/attachments";
    import { preventDefault } from 'svelte/legacy';

    import { getContext } from "svelte";
    import type InitiativeTracker from "src/main";
    import type { InitiativeViewState } from "src/tracker/view.types";
    import { tracker } from "src/tracker/stores/tracker";
    import { floatingPanel } from "src/tracker/ui/floating-panel";
    import { accessibleName } from "./tooltip";

    interface Props {
        onSaved?: (value: string) => void;
        onCancel?: () => void;
        mode?: "save" | "load";
        initialName: string;
        getSnapshot: () => InitiativeViewState;
        restore?: ((encounter: InitiativeViewState) => void | Promise<boolean>) | undefined;
        showRecovery?: boolean;
    }

    let { onSaved, onCancel, mode = "save",
        initialName,
        getSnapshot,
        restore = undefined,
        showRecovery = false }: Props = $props();

    const plugin = getContext<InitiativeTracker>("plugin");
    const { data } = tracker;

    let encounterName = $state(untrack(() => initialName ?? ""));
    let query = $state(""), checking = $state(false), busy = $state(false), error = $state(""), deleting = $state("");
    let title = $derived(mode === "save" ? "Save encounter" : "Load encounter");
    let recovery = $derived(showRecovery && !query.trim() ? $data.previousBattle : null);
    let matches = $derived(Object.entries($data.encounters).filter(([name]) => name.toLowerCase().includes(query.trim().toLowerCase()))
        .sort(([a, first], [b, second]) => (second?.timestamp ?? 0) - (first?.timestamp ?? 0) || a.localeCompare(b)));

    async function save() {
        const trimmed = encounterName.trim();
        if (!trimmed || busy) return;
        busy = true;
        error = "";
        try {
            const encounter = { ...getSnapshot(), name: trimmed, timestamp: Date.now() };
            if (!await plugin.saveEncounter(trimmed, encounter, checking)) {
                checking = true;
                return;
            }
            onSaved?.(trimmed);
            onCancel?.();
        } catch { error = "Could not save the encounter. Please try again."; }
        finally { busy = false; }
    }

    async function load(encounter: InitiativeViewState) {
        if (busy) return;
        busy = true;
        error = "";
        try {
            if (!encounter) throw new Error("Empty encounter record");
            if (await restore?.(encounter) === false) {
                error = "Could not switch encounters. Please try again.";
                return;
            }
            onCancel?.();
        } catch (failure) {
            console.error("Could not restore the encounter.", failure);
            error = "Could not restore this encounter. Your current encounter was kept.";
        } finally { busy = false; }
    }

    async function remove(name: string) {
        busy = true;
        error = "";
        try {
            await plugin.removeEncounter(name);
            deleting = "";
        } catch { error = "Could not delete the encounter. Please try again."; }
        finally { busy = false; }
    }
</script>
<div class="coz-tracker-panel library-panel" role="dialog" tabindex="-1" aria-modal="false" {@attach fromAction(accessibleName, () => (title))} {@attach fromAction(floatingPanel, () => ({centred: true}))}
    onkeydown={(event) => { if (event.key === 'Escape' && !busy) { event.stopPropagation(); onCancel?.(); } }}>
    <header><strong>{title}</strong><button type="button" aria-label="Close encounter library" disabled={busy} onclick={() => onCancel?.()}>×</button></header>
    {#if mode === 'save'}
        <form class="panel-form" onsubmit={preventDefault(save)}>
            <div class="panel-scroll form-fields">
                <label>Encounter name<input type="text" autocomplete="off" bind:value={encounterName} oninput={() => checking = false} disabled={busy} /></label>
                {#if checking}<p>A saved encounter already uses this name.</p>{/if}
                {#if error}<p role="alert">{error}</p>{/if}
            </div>
            <footer><button type="button" disabled={busy} onclick={() => onCancel?.()}>Cancel</button>
                <button class="mod-cta" type="submit" disabled={!encounterName.trim() || busy}>{checking ? 'Overwrite encounter' : 'Save encounter'}</button></footer>
        </form>
    {:else}
        <label><input type="search" aria-label="Find a saved encounter" placeholder="Find a saved encounter" bind:value={query} oninput={() => deleting = ''} /></label>
        <div class="panel-scroll encounter-list">
            {#if error}<p role="alert">{error}</p>{/if}
            {#if recovery}
                <div class="saved-row">
                    <button type="button" disabled={busy} class="saved-encounter previous-battle"
                        onclick={() => load({ ...recovery, roll: false, rollHP: false })}>
                        <strong>Previous Battle</strong>
                        <small>{recovery.name || "Unnamed encounter"} · Round {recovery.round === 0 ? 1 : recovery.round ?? 1} · Recovery</small>
                    </button>
                </div>
            {/if}
            {#each matches as [name, encounter] (name)}
                <div class="saved-row">
                    <button type="button" disabled={busy} class="saved-encounter" onclick={() => load(encounter)}>
                        <strong>{name}</strong>
                        <small>{Array.isArray(encounter?.creatures) ? `${encounter.creatures.length} combatant${encounter.creatures.length === 1 ? '' : 's'}` : 'Unreadable encounter'}{#if encounter?.timestamp} · {new Date(encounter.timestamp).toLocaleDateString()}{/if}</small>
                    </button>
                    {#if deleting === name}
                        <button type="button" disabled={busy} onclick={() => deleting = ''}>Keep</button>
                        <button type="button" disabled={busy} onclick={() => remove(name)} aria-label={`Confirm deletion of ${name}`}>Delete</button>
                    {:else}
                        <button type="button" disabled={busy} onclick={() => deleting = name} aria-label={`Delete ${name}`}>×</button>
                    {/if}
                </div>
            {:else}
                {#if !recovery}<p>{query.trim() ? 'No encounters match that search.' : 'Saved encounters will appear here.'}</p>{/if}
            {/each}
        </div>
    {/if}
</div>
<style>
    .library-panel { width:420px; }
    .panel-form { display:flex; flex:1 1 auto; flex-direction:column; min-height:0; }
    label { display:flex;flex-direction:column;gap:0.4rem; }
    input { width:100%; }
    .encounter-list { display:grid; align-content:start; gap:0.35rem; }
    .saved-row { display:flex; align-items:center; gap:0.35rem; min-width:0; }
    .saved-encounter { display:grid; flex:1; min-width:0; height:auto; justify-items:start; gap:0.2rem; text-align:left; padding:0.45rem 0.6rem; white-space:normal; overflow-wrap:anywhere; }
    small, p { color:var(--text-muted); }
    p { margin:0.45rem 0; }
</style>
