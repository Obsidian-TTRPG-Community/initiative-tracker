<script lang="ts">
    import { SvelteMap } from "svelte/reactivity";
    import { untrack } from "svelte";
    import { fromAction } from "svelte/attachments";
    import { setIcon } from "obsidian";
    import { getRpgSystem, DICE, RANDOM_HP, START_ENCOUNTER } from "src/utils";

    import type { Creature } from "src/utils/creature";
    import { expandEncounterCreatures, getEncounterEnemies } from "../encounter-creatures";
    import { ADD_PARTY_LEVELS, ADD_PARTY_LEVELS_HELP, needsPartyLevels } from "src/utils/difficulty-scale";
    import type InitiativeTracker from "src/main";
    import { tracker } from "src/tracker/stores/tracker";
    import type { CreatureState } from "src/types/creatures";
    import CreatureComponent from "./Creature.svelte";
    import { setContext } from "svelte";
    import type { DiceRollerStack } from "src/types/dice-roller";


    interface Props {
        plugin: InitiativeTracker;
        name?: string;
        creatures?: Map<Creature, number | string>;
        players: string[];
        resolvePlayers?: () => string[];
        party?: string;
        useSavedRoster?: boolean;
        hide?: string[];
        rollHP?: boolean;
        playerLevels: number[];
    }

    let {
        plugin,
        name = "Encounter",
        creatures = new Map(),
        players,
        resolvePlayers = () => players,
        party = null,
        useSavedRoster = false,
        hide = [],
        rollHP = plugin.data.rollHP,
        playerLevels
    }: Props = $props();
    setContext("plugin", untrack(() => plugin));

    const creatureMap = new SvelteMap<Creature, number>();
    const rollerMap: Map<Creature, DiceRollerStack> = new Map();
    let rpgSystem = $derived(getRpgSystem(plugin));

    // Roll quantities once per rendered block. Later die events update the map in place.
    untrack(() => {
        for (let [creature, count] of creatures) {
            let number: number = Number(count);

            if (plugin.canUseDiceRoller) {
                let roller = plugin.getRoller(`${count}`);
                if (!roller) {
                    creatureMap.set(creature, number);
                } else {
                    roller.on("new-result", () => {
                        creatureMap.set(creature, roller.result);
                    });
                    rollerMap.set(creature, roller);
                    roller.rollSync();
                }
            } else {
                creatureMap.set(creature, number);
            }
        }
    });

    let missingPartyLevels = $derived(needsPartyLevels(rpgSystem.getDifficultyThresholds(playerLevels)));
    let difficulty = $derived(missingPartyLevels ? null
        : rpgSystem.getEncounterDifficulty(getEncounterEnemies(creatureMap), playerLevels));

    const openButton = (node: HTMLElement) => {
        setIcon(node, START_ENCOUNTER);
    };

    const open = () => {
        const creatures = expandEncounterCreatures(creatureMap);
        const transformedCreatures: CreatureState[] = [];
        const playersForEncounter = resolvePlayers().map(name => plugin.getPlayerByName(name));

        for (const creature of [...playersForEncounter, ...creatures]) {
            transformedCreatures.push(creature.toJSON());
        }
        return plugin.startEncounter({
            creatures: transformedCreatures,
            name,
            round: 1,
            state: false,
            logFile: null,
            roll: true,
            rollHP,
            newLog: true
        }, useSavedRoster);
    };

    const addButton = (node: HTMLElement) => {
        setIcon(node, "plus-with-circle");
    };

    const add = async (evt: MouseEvent) => {
        if (!plugin.view && !plugin.combatLeaf) {
            await plugin.addTrackerView();
        }
        const creatures = expandEncounterCreatures(creatureMap);
        for (const player of resolvePlayers()) creatures.push(plugin.getPlayerByName(player));
        tracker.add(plugin, rollHP, ...creatures);
    };

    const rollerEl = (node: HTMLElement, creature: Creature) => {
        if (
            plugin.canUseDiceRoller &&
            rollerMap.has(creature) &&
            !rollerMap.get(creature)!.isStatic
        ) {
            node.appendChild(
                rollerMap.get(creature)?.containerEl ??
                    createSpan({ text: `${creatureMap.get(creature)}` })
            );
        } else {
            node.setText(`${creatureMap.get(creature)}`);
        }
    };

    const label = (creature: Creature) => {
        if (!creature) return;
        let label = [];
        if (creature.hasHP) {
            label.push(`HP: ${creature.hp}`);
        }
        if (creature.ac != null && creature.ac !== "") {
            label.push(`AC: ${creature.ac}`);
        }
        if (creature.modifier) {
            label.push(`MOD: ${creature.modifier}`);
        }
        return `${label.join(", ")}`;
    };

    let allRolling =
        $derived(rollHP &&
        [...creatures.keys()].filter((c) => c.hit_dice?.length).length ==
            creatures.size);

    const rollEl = (node: HTMLElement) => {
        setIcon(node, RANDOM_HP);
    };
