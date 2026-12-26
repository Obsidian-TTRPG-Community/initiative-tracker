<script lang="ts">
    import { fromAction } from "svelte/attachments";
    import { stopPropagation } from 'svelte/legacy';

    import { setIcon } from "obsidian";

    import CreatureTemplate from "./Creature.svelte";

    import { AC, DICE, HP } from "src/utils";
    import type { Creature } from "src/utils/creature";

    import { dndzone } from "svelte-dnd-action";
    import { flip } from "svelte/animate";
    import { showCreatureMenu } from "./creature-menu";

    import { tracker } from "../../stores/tracker";
    import type InitiativeTracker from "src/main";
    import { getContext } from "svelte";

    const plugin = getContext<InitiativeTracker>("plugin");
    const { state: inCombat, ordered, dragEnabled, data } = tracker;

    const dragItems = (creatures: Creature[]) => creatures.map((creature) => ({ creature, id: creature.id }));
    let items = $derived(dragItems($ordered));
    let showBaseColorColumn = $derived($data?.showBaseColorColumn ?? true);

    const hpIcon = (node: HTMLElement) => {
        setIcon(node, HP);
    };
    const acIcon = (node: HTMLElement) => {
        setIcon(node, AC);
    };
    const baseColorIcon = (node: HTMLElement) => {
        setIcon(node, "palette");
    };
    const flipDurationMs = 300;
    function handleDndConsider(
        e: CustomEvent<GenericDndEvent<{ creature: Creature; id: string }[]>>
    ) {
        items = e.detail.items;
    }
    function handleDndFinalize(
        e: CustomEvent<GenericDndEvent<{ creature: Creature; id: string }[]>>
    ) {
        tracker.reorder(e.detail.items.map(({ creature }) => creature), e.detail.info.id);
        items = dragItems($ordered);
    }

    const diceIcon = (node: HTMLElement) => {
        setIcon(node, DICE);
    };
    const dragLockIcon = (node: HTMLElement, locked: boolean) => {
        const update = (isLocked: boolean) => setIcon(node, isLocked ? "lock" : "unlock");
        update(locked);
        return { update };
    };
    const toggleDragLock = async () => {
        $dragEnabled = !$dragEnabled;
        plugin.data.dragEnabled = $dragEnabled;
        await plugin.saveSettings();
    };
    interface Props {
        onEdit?: (value: Creature) => void;
        onOpenCombatant?: (value: { creature: Creature; newLeaf: boolean }) => void;
    }
    let { onEdit, onOpenCombatant }: Props = $props();
    const reorderHint = $props.id();
</script>

