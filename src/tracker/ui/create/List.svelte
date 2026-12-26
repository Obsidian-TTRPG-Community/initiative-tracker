<script lang="ts">
    import { fromAction } from "svelte/attachments";
    import { stopPropagation } from 'svelte/legacy';

    import { setIcon } from "obsidian";
    import {
        AC,
        DEFAULT_UNDEFINED,
        FRIENDLY,
        HIDDEN,
        HP,
        INITIATIVE,
        RANDOM_HP
    } from "src/utils";
    import type { Creature } from "src/utils/creature";
    import type { Writable } from "svelte/store";

    interface Props {
        adding: Writable<Array<[Creature, number]>>;
        editing: Writable<Creature>;
        rollHP: boolean;
    }

    let { adding, editing, rollHP }: Props = $props();

    const minusIcon = (node: HTMLElement, creature: Creature) => {
        setIcon(node, "minus");
    };
    const minus = (evt: MouseEvent, index: number) => {
        if ($adding[index][1] - 1 < 1) {
            del(evt, index);
            return;
        }
        $adding[index][1] -= 1;
        $adding = $adding;
    };
    const plusIcon = (node: HTMLElement, creature: Creature) => {
        setIcon(node, "plus");
    };
    const add = (evt: MouseEvent, index: number) => {
        $adding[index][1] += 1;
        $adding = $adding;
    };
    const delIcon = (node: HTMLElement, creature: Creature) => {
        setIcon(node, "trash");
    };
    const del = (evt: MouseEvent, index: number) => {
        $adding.splice(index, 1);
        $adding = $adding;
    };
    const heart = (node: HTMLElement) => {
        setIcon(node, HP);
    };
    const random = (node: HTMLElement) => {
        setIcon(node, RANDOM_HP);
    };
    const ac = (node: HTMLElement) => {
        setIcon(node, AC);
    };
    const init = (node: HTMLElement) => {
        setIcon(node, INITIATIVE);
    };
    const hidden = (node: HTMLElement) => {
        setIcon(node, HIDDEN);
    };
    const friendly = (node: HTMLElement) => {
        setIcon(node, FRIENDLY);
    };
</script>

<h5 class="list-header">Creatures</h5>
<div class="initiative-tracker-list">
    {#if $adding.length}
        {#each $adding as [creature, number], index}
            <div class="creature">
                <div class="creature-metadata">
                    <button type="button" data-tracker-text class="creature-name" onclick={() => ($editing = creature)}>{creature.getName()}</button>
                    <div class="creature-amount">
                        <button type="button" aria-label={`Decrease ${creature.getName()} count`}
                            class="creature-minus"
                            {@attach fromAction(minusIcon, () => (creature))}
                            onclick={stopPropagation((evt) =>
                                minus(evt, index))}></button>
                        <div class="creature-number">{number}</div>
                        <button type="button" aria-label={`Increase ${creature.getName()} count`}
                            class="creature-minus"
                            {@attach fromAction(plusIcon, () => (creature))}
                            onclick={stopPropagation((evt) => add(evt, index))}></button>
                        <button type="button" aria-label={`Remove ${creature.getName()}`}
                            class="creature-delete"
                            {@attach fromAction(delIcon, () => (creature))}
                            onclick={stopPropagation((evt) => del(evt, index))}></button>
                    </div>
                </div>
                <small class="creature-data">
                    <span>
                        {creature.hp ?? DEFAULT_UNDEFINED}
                        {#if rollHP}
                            <span {@attach fromAction(random)}></span>
                        {:else}
                            <span {@attach fromAction(heart)}></span>
                        {/if}
                        <span>
                            {creature.ac ?? DEFAULT_UNDEFINED}
                            <span {@attach fromAction(ac)}></span>
                        </span>
                        <span>
                            {creature.initiative ?? DEFAULT_UNDEFINED}
                            <span {@attach fromAction(init)}></span>
                        </span>
                        {#if creature.hidden}
                            <span {@attach fromAction(hidden)}></span>
                        {/if}
                        {#if creature.friendly}
                            <span {@attach fromAction(friendly)}></span>
                        {/if}
                    </span>
                </small>
            </div>
        {/each}
    {:else}
        <span>Add a creature.</span>
    {/if}
</div>

<style scoped>
    .initiative-tracker-list {
        display: flex;
        flex: 1 1 auto;
        flex-flow: column nowrap;
        /* gap: 0.5rem; */
        height: 0px;
        overflow: scroll;
    }

    .creature {
        border-radius: 0.5rem;
        padding: 0.5rem;
    }
    .creature:hover {
        background-color: var(--background-secondary);
    }

    .creature-metadata {
        display: flex;
        align-items: center;
        gap: 0.5rem;
    }
    .creature-amount {
        margin-left: auto;
        display: grid;
        grid-template-columns: 1fr 1fr 1fr 1fr;
        align-items: center;
        text-align: center;
    }
    .creature-data {
        --icon-size: 10px;
        display: flex;
        align-items: center;
        gap: 0.375rem;
    }
    .list-header {
        margin-top: 0;
        margin-bottom: 0.5rem;
    }
</style>
