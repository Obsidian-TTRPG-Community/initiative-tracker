<script lang="ts">
    import type { OptionsFilterStore } from "src/builder/stores/filter/filter";

    let { filter }: { filter: OptionsFilterStore } = $props();
    const id = $props.id();
    let input: HTMLInputElement;
    let query = $state("");
    let open = $state(false);
    let index = $state(-1);

    // Match in order, keeping numbers as numbers when written to the store.
    function matches(option: number | string, search: string) {
        const text = String(option).toLocaleLowerCase();
        let start = 0;
        for (const character of search) {
            start = text.indexOf(character, start);
            if (start < 0) return false;
            start += character.length;
        }
        return true;
    }
    let choices = $derived.by(() => {
        const search = query.trim().toLocaleLowerCase();
        const selected = new Set($filter);
        return [...new Set(filter.options.flat())].filter(value =>
            !selected.has(value) && matches(value, search)
        );
    });
    function select(value: string | number) {
        if (value === undefined || $filter.includes(value)) return;
        $filter = [...$filter, value];
        query = "";
        index = -1;
        input.focus();
    }
    function remove(value?: string | number) {
        $filter = value === undefined ? [] : $filter.filter(v => v !== value);
        index = -1;
        input.focus();
    }
    function close() {
        open = false;
        index = -1;
    }
    function key(event: KeyboardEvent) {
        if (event.isComposing) return;
        const count = choices.length;
        if (event.key === "Escape" && open) {
            close();
        } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            open = true;
            if (count) {
                index = event.key === "ArrowDown" ? (index + 1) % count :
                    index < 1 ? count - 1 : index - 1;
                input.ownerDocument.getElementById(id + "-" + index)?.scrollIntoView({ block: "nearest" });
            }
        } else if (event.key === "Enter" && open && count) {
            select(choices[index] ?? choices[0]);
        } else if (event.key === "Backspace" && !query && $filter.length) {
            remove($filter[$filter.length - 1]);
        } else return;
        event.preventDefault();
        event.stopPropagation();
    }
</script>

<div class="multiselect-container" onfocusout={(event) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node)) close();
}}>
    {#each $filter as value}
        <button type="button" title={`Remove ${value}`} aria-label={`Remove ${value}`}
            onclick={() => remove(value)}>{value} ×</button>
    {/each}
    {#if $filter.length > 1}
        <button type="button" onclick={() => remove()}>Remove all</button>
    {/if}
    <input type="text" role="combobox" bind:this={input} bind:value={query}
        aria-label={filter.text} aria-expanded={open} aria-controls={id}
        aria-autocomplete="list" autocomplete="off"
        aria-activedescendant={open && index >= 0 && index < choices.length ? id + "-" + index : undefined}
        disabled={!filter.options.length && !$filter.length}
        placeholder={filter.options.length || $filter.length ? filter.text : filter.text + " · No choices"}
        onfocus={() => open = true} onclick={() => open = true}
        oninput={() => { open = true; index = -1; }} onkeydown={key} />
    <div role="listbox" {id} aria-label={filter.text} hidden={!open}>
        {#each choices as value, i}
            <button type="button" role="option" id={id + "-" + i} aria-selected={index === i}
                tabindex="-1" onmousedown={event => event.preventDefault()} onclick={() => select(value)}>{value}</button>
        {:else}
            <span>No matching options</span>
        {/each}
    </div>
</div>

<style>
    .multiselect-container { width:100%; min-width:0; }
    input { width:100%; min-width:0; }
    button { text-align:left; overflow-wrap:anywhere; height:auto; min-height:var(--input-height); }
    [role=listbox] { max-height:12rem; overflow:auto; background:var(--background-secondary); }
    [role=option] { width:100%; justify-content:flex-start; box-shadow:none; }
    [aria-selected=true] { background:var(--interactive-accent); color:var(--text-on-accent); }
    @media (pointer:coarse) { button { min-height:44px; } }
</style>
