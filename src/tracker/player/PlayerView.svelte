<script lang="ts">
    import { fromAction } from "svelte/attachments";
    import { setIcon } from "obsidian";
    import { fade } from "svelte/transition";

    import { AC, FRIENDLY, HP, INITIATIVE } from "src/utils";
    import type { Creature } from "src/utils/creature";
    import type { InitiativeTrackerData } from "src/settings/settings.types";

    import { tracker } from "../stores/tracker";
    import { formatCondition } from "src/utils/conditions";
    const { state: inCombat, ordered, data } = tracker;

    const hpIcon = (node: HTMLElement) => {
        setIcon(node, HP);
    };
    const acIcon = (node: HTMLElement) => {
        setIcon(node, AC);
    };
    const iniIcon = (node: HTMLElement) => {
        setIcon(node, INITIATIVE);
    };

    const getHpStatus = (hp: number, max: number) => {
        if (!max || hp == null) return "";
        if (hp <= 0) return "Defeated";
        if (hp < max / 2) return "Bloodied";
        if (hp < max) return "Hurt";
        return "Healthy";
    };

    function showHP(c: Creature, settings: InitiativeTrackerData, combat: boolean) {
        if (!c.player) return false;
        if (settings.diplayPlayerHPValues === true) return true;
        const mode = settings.playerHPException;
        const full = c.current_max > 0 && c.hp >= c.current_max;
        return (!combat && (mode === "outsideCombat" || mode === "outsideCombatOrFull")) ||
            (full && (mode === "whenFull" || mode === "outsideCombatOrFull"));
    }

    const amIActive = (creature: Creature) => {
        if (creature.hidden) return false;
        if (creature.active) return true;

        const active = $ordered.findIndex((c) => c.active);
        const index = $ordered.indexOf(creature);
        if (active == -1 || active < index) return false;

        const remaining = $ordered.slice(index + 1, active + 1);
        if (remaining.every((c) => c.hidden)) return true;
        return false;
    };

    // Tracker updates can mutate a Creature in place. Give keyed rows a fresh
    // render input on each notification while keeping the combatant identity.
    let activeAndVisible = $derived($ordered
        .filter(c => c.enabled && !c.hidden)
        .map(creature => ({ creature, id: creature.id })));
    let showAC = $derived(($data.playerViewAC === "individual" || $data.playerViewAC === "sameName")
        && activeAndVisible.some(({ creature: c }) => !c.player && !c.friendly && c.revealedAC && c.current_ac != null));

    const name = (creature: Creature) => creature.getName();
    const friendIcon = (node: HTMLElement) => {
        setIcon(node, FRIENDLY);
    };
</script>

<table class="initiative-tracker-table" transition:fade>
    <thead class="tracker-table-header">
        <tr>
            <th style="width:5%"><strong {@attach fromAction(iniIcon)}></strong></th>
            <th class="left" style="width:30%"><strong>Name</strong></th>
            <th style="width:15%" class="center"><strong {@attach fromAction(hpIcon)}></strong></th>
            {#if showAC}<th class="center" style="width:12%"><strong aria-label="AC" {@attach fromAction(acIcon)}></strong></th>{/if}
            <th><strong> Statuses </strong></th>
        </tr>
    </thead>
    <tbody>
        {#each activeAndVisible as { creature, id } (id)}
            <tr class={{ "active": amIActive(creature) && $inCombat }}>
                <td class="center">{creature.initiative}</td>
                <td class={["name", { "ally": creature.friendly }]} >
                    {#if ($data.showPlayerViewColours ?? true) && creature.baseColor}
                        <span class="mini-colour" style:background-color={creature.baseColor} title={`Mini Colour Indicator: ${creature.baseColor}`}></span>
                    {/if}
                    {#if creature.friendly}
                        <div
                            class="contains-icon"
                            {@attach fromAction(friendIcon)}
                            aria-label={`This creature is an ally.`}></div>
                    {/if}
                    {name(creature)}
                </td>
                <td

                    class={[getHpStatus(creature.hp, creature.current_max).toLowerCase(), { "center": true }]}
                >
                    {#if showHP(creature, $data, $inCombat)}
                        <div class="center">{@html creature.hpDisplay}</div>
                    {:else}
                        <span>{getHpStatus(creature.hp, creature.current_max)}</span>
                    {/if}
                </td>
                {#if showAC}
                    <td class="center">{#if creature.revealedAC && !creature.player && !creature.friendly}{creature.current_ac ?? ""}{/if}</td>
                {/if}
                <td class="center">
                    {[...creature.status].map(formatCondition).join(", ")}
                </td>
            </tr>
        {/each}
    </tbody>
</table>

<style scoped>
    .ally { font-weight: 700; }
    .mini-colour { display: inline-block; flex-shrink: 0; width: 0.85em; height: 0.85em; border: 1px solid var(--background-modifier-border); border-radius: 50%; }
    .full-center {
        width: 100%;
        height: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
    }
    .initiative-tracker-table {
        padding: 0.5rem;
        align-items: center;
        gap: 0.25rem 0.5rem;
        width: 100%;
        margin-left: 0rem;
        table-layout: fixed;
        border-collapse: separate;
        border-spacing: 0 2px;
        font-size: larger;
    }
    .left {
        text-align: left;
    }
    td, th { overflow-wrap: anywhere; }
    .name > .contains-icon { display: inline-flex; vertical-align: middle; }
    .name > span, .name > .contains-icon { margin-inline-end: 0.35em; }
    .center {
        text-align: center;
    }
    .healthy {
        color: var(--text-success);
    }
    .hurt {
        color: var(--text-warning);
    }
    .bloodied {
        color: var(--text-error);
    }
    .defeated {
        color: var(--text-faint);
    }
    .active {
        background-color: rgba(0, 0, 0, 0.1);
    }
    :global(.theme-dark) .active {
        background-color: rgba(255, 255, 255, 0.1);
    }
</style>
