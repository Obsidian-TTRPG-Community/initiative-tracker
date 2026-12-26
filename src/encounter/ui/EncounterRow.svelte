<script lang="ts">
    import { SvelteMap } from "svelte/reactivity";
    import { untrack } from "svelte";
    import { fromAction } from "svelte/attachments";
    import { ExtraButtonComponent, setIcon } from "obsidian";

    import type InitiativeTracker from "src/main";
    import { tracker } from "src/tracker/stores/tracker";
    import {
        DEFAULT_UNDEFINED,
        getRpgSystem,
        RANDOM_HP,
        START_ENCOUNTER
    } from "src/utils";
    import type { Creature } from "src/utils/creature";
    import { expandEncounterCreatures, getEncounterEnemies } from "../encounter-creatures";
    import { ADD_PARTY_LEVELS, ADD_PARTY_LEVELS_HELP, needsPartyLevels } from "src/utils/difficulty-scale";
    import CreatureComponent from "./Creature.svelte";
    import type { DiceRollerStack } from "src/types/dice-roller";
    import { setContext } from "svelte";

    interface Props {
        name?: string;
        creatures: Map<Creature, number | string>;
        players: string[];
        resolvePlayers?: () => string[];
        useSavedRoster?: boolean;
        hide?: string[];
        playerLevels: number[];
        plugin: InitiativeTracker;
        headers: string[];
        rollHP?: boolean;
    }

    let {
        name = "Encounter",
        creatures,
        players,
        resolvePlayers = () => players,
        useSavedRoster = false,
        hide = [],
        playerLevels,
        plugin,
        headers,
        rollHP = plugin.data.rollHP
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

    const open = (node: HTMLElement) => {
        new ExtraButtonComponent(node)
            .setIcon(START_ENCOUNTER)
            .setTooltip("Begin Encounter")
            .onClick(() => {
                const creatures = expandEncounterCreatures(creatureMap).map(creature => creature.toJSON());
                const playerList = resolvePlayers().map((p) =>
                    plugin.getPlayerByName(p).toJSON()
                );

                return plugin.startEncounter({
                    creatures: [...playerList, ...creatures],
                    name,
                    round: 1,
                    state: false,
                    logFile: null,
                    newLog: true,
                    roll: true,
                    rollHP
                }, useSavedRoster);
            });
    };

    const addButton = (node: HTMLElement) => {
        setIcon(node, "plus-with-circle");
    };

    const add = async (evt: MouseEvent) => {
        if (!plugin.view) {
            await plugin.addTrackerView();
        }
        const view = plugin.view;
        const creatures = expandEncounterCreatures(creatureMap);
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

    const joiner = (index: number, length: number) => {
        if (length == 1 || index == 0) return "";
        const delim = length > 2 ? "," : "";
        if (index == length - 1) return `${delim} and `;
        return `${delim} `;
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

    const rollEl = (node: HTMLElement) => {
        setIcon(node, RANDOM_HP);
    };
</script>

<tr class="encounter-row">
    <td>{name}</td>
    {#if headers.includes("creatures")}
        <td>
            <ul class="encounter-creatures encounter-list">
                {#if !hide.includes("creatures") && creatures.size}
                    {#each [...creatures] as [creature, count]}
                        <li aria-label={label(creature)}>
                            <CreatureComponent
                                {creature}
                                xp={rpgSystem.getCreatureDifficulty(
                                    creature,
                                    playerLevels
                                )}
                                shouldShowRoll={rollHP}
                                {count}
                            >
                                <strong
                                    class="creature-amount"
                                    {@attach fromAction(rollerEl, () => (creature))}></strong>
                            </CreatureComponent>
                        </li>
                    {/each}
                {:else}
                    -
                {/if}
            </ul>
        </td>
    {/if}
    {#if headers.includes("players")}
        <td>
            <ul class="encounter-players encounter-list">
                {#if !hide.includes("players") && players instanceof Array && players.length}
                    {#each players as player}
                        <li>
                            {player}
                        </li>
                    {/each}
                {:else}
                    -
                {/if}
            </ul>
        </td>
    {/if}
    {#if plugin.data.displayDifficulty}
        <td>
            <div class="encounter-xp difficulty">
                {#if missingPartyLevels}
                    <span class="difficulty-label" aria-label={ADD_PARTY_LEVELS_HELP}>{ADD_PARTY_LEVELS}</span>
                {:else if Number.isFinite(difficulty.value) && difficulty.displayName !== DEFAULT_UNDEFINED}
                    <span
                        aria-label={difficulty.summary}
                        class={difficulty.cssClass}
                    >
                        <strong class="difficulty-label">
                            {difficulty.displayName}
                        </strong>
                    </span>
                {:else}
                    {DEFAULT_UNDEFINED}
                {/if}
            </div>
        </td>
    {/if}
    <td>
        <div class="icons">
            <div {@attach fromAction(open)}></div>
            <button type="button" class="clickable-icon" {@attach fromAction(addButton)} onclick={add} aria-label="Add to Encounter"></button>
        </div>
    </td>
</tr>

<style>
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
    ul {
        margin: 0;
    }
</style>
