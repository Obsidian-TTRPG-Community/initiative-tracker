<script lang="ts">
    import { fromAction } from "svelte/attachments";
    import { tracker } from "src/tracker/stores/tracker";
    import { tooltip, accessibleName } from "src/ui/tooltip";
    import { setIcon } from "obsidian";
    import { convertFraction, FRIENDLY, getRpgSystem, HIDDEN } from "src/utils";
    import { encounter } from "../../stores/encounter";
    import { copyColours, type EncounterCreature } from "../../encounter-creatures";
    import MiniColourPicker from "src/ui/MiniColourPicker.svelte";
    import { getContext } from "svelte";
    import { Creature as CreatureCreator } from "src/utils/creature";

    const { players } = encounter;
    const { average, levels } = players;
    const plugin = getContext("plugin");
    const { data } = tracker;
    let rpgSystem = $derived(getRpgSystem(plugin, $data.rpgSystem));
    interface Props {
        source: EncounterCreature;
        count: number;
        creature: EncounterCreature;
    }

    let { source, count, creature }: Props = $props();
    let colours = $derived(copyColours(creature, count));
    let perCreature = $derived(rpgSystem.getCreatureDifficulty(creature, $levels));
    let groupDifficulty = $derived(rpgSystem.getGroupDifficulty(creature, count, $levels));
    let insignificant = $derived($data.rpgSystem.startsWith("dnd5e") && $levels.length > 0 && "cr" in creature && creature.cr != null && convertFraction(creature.cr) < $average - 3);
    let challenge = $derived($data.rpgSystem.startsWith("dnd5e") && $levels.length > 0 && "cr" in creature && creature.cr != null && convertFraction(creature.cr) > $average + 3);
    const icon = (node: HTMLElement, name: string) => { setIcon(node, name); return { update: (next: string) => setIcon(node, next) }; };
    const open = (event: MouseEvent) => plugin.openCombatant(CreatureCreator.from(creature), event.ctrlKey || event.metaKey);
    const toggle = (field: "friendly" | "hidden") => { source[field] = !source[field]; encounter.update(source); };
</script>

