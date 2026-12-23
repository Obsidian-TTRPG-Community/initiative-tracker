<script lang="ts">
    import { setIcon } from "obsidian";

    import type InitiativeTracker from "src/main";
    import { tracker } from "src/tracker/stores/tracker";
    import { START_ENCOUNTER } from "src/utils";
    import type { Creature } from "src/utils/creature";
    import { expandEncounterCreatures } from "../encounter-creatures";
    import type { DiceRollerStack } from "src/types/dice-roller";
    import { setContext } from "svelte";

    export let creatures: Map<Creature, number | string>;

    export let plugin: InitiativeTracker;

    export let rollHP: boolean = plugin.data.rollHP;

    const creatureMap: Map<Creature, number> = new Map();
    const rollerMap: Map<Creature, DiceRollerStack> = new Map();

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

    const openButton = (node: HTMLElement) => {
        setIcon(node, START_ENCOUNTER);
    };
    const open = () => {
        const creatures = expandEncounterCreatures(creatureMap);

        return plugin.startEncounter({
            creatures: creatures.map((c) => c.toJSON()),
            name: null,
            state: false,
            round: 1,
            logFile: null,
            newLog: true,
            roll: true
        });
    };

    const addButton = (node: HTMLElement) => {
        setIcon(node, "plus-circle");
    };

    const add = async (evt: MouseEvent) => {
        if (!plugin.view) {
            await plugin.addTrackerView();
        }
        const creatures = expandEncounterCreatures(creatureMap);
        try {
            await tracker.add(plugin, rollHP, ...creatures);
        } catch (error) {
            plugin.reportFailure("Could not add these creatures to the tracker.", error);
        }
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
</script>

<span class="encounter-line encounter-row">
    <span>
        {#if creatures.size}
            {#each [...creatures] as [creature, count], index}
                <span aria-label={label(creature)}
                    >{joiner(index, creatures.size)}<strong
                        use:rollerEl={creature}
                    />
                    <span
                        class="creature-name"
                        on:click={(evt) => plugin.openCombatant(creature, evt.ctrlKey || evt.metaKey)}
                        >{#if creature.display && creature.display != creature.name}{creature.display}{count ==
                            1
                                ? ""
                                : "s"} ({creature.name}){:else}{creature.name}{count ==
                            1
                                ? ""
                                : "s"}{/if}</span
                    ></span
                >
            {/each}
        {:else}
            -
        {/if}
    </span>
    <span class="icons">
        <button type="button" class="clickable-icon"
            use:openButton
            on:click|stopPropagation={open}
            aria-label="Begin Encounter"
        ></button>
        <button type="button" class="clickable-icon"
            use:addButton
            on:click|stopPropagation={add}
            aria-label="Add to Encounter"
        ></button>
    </span>
</span>

<style>
    .creature-name {
        cursor: pointer;
    }
    .encounter-line {
        display: inline-flex;
        align-items: center;
        gap: 0.4em;
        vertical-align: middle;
    }
    .icons {
        display: flex;
    }
    .icons button.clickable-icon {
        height: auto;
        background: transparent;
        box-shadow: none;
        padding: 0.2em;
    }
</style>