</script>

<div class="encounter-instance">
    <div class="encounter-name">
        <h3 data-heading={name} class="initiative-tracker-name">{name}</h3>
        <div class="icons">
            <button type="button" class="clickable-icon" {@attach fromAction(openButton)} onclick={open} aria-label="Start Encounter"></button>
            <button type="button" class="clickable-icon" {@attach fromAction(addButton)} onclick={add} aria-label="Add to Encounter"></button>
        </div>
    </div>
    <div class="creatures-container">
        {#if !hide.includes("players")}
            {#if players instanceof Array && players.length}
                <div class="encounter-creatures encounter-players">
                    <h4>{party ? party : "Players"}</h4>
                    <ul>
                        {#each players as player}
                            <li>
                                <span>{player}</span>
                            </li>
                        {/each}
                    </ul>
                </div>
            {:else if !players}
                <div class="encounter-creatures encounter-players">
                    <h4>No Players</h4>
                </div>
            {/if}
        {/if}
        <div class="encounter-creatures">
            {#if !hide.includes("creatures")}
                <h4 class="creatures-header">
                    Creatures
                    {#if allRolling}
                        <span
                            class="has-icon"
                            aria-label="Rolling for HP"
                            {@attach fromAction(rollEl)}></span>
                    {/if}
                </h4>
                {#if creatures.size}
                    <ul>
                        {#each [...creatures] as [creature, count]}
                            <li
                                aria-label={label(creature)}
                                class="creature-li"
                            >
                                <CreatureComponent
                                    {creature}
                                    xp={rpgSystem.getCreatureDifficulty(
                                        creature,
                                        playerLevels
                                    )}
                                    shouldShowRoll={!allRolling && rollHP}
                                    {count}
                                >
                                    <strong
                                        class="creature-amount"
                                        {@attach fromAction(rollerEl, () => (creature))}></strong>
                                </CreatureComponent>
                            </li>
                        {/each}
                    </ul>
                {:else}
                    <strong>No creatures</strong>
                {/if}
            {/if}
        </div>
        {#if plugin.data.displayDifficulty}
            <div class="encounter-xp difficulty">
                {#if missingPartyLevels}
                    <span class="difficulty-label" aria-label={ADD_PARTY_LEVELS_HELP}>{ADD_PARTY_LEVELS}</span>
                {:else if difficulty}
                    <span
                        aria-label={difficulty.summary}
                        class={difficulty.cssClass}
                    >
                        <strong class="difficulty-label"
                            >{difficulty.displayName}</strong
                        >
                        {#if difficulty.value > 0}
                            <span class="xp-parent difficulty">
                                <span class="paren left">(</span>
                                <span class="xp-container">
                                    <span class="xp number">{rpgSystem.formatDifficultyValue(difficulty.value)}</span>
                                    <span class="xp text">{rpgSystem.valueUnit}</span>
                                </span>
                                <span class="paren right">)</span>
                            </span>
                        {/if}
                    </span>
                {/if}
            </div>
        {/if}
    </div>
</div>

<style>
    .encounter-name {
        display: flex;
        justify-content: flex-start;
        align-items: center;
    }
    .encounter-name .initiative-tracker-name {
        margin: 0;
    }
    .encounter-instance
        > .creatures-container
        > .encounter-creatures:first-of-type
        h4,
    .encounter-creatures > ul {
        margin-top: 0;
    }
    .creature-li {
        width: fit-content;
    }
    .xp-parent {
        display: inline-flex;
    }
    .difficulty {
        width: fit-content;
    }
    .deadly .difficulty-label {
        color: var(--color-red, red);
    }
    .hard .difficulty-label {
        color: var(--color-orange, orange);
    }
    .medium .difficulty-label {
        color: var(--color-yellow, yellow);
    }
    .easy .difficulty-label {
        color: var(--color-green, green);
    }
    .trivial .difficulty-label {
        color: var(--text-muted, #aaaaaa);
    }
    .icons {
        display: flex;
    }
    .icons > button:first-child {
        margin-right: 0;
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
</style>
