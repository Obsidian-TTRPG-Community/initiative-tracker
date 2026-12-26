<script lang="ts">
    import { fromAction } from "svelte/attachments";


    import {
        ExtraButtonComponent,
        Notice,
        ToggleComponent,
        TextComponent,
        Platform
    } from "obsidian";

    import { onMount } from "svelte";

    import { DICE } from "src/utils";
    import { SRDMonsterSuggestionModal } from "src/utils/suggester";
    import { Creature, parseInitiativeModifier } from "src/utils/creature";
    import type InitiativeTracker from "src/main";
    import type { Writable } from "svelte/store";
    import { equivalent } from "src/encounter";
    import { confirmWithModal } from "./modal";
    import NumberEntry from "src/ui/NumberEntry.svelte";
    import { prefersTouchInput } from "../viewport";

    let creature: Creature = $state(new Creature({}));

    interface Props {
        amount?: number;
        plugin: InitiativeTracker;
        adding: Writable<Array<[Creature, number]>>;
        editing: Writable<Creature>;
        isEditing: boolean;
        displayName?: string;
        modifier?: string;
    }

    let {
        amount = $bindable(1),
        plugin,
        adding,
        editing,
        isEditing,
        displayName = $bindable(""),
        modifier = $bindable("0")
    }: Props = $props();

    $effect.pre(() => {
        if ($editing) creature = $editing;
    });

    $effect.pre(() => {
        if (Platform.isMobile) {
            const row = $adding[0];
            if (row?.[0] !== creature || row?.[1] !== amount) {
                $adding = [[creature, amount], ...$adding.slice(1)];
            }
        }
    });

    const prior = modifier;
    const saveButton = (node: HTMLElement) => {
        new ExtraButtonComponent(node)
            .setTooltip("Add Creature")
            .setIcon("plus")
            .onClick(async () => {
                if (!creature || !creature.name || !creature.name?.length) {
                    new Notice("Enter a name!");
                    return;
                }
                try {
                    creature.modifier = JSON.parse(`${modifier}`);
                } catch (e) {
                    console.warn(
                        "Initiative Tracker: Non-parseable modifier provided to creature."
                    );
                    creature.modifier = JSON.parse(prior);
                }
                if (!creature.modifier) {
                    creature.modifier = JSON.parse(prior);
                }
                if (
                    (Array.isArray(creature.modifier) &&
                        !creature.modifier.every((m) => !isNaN(Number(m)))) ||
                    isNaN(Number(creature.modifier))
                ) {
                    console.warn(
                        "Initiative Tracker: Non-numeric modifier provided to creature."
                    );
                    creature.modifier = 0;
                }
                if (
                    creature.initiative <= 0 ||
                    creature.initiative == null ||
                    isNaN(creature.initiative)
                ) {
                    creature.initiative = await plugin.getInitiativeValue(
                        creature.modifier
                    );
                }

                let existing = $adding.findIndex(([k]) =>
                    equivalent(k, creature)
                );
                if (existing > -1) {
                    $adding[existing][1] += amount;
                } else {
                    $adding.push([creature, amount]);
                }
                $adding = $adding;
                $editing = null;
                creature = new Creature({});
            });
    };
    const editButton = (node: HTMLElement) => {
        new ExtraButtonComponent(node)
            .setTooltip("Add Creature")
            .setIcon("save")
            .onClick(async () => {
                if (!creature || !creature.name || !creature.name?.length) {
                    new Notice("Enter a name!");
                    return;
                }
                if (!creature.modifier) {
                    creature.modifier = 0;
                }
                if (
                    creature.initiative <= 0 ||
                    creature.initiative == null ||
                    isNaN(creature.initiative)
                ) {
                    creature.initiative = await plugin.getInitiativeValue(
                        creature.modifier
                    );
                }
                let existing = $adding.findIndex(
                    ([k]) => k != creature && equivalent(k, creature)
                );
                if (
                    existing > -1 &&
                    (await confirmWithModal(
                        app,
                        `This will merge ${creature.name} with ${$adding[existing][0].name}.`
                    ))
                ) {
                    const index = $adding.findIndex(([k]) => k == creature);
                    $adding[existing][1] += $adding[index][1];
                    $adding.splice(index, 1);
                }
                $adding = $adding;
                $editing = null;
                creature = new Creature({});
            });
    };
    const cancelButton = (node: HTMLElement) => {
        new ExtraButtonComponent(node)
            .setTooltip("Cancel")
            .setIcon("reset")
            .onClick(() => {
                creature = new Creature({});
            });
    };
    // The draft is a class instance. Keep the rendered values reactive while
    // writing each edit through to that exact draft for Save and Cancel.
    let hp = $derived(creature.hp);
    let ac = $derived(creature.ac);
    let initiative = $derived(creature.initiative);
    function setHp(value: number) {
        hp = creature.hp = value;
    }
    function setAc(value: string | number) {
        ac = creature.ac = value;
        creature.dirty_ac = true;
    }
    function setInitiative(value: number) {
        initiative = creature.initiative = value;
    }
    const diceButton = (node: HTMLElement) => {
        new ExtraButtonComponent(node)
            .setIcon(DICE)
            .setTooltip("Roll Initiative")
            .onClick(() => {
                const parsedModifier = parseInitiativeModifier(modifier);
                if (parsedModifier === undefined) {
                    new Notice("Enter a numeric initiative modifier or an array of numbers.");
                    return;
                }
                setInitiative(plugin.getInitiativeValue(parsedModifier));
            });
    };
    let nameInput: TextComponent, displayNameInput: HTMLInputElement = $state();
    const name = (node: HTMLElement) => {
        nameInput = new TextComponent(node)
            .setValue(creature.name)
            .onChange((v) => (creature.name = v));
    };
    let modal: SRDMonsterSuggestionModal;
    const createModal = () => {
        if (isEditing && creature.player) return;
        modal = new SRDMonsterSuggestionModal(
            plugin.app,
            nameInput,
            plugin.bestiary
        );
        modal.onSelect((selected) => {
            if (selected.item) {
                const entry = Creature.from(selected.item);
                if (isEditing) {
                    entry.id = creature.id;
                    entry.static = creature.static;
                    entry.hidden = creature.hidden;
                    entry.friendly = creature.friendly;
                    $editing = entry;
                }
                entry.initiative = plugin.getInitiativeValue(entry.modifier);
                creature = entry;
                modifier = JSON.stringify(entry.modifier);
                nameInput.setValue(entry.name);
            }
            modal.close();
        });
    };

    onMount(() => {
        if (isEditing) {
            queueMicrotask(() => {
                if (!displayNameInput?.isConnected) return;
                if (!prefersTouchInput(displayNameInput.ownerDocument.defaultView)) displayNameInput.focus();
                createModal();
            });
        } else {
            createModal();
        }
        return () => modal?.close();
    });
    const hideToggle = (div: HTMLDivElement) => {
        new ToggleComponent(div)
            .setValue(creature.hidden)
            .onChange((v) => (creature.hidden = v));
    };
    const staticToggle = (div: HTMLDivElement) => {
        new ToggleComponent(div)
            .setValue(creature.static)
            .onChange((v) => (creature.static = v));
    };
    const friendToggle = (div: HTMLDivElement) => {
        new ToggleComponent(div)
            .setValue(creature.friendly)
            .onChange((v) => (creature.friendly = v));
    };
