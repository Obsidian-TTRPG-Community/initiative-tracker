<script lang="ts">
    import { fromAction } from "svelte/attachments";
    import {
        ExtraButtonComponent,
        ButtonComponent,
        Notice,
        setIcon,
        ToggleComponent
    } from "obsidian";

    import { onDestroy, onMount } from "svelte";

    import { DICE } from "src/utils";
    import { SRDMonsterSuggestionModal } from "src/utils/suggester";
    import { Creature } from "src/utils/creature";
    import type InitiativeTracker from "src/main";

    import { tracker } from "src/tracker/stores/tracker";

    interface Props {
        onClose?: () => void;
        creature?: Creature;
        amount?: number;
        plugin: InitiativeTracker;
    }

    let { onClose, creature = $bindable(new Creature({})), amount = $bindable(1), plugin }: Props = $props();

    const add = async (close = true) => {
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
        tracker.add(
            plugin,
            plugin.data.rollHP,
            ...[...Array(amount).keys()].map((k) => Creature.new(creature))
        );
        creature = new Creature({});
        if (close) onClose?.();
    };

    const diceButton = (node: HTMLElement) => {
        new ExtraButtonComponent(node)
            .setIcon(DICE)
            .setTooltip("Roll Initiative")
            .onClick(async () => {
                creature.initiative = await plugin.getInitiativeValue(
                    creature.modifier
                );
            });
    };
    let nameInput: HTMLInputElement = $state();
    let modal: SRDMonsterSuggestionModal = $state();
    onMount(() => {
        modal = new SRDMonsterSuggestionModal(plugin, nameInput);
        modal.onClose = async () => {
            if (modal.creature) {
                creature = Creature.from(modal.creature);

                creature.initiative = await plugin.getInitiativeValue(
                    creature.modifier
                );
            }
        };
    });
    const hideToggle = (div: HTMLDivElement) => {
        new ToggleComponent(div)
            .setValue(creature.hidden)
            .onChange((v) => (creature.hidden = v));
    };
    onDestroy(() => modal.close());
</script>

<div class="initiative-tracker-editor">
    <div class="create-new">
        <div>
            <label for="add-name">Creature</label>
            <input
                bind:this={nameInput}
                bind:value={creature.name}
                onfocus={function () {
                    modal.open();
                }}
                id="add-name"
                type="text"
                name="name"
                tabindex="0"
            />
        </div>
        <div>
            <label for="add-display">Display Name</label>
            <input
                bind:value={creature.display}
                id="add-display"
                type="text"
                name="display"
                tabindex="0"
            />
        </div>
        <div>
            <label for="add-hp">HP</label>
            <input
                bind:value={creature.hp}
                id="add-hp"
                type="number"
                name="hp"
                tabindex="0"
            />
        </div>
        <div>
            <label for="add-ac">AC</label>
            <input
                bind:value={creature.ac}
                id="add-ac"
                name="ac"
                tabindex="0"
            />
        </div>
        <div>
            <label for="add-mod">Modifier</label>
            <input
                bind:value={creature.modifier}
                id="add-mod"
                type="number"
                name="ac"
                tabindex="0"
            />
        </div>

        <div class="initiative">
            <label for="add-init">Initiative</label>
            <input
                bind:value={creature.initiative}
                id="add-init"
                type="number"
                name="initiative"
                tabindex="0"
            />
            <div class="dice" {@attach fromAction(diceButton)}></div>
        </div>

        <div>
            <label for="add-mod">Hidden</label>
            <div {@attach fromAction(hideToggle)}></div>
        </div>

        <div class="amount">
            <label for="add-init">Amount</label>
            <input
                bind:value={amount}
                id="add-init"
                type="number"
                name="initiative"
                tabindex="0"
            />
        </div>
    </div>
    <div class="context-buttons">
        <button type="button" aria-label="Cancel" {@attach node => { setIcon(node, "cross"); }}
            class="add-button cancel-button"
            onclick={() => onClose?.()}></button>
        <button type="button" aria-label="Add and close" class="add-button" {@attach node => { setIcon(node, "check-circle"); }} onclick={() => add()}></button>
        <button type="button" aria-label="Add creature" class="add-button" {@attach node => { setIcon(node, "check"); }} onclick={() => add(false)}></button>
    </div>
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
