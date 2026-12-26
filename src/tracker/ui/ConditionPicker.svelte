<script lang="ts">
    import { fromAction } from "svelte/attachments";
    import { preventDefault } from 'svelte/legacy';

    import { Scope, setIcon } from "obsidian";
    import { getContext, onDestroy, tick } from "svelte";
    import type InitiativeTracker from "src/main";
    import { getId } from "src/utils/creature";

    interface Props {
        onAdd?: () => void;
        names: string[];
        value: string;
    }

    let { onAdd, names, value = $bindable() }: Props = $props();

    const { keymap, scope: appScope } = getContext<InitiativeTracker>("plugin").app;
    const scope = new Scope(appScope);
    scope.register([], "Escape", dismiss);
    const inputId = "initiative-condition-" + getId();
    const listId = inputId + "-options";
    const chevron = (node: HTMLElement) => { setIcon(node, "chevron-down"); };
    let input: HTMLInputElement = $state();
    let list: HTMLDivElement = $state();
    let open = $state(false);
    let active = $state(-1);
    let scoped = false;
    onDestroy(() => useScope(false));

    function useScope(use: boolean) {
        if (scoped === use) return;
        scoped = use;
        if (use) keymap.pushScope(scope);
        else keymap.popScope(scope);
    }

    function close() {
        open = false;
        active = -1;
    }

    function toggle() {
        const show = !open;
        input.focus();
        if (show) open = true;
        else close();
    }

    function select(name: string) {
        value = name;
        close();
    }

    function add() {
        close();
        onAdd?.();
    }

    // The host can move focus during capture, before the field handles Escape.
    function dismiss(event: KeyboardEvent) {
        if (!expanded || event.isComposing || event.target !== input) return;
        event.preventDefault();
        event.stopPropagation();
        close();
        return false;
    }

    async function keydown(event: KeyboardEvent) {
        if (event.isComposing) return;
        if (event.key === "Escape") dismiss(event);
        else if ((event.key === "ArrowDown" || event.key === "ArrowUp") && matches.length) {
            event.preventDefault();
            open = true;
            const step = event.key === "ArrowDown" ? 1 : -1;
            active = active < 0 ? (step > 0 ? 0 : matches.length - 1) :
                (active + step + matches.length) % matches.length;
            await tick();
            list?.children[active]?.scrollIntoView({ block: "nearest" });
        } else if (event.key === "Enter") {
            event.preventDefault();
            const selected = expanded ? matches[active] : undefined;
            if (selected) select(selected);
            else add();
        }
    }
    let query = $derived(value.trim().toLowerCase());
    let matches = $derived(names.filter(name => name.toLowerCase().includes(query)));
    let expanded = $derived(open && matches.length > 0);
    $effect.pre(() => {
        useScope(expanded);
    });
</script>

<div class="input-status">
    <label for={inputId}>Condition</label>
    <div class="condition-entry">
        <div class="condition-control">
            <input id={inputId} type="text" role="combobox" autocomplete="off"
                aria-autocomplete="list" aria-controls={listId} aria-expanded={expanded}
                aria-activedescendant={expanded && active >= 0 ? `${listId}-${active}` : undefined}
                bind:this={input} bind:value
                onfocus={() => open = true} onclick={() => open = true}
                oninput={() => { active = -1; open = true; }} onblur={close} onkeydown={keydown} />
            <button type="button" class="condition-toggle" aria-label="Show available conditions" tabindex="-1"
                aria-controls={listId} aria-expanded={expanded} {@attach fromAction(chevron)}
                onmousedown={(event) => event.preventDefault()} onclick={toggle}></button>
        </div>
        <button type="button" disabled={!value.trim()} onclick={add}>Add to effect</button>
    </div>
    {#if expanded}
        <div class="condition-options" role="listbox" aria-label="Available conditions" id={listId} bind:this={list}>
            {#each matches as name, index}
                <button type="button" role="option" tabindex="-1" id={`${listId}-${index}`}
                    aria-selected={active === index} onmousedown={(event) => event.preventDefault()} onclick={() => select(name)}>{name}</button>
            {/each}
        </div>
    {/if}
</div>

<style>
    .input-status { display: grid; gap: 4px; min-width: 0; }
    .condition-entry { display: flex; gap: 8px; align-items: center; }
    .condition-control { display: flex; flex: 1; min-width: 0; gap: 4px; }
    .condition-control input { flex: 1; width: 0; min-width: 0; }
    .condition-toggle { padding-inline: 6px; }
    .condition-options {
        display: grid;
        max-height: min(11rem, 28vh);
        overflow: auto;
        padding: 3px;
        border: 1px solid var(--background-modifier-border);
        border-radius: var(--radius-s);
        background: var(--background-primary);
    }
    .condition-options button {
        justify-content: flex-start;
        background: transparent;
        box-shadow: none;
    }
    .condition-options button:hover,
    .condition-options button[aria-selected="true"] { background: var(--background-modifier-hover); }
</style>
