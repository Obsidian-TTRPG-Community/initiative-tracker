<script lang="ts">
    import { fromAction } from "svelte/attachments";
    import { tracker } from "src/tracker/stores/tracker";
    import { bestiaryValue } from "../../stores/bestiary-value";
    import { tooltip } from "src/ui/tooltip";
    import type { SRDMonster } from "src/types/creatures";
    import { setIcon } from "obsidian";
    import { getContext } from "svelte";
    import { encounter } from "../../stores/encounter";
    import Nullable from "../Nullable.svelte";
    import { convertFraction, DEFAULT_UNDEFINED } from "src/utils";
    import { Creature as CreatureCreator } from "src/utils/creature";
    import type { createTable } from "src/builder/stores/table/table";
    import type InitiativeTracker from "src/main";

    const { players } = encounter;
    const { average, levels } = players;

    const plugin = getContext<InitiativeTracker>("plugin");
    const table = getContext<ReturnType<typeof createTable>>("table");

    interface Props {
        creature: SRDMonster;
    }

    let { creature }: Props = $props();
    const { data } = tracker;
    let xp = $derived(($data.rpgSystem, table.xpFor(creature, $levels)));
    const add = (node: HTMLElement) => setIcon(node, "plus-circle");
    function stringify(
        property: Record<string, any> | string | any[] | number | boolean,
        depth: number = 0,
        joiner: string = " ",
        parens = true
    ): string {
        const ret = [];
        if (depth == 5) {
            return "";
        }
        if (property == null) return ``;
        if (typeof property == "string") return property;
        if (typeof property == "number") return `${property}`;
        if (Array.isArray(property)) {
            ret.push(
                `${parens ? "(" : ""}${property
                    .map((p) => stringify(p, depth++))
                    .join(joiner)}${parens ? ")" : ""}`
            );
        } else if (typeof property == "object") {
            for (const value of Object.values(property)) {
                ret.push(stringify(value, depth++));
            }
        }
        return ret.join(" ");
    }

    function getSource(source: string | string[]): string {
        if (!Array.isArray(source)) return source;
        let sliced = source.slice(0, 2);
        if (source.length > 2) {
            sliced.push(`and ${source.length - 2} more`);
        }

        return stringify(sliced, 0, ", ", false);
    }
    function getTooltip(source: string | string[]): string {
        if (!Array.isArray(source)) return "";
        return stringify(source, 0, ", ", false);
    }

    let insignificant = $derived($data.rpgSystem.startsWith("dnd5e") && $levels.length > 0 &&
        "cr" in creature &&
        creature.cr &&
        convertFraction(creature.cr) < $average - 3);
    let challenge = $derived($data.rpgSystem.startsWith("dnd5e") && $levels.length > 0 &&
        "cr" in creature &&
        creature.cr &&
        convertFraction(creature.cr) > $average + 3);

    const baby = (node: HTMLElement) => setIcon(node, "baby");
    const skull = (node: HTMLElement) => setIcon(node, "skull");
</script>

<tr class="creature">
    <td>
        <div class="creature-name-container">
            <button aria-label={`Add ${creature.name} to the encounter`} type="button" class="clickable-icon" {@attach fromAction(add)}
                {@attach fromAction(tooltip, () => ({text:`Add ${creature.name} to the encounter`,label:`Add ${creature.name} to the encounter`}))}
                onclick={() => encounter.add(creature)}></button>

            <button type="button" data-tracker-text
                {@attach fromAction(tooltip, () => ("Open creature details. Ctrl/Cmd-click opens a new pane."))}
                class="setting-item-name creature-name"
                onclick={(evt) =>
                    plugin.openCombatant(CreatureCreator.from(creature), evt.ctrlKey || evt.metaKey)}
            >
                {creature.name}
                {#if insignificant}
                    <div
                        class="contains-icon"
                        {@attach fromAction(baby)}
                        {@attach fromAction(tooltip, () => ("This creature is significantly under the average party level and might not contribute much to the fight."))}></div>
                {/if}
                {#if challenge}
                    <div
                        class="contains-icon"
                        {@attach fromAction(skull)}
                        {@attach fromAction(tooltip, () => ("This creature is significantly over the average party level and might prove a challenge."))}></div>
                {/if}
            </button>
            <div class="setting-item-description">
                {#if creature.source?.length}
                    <span {@attach fromAction(tooltip, () => (getTooltip(creature.source)))}>
                        {getSource(creature.source)}
                    </span>
                {/if}
            </div>
            <!-- <div class="creature-name">
            </div> -->

        </div>
    </td>
    {#each $table as header}
        {#if header.field === "xp"}
            <td class="creature-xp" {@attach fromAction(tooltip, () => ("XP per creature. Uses the selected RPG system's XP calculation; a dash means no XP value is available."))}>
                <Nullable str={xp === null ? DEFAULT_UNDEFINED : xp.toLocaleString()} />
            </td>
        {:else}
            {const value = $derived(bestiaryValue(creature, header.field))}
            <td>{Array.isArray(value) ? value.join(", ") || DEFAULT_UNDEFINED : value ?? DEFAULT_UNDEFINED}</td>
        {/if}
    {/each}
</tr>

<style scoped>
    .creature-xp { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
    .creature-name-container {
        /* display: flex;
        align-items: center;
        gap: 0.5rem; */
        display: grid;
        grid-template-areas:
            "add name"
            ". desc";
        justify-content: flex-start;
        align-items: center;
        grid-template-columns: auto 1fr;
    }
    .creature-name {
        cursor: pointer;
        display: flex;
        justify-content: space-between;
    }
    .setting-item-description {
        grid-area: desc;
    }
    /* .creature-name > div {
        display: flex;
        align-items: center;
    } */
</style>