</script>

<div class="initiative-tracker-editor">
    <div class="create-new">
        <div>
            <label for="add-name">Creature</label>
            <div {@attach fromAction(name)} id="add-name"></div>
        </div>
        <div>
            <label for="add-display">Display Name</label>
            <input
                value={isEditing ? displayName : creature.display ?? ""}
                oninput={(event) => {
                    if (isEditing) displayName = event.currentTarget.value;
                    else creature.display = event.currentTarget.value;
                }}
                bind:this={displayNameInput}
                id="add-display"
                type="text"
                name="display"
                tabindex="0"
            />
        </div>
        <div>
            <label for="add-hp">HP</label><NumberEntry label="HP" value={hp} showLabel={false} decimal min={0}
                onSet={(value) => setHp(Number(value))}>
            <input
                bind:value={() => hp, setHp}
                id="add-hp"
                type="number"
                name="hp"
                tabindex="0"
            /></NumberEntry>
        </div>
        <div>
            <label for="hit-dice">Hit Dice</label>
            <input
                bind:value={creature.hit_dice}
                id="hit-dice"
                type="text"
                name="hitdice"
                tabindex="0"
            />
        </div>
        <div>
            <label for="add-ac">AC</label><NumberEntry label="AC" value={ac} showLabel={false} decimal sign="minus" allowText
                onSet={setAc}>
            <input
                bind:value={() => ac, setAc}
                id="add-ac"
                name="ac"
                type="text"
                tabindex="0"
            /></NumberEntry>
        </div>
        <div>
            <label for="add-mod">Modifier</label><NumberEntry label="Modifier" value={modifier} showLabel={false} decimal sign="minus" allowText
                onSet={(event) => modifier = event}>
            <input
                bind:value={modifier}
                id="add-mod"
                type="text"
                name="add-mod"
                tabindex="0"
            /></NumberEntry>
        </div>

        <div class="initiative">
            <label for="add-init">Initiative</label><NumberEntry label="Initiative" value={initiative} showLabel={false} decimal sign="minus"
                onSet={(value) => setInitiative(Number(value))}>
            <input
                bind:value={() => initiative, setInitiative}
                id="add-init"
                type="number"
                name="initiative"
                tabindex="0"
            /></NumberEntry>
            <div class="dice" {@attach fromAction(diceButton)}></div>
        </div>

        {#key creature}
            <div>
                <label for="add-mod">Static Initiative</label>
                <div {@attach fromAction(staticToggle)}></div>
            </div>
            <div>
                <label for="add-mod">Hidden</label>
                <div {@attach fromAction(hideToggle)}></div>
            </div>
            <div>
                <label for="add-mod">Friendly</label>
                <div {@attach fromAction(friendToggle)}></div>
            </div>
        {/key}

        <div class="amount">
            <label for="add-amount">Amount</label><NumberEntry label="Amount" value={amount} showLabel={false} min={1}
                onSet={(event) => amount = Number(event)}>
            <input
                bind:value={amount}
                id="add-amount"
                type="number"
                name="initiative"
                tabindex="0"
            /></NumberEntry>
        </div>
    </div>
    {#if !isEditing && !Platform.isMobile}
        <div class="context-buttons">
            <div {@attach fromAction(cancelButton)} class="add-button cancel-button"></div>
            {#if $editing}
                <div class="add-button" {@attach fromAction(editButton)}></div>
            {:else}
                <div class="add-button" {@attach fromAction(saveButton)}></div>
            {/if}
        </div>
    {/if}
</div>

<style>
    .create-new > * {
        display: grid;
        grid-template-columns: 33% 66%;
        margin-bottom: 0.5rem;
    }
    .context-buttons {
        display: flex;
        justify-content: flex-end;
        align-items: center;
        grid-gap: 0.125rem;
    }
    .cancel-button {
        color: var(--text-faint);
    }

    .initiative {
        position: relative;
    }
    .initiative > .dice {
        position: absolute;
        right: 0.25rem;
        top: 50%;
        transform: translateY(-50%);
    }
</style>
