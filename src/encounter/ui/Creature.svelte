<script lang="ts">
    import { fromAction } from "svelte/attachments";
    import { setIcon } from "obsidian";
    import type InitiativeTracker from "src/main";
    import { FRIENDLY, HIDDEN, RANDOM_HP, getRpgSystem } from "src/utils";
    import type { Creature } from "src/utils/creature";
    import { getContext } from "svelte";

    const plugin = getContext<InitiativeTracker>("plugin");
    const rpgSystem = getRpgSystem(plugin);

    interface Props {
        creature: Creature;
        count: string | number;
        xp: number;
        shouldShowRoll: boolean;
        children?: import('svelte').Snippet;
    }

    let {
        creature,
        count,
        xp,
        shouldShowRoll,
        children
    }: Props = $props();

    const rollEl = (node: HTMLElement) => {
        setIcon(node, RANDOM_HP);
    };
    const friendly = (node: HTMLElement) => {
        setIcon(node, FRIENDLY);
    };
    const hidden = (node: HTMLElement) => {
        setIcon(node, HIDDEN);
    };
</script>

{@render children?.()}
<div class="creature-container">
    {#if creature.friendly}
        <span class="has-icon" {@attach fromAction(friendly)}></span>
    {/if}
    {#if creature.hidden}
        <span class="has-icon" {@attach fromAction(hidden)}></span>
    {/if}
    <button type="button" data-tracker-text class="creature-name" onclick={(evt) => plugin.openCombatant(creature, evt.ctrlKey || evt.metaKey)}>
        {#if creature.display && creature.display != creature.name}
            {creature.display}{count == 1 ? "" : "s"} ({creature.name})
        {:else}
            {creature.name}{count == 1 ? "" : "s"}
        {/if}
        {#if shouldShowRoll && creature.hit_dice?.length}
            <span class="has-icon" aria-label="Rolling for HP" {@attach fromAction(rollEl)}></span>
        {/if}
    </button>
    {#if xp}
        <span class="xp-parent">
            <span class="paren left">&nbsp;(</span>
            <span class="xp-container">
                <span class="xp number"
                    >{rpgSystem.formatDifficultyValue(xp)}</span
                >
                <span class="xp text">{rpgSystem.valueUnit}</span>
            </span>
            <span class="paren right">)</span>
        </span>
    {/if}
</div>

<style>
    .has-icon,
    .creature-container {
        display: inline-flex;
        align-items: center;
    }
    .creature-name {
        cursor: pointer;
    }
    .creature-name {
        display: inline-flex;
        align-items: center;
        gap: 0.25rem;
    }
    .has-icon {
        display: flex;
        align-items: center;
    }
    .xp-parent {
        display: inline-flex;
    }
</style>