<span id={reorderHint} hidden>Press Space, use the arrow keys to reorder, then press Space again.</span>
<table class="initiative-tracker-table">
    <colgroup>
        {#if showBaseColorColumn}
            <col class="base-colour-column" />
        {/if}
        <col class="initiative-column" />
        <col class="name-column" />
        <col class="hp-column" />
        <col class="ac-column" />
    </colgroup>
    {#if $ordered.length}
        <thead class="tracker-table-header">
            <tr>
                {#if showBaseColorColumn}
                    <th class="icon-header">
                        <div
                            class="table-header-button"
                            {@attach fromAction(baseColorIcon)}
                            title="Mini Colour Indicator"
                            aria-label="Mini Colour Indicator"></div>
                    </th>
                {/if}
                <th class="icon-header">
                    <button type="button"
                        class="table-header-button"
                        {@attach fromAction(diceIcon)}
                        aria-label="Re-Roll Initiatives"
                        onclick={() => tracker.roll(plugin)}></button>
                </th>
                <th class="left">
                    <div class="name-header">
                        <span>Name</span>
                        <button type="button" aria-label={$dragEnabled ? "Lock creature order" : "Unlock creature order"}
                            class="table-header-button inline-drag-lock"
                            {@attach fromAction(dragLockIcon, () => (!$dragEnabled))}
                            onclick={stopPropagation(toggleDragLock)}></button>
                    </div>
                </th>
                <th {@attach fromAction(hpIcon)} class="center"></th>
                <th {@attach fromAction(acIcon)} class="center"></th>
            </tr>
        </thead>
        <tbody
            {@attach fromAction(dndzone, () => ({
                items,
                flipDurationMs,
                dropTargetStyle: {},
                morphDisabled: true,
                // The drag lock only disables reordering. Keep the native row and its buttons exposed.
                autoAriaDisabled: true,
                zoneTabIndex: -1,
                zoneItemTabIndex: $dragEnabled ? 0 : -1,
                dragDisabled: !$dragEnabled
            }))}
            onconsider={handleDndConsider}
            onfinalize={handleDndFinalize}
        >
            {#each items as { creature, id } (id)}
                <tr
                    class={["draggable initiative-tracker-creature", { "disabled": !creature.enabled, "active": $inCombat && creature.active, "viewing": creature.viewing, "friendly": creature.friendly }]}

                    aria-describedby={$dragEnabled ? reorderHint : undefined}
                    animate:flip={{ duration: flipDurationMs }}
                    data-hp={creature.hp}
                    data-hp-max={creature.current_max}
                    data-hp-percent={Math.round(
                        creature.max ? ((creature.hp ?? 0) / creature.max) * 100 : 0
                    )}
                    onclick={(e) => {
                        if ((e.target as Element).closest(".statuses")) return;
                        onOpenCombatant?.({ creature, newLeaf: e.ctrlKey || e.metaKey });
                        e.stopPropagation();
                    }}
                    oncontextmenu={(evt) => {
                        evt.stopPropagation();
                        evt.preventDefault();
                        showCreatureMenu(
                            creature,
                            () => onEdit?.(creature),
                            evt,
                            evt.view?.document
                        );
                    }}
                >
                    <CreatureTemplate
                        {creature}
                        {showBaseColorColumn}
                        {onEdit}
                        {onOpenCombatant}
                    />
                </tr>
            {/each}
        </tbody>
    {/if}
</table>
{#if !$ordered.length}
    <div class="no-creatures">
        <p>Add a creature to get started!</p>
        <small>Players may be created in settings.</small>
    </div>
{/if}

<style scoped>
    .no-creatures {
        margin: 1rem;
        text-align: center;
    }
    .initiative-tracker-table {
        padding: 0.5rem;
        align-items: center;
        gap: 0.25rem 0.5rem;
        width: 100%;
        min-width: 100%;
        margin-left: 0rem;
        table-layout: fixed;
        border-collapse: separate;
        border-spacing: 0 2px;
    }
    .base-colour-column {
        width: 2rem;
    }
    .initiative-column {
        width: 2.5rem;
    }
    .name-column {
        width: auto;
    }
    .hp-column {
        width: 4.75rem;
    }
    .ac-column {
        width: 2.75rem;
    }
    @media (pointer:coarse) {
        .base-colour-column, .ac-column { width:2.75rem; }
        .initiative-column { width:3rem; }
        .hp-column { width:3.75rem; }
    }

    .left {
        text-align: left;
    }
    .center {
        text-align: center;
    }
    .icon-header {
        padding-right: 0;
        padding-left: 0;
        text-align: center;
    }
    .table-header-button {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 100%;
        margin: 0;
    }
    .table-header-button :global(.clickable-icon) {
        margin: 0;
    }
    .name-header {
        display: flex;
        align-items: center;
        gap: 0.25rem;
        min-height: var(--icon-size);
    }
    .inline-drag-lock {
        width: auto;
    }

    .tracker-table-header {
        font-weight: bolder;
    }

    .initiative-tracker-creature {
        position: relative;
    }
    .initiative-tracker-creature.active {
        background-color: rgba(0, 0, 0, 0.1);
    }
    :global(.theme-dark) .initiative-tracker-creature.active {
        background-color: rgba(255, 255, 255, 0.1);
    }
    .initiative-tracker-creature.disabled :global(*) {
        color: var(--text-faint);
    }
    .initiative-tracker-creature :global(td) {
        border-top: 1px solid transparent;
        border-bottom: 1px solid transparent;
    }
    .initiative-tracker-creature :global(td:first-child) {
        border-left: 1px solid transparent;
    }
    .initiative-tracker-creature :global(td:last-child) {
        border-right: 1px solid transparent;
    }
    .initiative-tracker-creature:hover :global(td),
    .initiative-tracker-creature.viewing :global(td) {
        border-top: 1px solid var(--background-modifier-border);
        border-bottom: 1px solid var(--background-modifier-border);
    }
    .initiative-tracker-creature:hover :global(td:first-child),
    .initiative-tracker-creature.viewing :global(td:first-child) {
        border-left: 1px solid var(--background-modifier-border);
    }
    .initiative-tracker-creature:hover :global(td:last-child),
    .initiative-tracker-creature.viewing :global(td:last-child) {
        border-right: 1px solid var(--background-modifier-border);
    }
</style>