<div class="encounter-creature-card">
    <div class="creature-heading">
        <button type="button" class="creature-name" {@attach fromAction(tooltip, () => ("Open creature details. Ctrl/Cmd-click opens a new pane."))} onclick={open}>{creature.name}</button>
        <span class="quantity">×{count}</span>
        {#if insignificant}<span {@attach fromAction(icon, () => ("baby"))} {@attach fromAction(tooltip, () => ("This creature's challenge rating is well below the average enabled party level."))}></span>{/if}
        {#if challenge}<span {@attach fromAction(icon, () => ("skull"))} {@attach fromAction(tooltip, () => ("This creature's challenge rating is well above the average enabled party level."))}></span>{/if}
        <div class="row-actions">
            <button aria-label={creature.hidden ? `Reveal ${creature.name} in player view` : `Hide ${creature.name} from player view`} type="button" class={["clickable-icon", { "selected": creature.hidden }]}  aria-pressed={!!creature.hidden}
                {@attach fromAction(tooltip, () => ({ text: "Toggle visibility in the player view. Hidden enemies still count towards difficulty.", label: creature.hidden ? `Reveal ${creature.name} in player view` : `Hide ${creature.name} from player view` }))} {@attach fromAction(icon, () => (HIDDEN))} onclick={() => toggle("hidden")}></button>
            <button aria-label={creature.friendly ? `Make ${creature.name} an enemy` : `Make ${creature.name} an ally`} type="button" class={["clickable-icon", { "selected": creature.friendly }]}  aria-pressed={!!creature.friendly}
                {@attach fromAction(tooltip, () => ({ text: "Toggle ally status for this group. Allies are excluded from encounter difficulty.", label: creature.friendly ? `Make ${creature.name} an enemy` : `Make ${creature.name} an ally` }))} {@attach fromAction(icon, () => (FRIENDLY))} onclick={() => toggle("friendly")}></button>
            <button aria-label={`Remove all ${creature.name}`} type="button" class="clickable-icon"  {@attach fromAction(tooltip, () => ({ text: "Remove this entire creature group from the encounter.", label: `Remove all ${creature.name}` }))}
                {@attach fromAction(icon, () => ("trash-2"))} onclick={() => encounter.delete(source)}></button>
        </div>
    </div>
    <div class="creature-info">
        <div class="quantity-controls">
            <button aria-label={`Remove last ${creature.name}`} type="button" class="clickable-icon"  {@attach fromAction(tooltip, () => ({ text: "Remove the last copy, keeping the earlier copies and their colours.", label: `Remove last ${creature.name}` }))}
                {@attach fromAction(icon, () => ("minus-circle"))} onclick={() => encounter.remove(source)}></button>
            <input type="number" min="1" step="1" value={count}
                {@attach fromAction(tooltip, () => ({ text: "Number of copies. Reducing this removes copies from the end.", label: `Number of ${creature.name}` }))}
                onchange={(event) => { encounter.set(source, Number(event.currentTarget.value)); event.currentTarget.value = String(count); }} />
            <button aria-label={`Add another ${creature.name}`} type="button" class="clickable-icon"  {@attach fromAction(tooltip, () => ({ text: "Add another copy with its own Mini Colour Indicator.", label: `Add another ${creature.name}` }))}
                {@attach fromAction(icon, () => ("plus-circle"))} onclick={() => encounter.add(source)}></button>
        </div>
        <span class="stats" {@attach fromAction(tooltip, () => ("Difficulty value per creature, before any encounter adjustments."))}>
            {#each rpgSystem.getAdditionalCreatureDifficultyStats(creature, $levels) as stat}<span>{stat}</span>{/each}
            <span>{#if rpgSystem.usesGroupBudget(creature)}Minion group budget{:else}{rpgSystem.formatDifficultyValue(perCreature, true)} each{/if}</span>
            <span aria-hidden="true">·</span>
            <strong class="group-total" {@attach fromAction(tooltip, () => (creature.friendly
                ? "Total for this group before encounter adjustments. Allies are excluded from encounter difficulty."
                : "Group difficulty value, including system-specific group rules, before encounter-wide adjustments."))}>
                {rpgSystem.formatDifficultyValue(groupDifficulty, true)} total
            </strong>
        </span>
        {#if creature.hidden}<span class="flag">Hidden</span>{/if}
        {#if creature.friendly}<span class="flag">Ally</span>{/if}
    </div>
    <div class="creature-copies" role="group" {@attach fromAction(accessibleName, () => (`${creature.name} copies`))}>
        {#each colours as colour, index}
            <div class="creature-copy">
                <span>{creature.name} {index + 1}</span>
                <MiniColourPicker colour={colour ?? undefined} label={`Mini Colour Indicator: ${creature.name} ${index + 1}`}
                    onChange={(value) => encounter.setColour(source, index, value)} />
                <button aria-label={`Remove ${creature.name} ${index + 1}`} type="button" class="clickable-icon remove-copy"
                    {@attach fromAction(tooltip, () => ({ text: "Remove only this copy and its colour indicator.", label: `Remove ${creature.name} ${index + 1}` }))} {@attach fromAction(icon, () => ("x"))} onclick={() => encounter.remove(source, index)}></button>
            </div>
        {/each}
    </div>
</div>

<style>
    .encounter-creature-card { border: 1px solid var(--background-modifier-border); border-radius: var(--radius-m); padding: 0.65rem; min-width: 0; }
    .creature-heading { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem; }
    .creature-name { font-weight: 600; padding: 0; background: none; border: 0; box-shadow: none; text-align: left; white-space: normal; height: auto; }
    .quantity, .stats, .flag { color: var(--text-muted); font-size: var(--font-ui-smaller); }
    .row-actions { display: flex; margin-left: auto; gap: 0.25rem; }
    .creature-info { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; margin-top: 0.35rem; }
    .quantity-controls { display: flex; align-items: center; gap: 0.25rem; }
    input { text-align: center; width: 3rem; padding: 0.2rem; }
    .stats { display: flex; flex-wrap: wrap; gap: 0.35rem; }
    .group-total { color: var(--text-normal); font-weight: 500; }
    .flag { border: 1px solid var(--background-modifier-border); border-radius: 4px; padding: 0 0.3rem; }
    .creature-copies { margin: 0.55rem 0 0 0.5rem; padding-left: 0.65rem; border-left: 2px solid var(--background-modifier-border); }
    .creature-copy { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: 0.7rem; align-items: center; padding: 0.3rem 0.35rem; font-size: var(--font-ui-small); }
    .creature-copy > span { overflow-wrap: anywhere; }
    .creature-copy + .creature-copy { border-top: 1px solid var(--background-modifier-border); }
    .clickable-icon { margin: 0; padding: 0.25rem; background: transparent; box-shadow: none; border: 0; height: auto; }
    .selected { color: var(--text-on-accent); background: var(--interactive-accent); }
    .remove-copy { color: var(--text-muted); }
</style>
