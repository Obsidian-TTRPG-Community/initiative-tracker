<script lang="ts">
    import { untrack } from "svelte";
    import { fromAction } from "svelte/attachments";
    import { ButtonComponent, Notice, Platform, TFile } from "obsidian";
    import type InitiativeTracker from "src/main";
    import { tracker } from "src/tracker/stores/tracker";
    import { Creature, parseInitiativeModifier } from "src/utils/creature";

    import { writable } from "svelte/store";
    import Create from "./Create.svelte";
    import List from "./List.svelte";

    interface Props {
        onClose?: () => void;
        plugin: InitiativeTracker;
        isEditing?: boolean;
        creature?: Creature;
    }

    let { onClose, plugin: initialPlugin, isEditing = false, creature = $bindable(null) }: Props = $props();
    const plugin = untrack(() => initialPlugin);

    let rollHP = $state(plugin.data.rollHP);

    const adding = writable<Array<[Creature, number]>>([]);
    const draft = creature && Object.assign(new Creature({}), creature);
    const editing = writable<Creature>(draft);
    const originalHP = creature?.hp;
    const originalInitiative = creature?.initiative;
    let modifier = $state(JSON.stringify(creature?.modifier ?? 0));
    let displayName = $state(typeof creature?.display === "string" ? creature.display : "");

    function saveEdit(): boolean {
        if (!$tracker.includes(creature)) {
            new Notice("This combatant is no longer in the current encounter.");
            return false;
        }
        const parsedModifier = parseInitiativeModifier(modifier);
        if (parsedModifier === undefined) {
            new Notice("Enter a numeric initiative modifier or an array of numbers.");
            return false;
        }
        const selectedBestiaryEntry = $editing !== draft;
        const changedHP = selectedBestiaryEntry || $editing.hp !== originalHP;
        if (!$editing.name?.trim() || !Number.isFinite($editing.initiative) ||
            (changedHP && (!Number.isFinite($editing.hp) || $editing.hp < 0))) {
            new Notice("Enter a name, valid HP and initiative.");
            return false;
        }

        const previousName = creature.getBaseName();
        if (selectedBestiaryEntry) {
            creature.creature = $editing.creature;
            creature.note = $editing.note;
            creature.path = $editing.path;
            creature["statblock-link"] = $editing["statblock-link"];
            creature.source = $editing.source;
            creature.level = $editing.level;
            creature.cr = $editing.cr;
            creature.xp = $editing.xp;
        }
        if (changedHP) {
            creature.hp = creature.max = creature.current_max = $editing.hp;
        }
        if (selectedBestiaryEntry || $editing.dirty_ac) {
            creature.current_ac = creature.ac = $editing.ac;
            creature.dirty_ac = false;
        }
        if (selectedBestiaryEntry || $editing.initiative !== originalInitiative) {
            creature.initiative = $editing.initiative;
        }
        creature.name = $editing.name;
        creature.display = displayName.trim() ? displayName : undefined;
        creature.modifier = parsedModifier;
        creature.hit_dice = $editing.hit_dice;
        creature.static = $editing.static;
        creature.hidden = $editing.hidden;
        creature.friendly = $editing.friendly;
        tracker.replace(creature, creature, previousName);
        return true;
    }

    const cancel = (node: HTMLElement) => {
        new ButtonComponent(node)
            .setCta()
            .setButtonText("Cancel")
            .onClick(() => {
                onClose?.();
            });
    };

    const add = (node: HTMLElement) => {
        new ButtonComponent(node)
            .setButtonText(isEditing ? "Save" : "Add to Encounter")
            .onClick(async () => {
                if (!$adding.length && !isEditing && !Platform.isMobile) return;
                if (isEditing) {
                    if (!saveEdit()) return;
                } else {
                    const creatures = $adding.flatMap(([creature, amount]) => {
                        return [...Array(amount).keys()].map((k) =>
                            Creature.new(creature)
                        );
                    });

                    tracker.add(plugin, rollHP, ...creatures);
                }
                if (creature?.player && creature.path && $editing === draft) {
                    const file = plugin.app.vault.getAbstractFileByPath(creature.path);
                    if (file instanceof TFile) {
                        try {
                            await plugin.app.fileManager.processFrontMatter(file, (f) => {
                                f.ac = creature.ac;
                                f.hp = creature.max;
                                f.level = creature.level;
                                f.modifier = creature.modifier;
                            });
                        } catch (error) {
                            plugin.reportFailure("Could not update the linked player note. The tracker was updated.", error);
                        }
                    }
                }
                onClose?.();
            });
    };
</script>

<div
    class={["initiative-tracker-creator-container", { "mobile": Platform.isMobileApp }]}

>
    <div
        class={["initiative-tracker-creator", { "editing": isEditing || Platform.isMobile }]}

    >
        <Create {plugin} {editing} {adding} {isEditing} bind:displayName bind:modifier />
        {#if !isEditing && !Platform.isMobile}
            <div class="creator-list">
                <List {adding} {editing} {rollHP} />
                <div>
                    <input
                        type="checkbox"
                        name="roll-hp"
                        id="roll-hp"
                        bind:checked={rollHP}
                    />
                    <label for="roll-hp">Roll for HP</label>
                </div>
            </div>
        {/if}
    </div>
    <div class="buttons">
        <div {@attach fromAction(cancel)}></div>
        <div
            {@attach fromAction(add)}
            class={{ "disabled": !$adding.length && !isEditing && !Platform.isMobile }}></div>
    </div>
</div>

<style scoped>
    .initiative-tracker-creator {
        margin-top: 1rem;
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 0.5rem;
    }
    .initiative-tracker-creator.editing {
        grid-template-columns: 1fr;
    }
    .buttons {
        display: flex;
        margin-left: auto;
        justify-content: flex-end;
        gap: 0.5rem;
    }

    div.disabled > :global(button) {
        cursor: not-allowed;
    }
    .creator-list {
        display: flex;
        justify-content: space-between;
        flex-flow: column nowrap;
        gap: 0.5rem;
        margin-bottom: 0.5rem;
    }
</style>
