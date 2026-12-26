<script lang="ts">
    import { fromAction } from "svelte/attachments";
    import { accessibleName } from "./tooltip";

    interface Props {
        value?: string;
        label?: string;
        decimal?: boolean;
        sign?: "none" | "minus" | "both";
        replace?: boolean;
    }

    let {
        value = $bindable(""),
        label = "Number keypad",
        decimal = false,
        sign = "none",
        replace = $bindable(false)
    }: Props = $props();

    const digits = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];
    function edit(key: string) {
        const current = replace ? "" : value;
        replace = false;
        if (key === "Clear") value = "";
        else if (key === "Backspace") value = value.slice(0, -1);
        else if (key === "+" || key === "-") value = current.startsWith(key) ? current.slice(1) : key + current.replace(/^[+-]/, "");
        else if (key !== "." || !current.includes(".")) {
            if (current.length < 24) value = (current + key).replace(/^([+-]?)0+(?=\d)/, "$1");
        }
    }

    export function keydown(event: KeyboardEvent) {
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        const key = event.key;
        if (!/^\d$/.test(key) && key !== "Backspace" && key !== "Delete" &&
            !(key === "." && decimal) && !(key === "-" && sign !== "none") && !(key === "+" && sign === "both")) return;
        edit(key === "Delete" ? "Clear" : key);
        event.preventDefault();
        event.stopPropagation();
    }
</script>

<div class="keypad" role="group" {@attach fromAction(accessibleName, () => (label))}>
    {#each digits as digit}<button type="button" onclick={() => edit(digit)}>{digit}</button>{/each}
    <button type="button" onclick={() => edit("Clear")} disabled={!value}>Clear</button>
    <button type="button" onclick={() => edit("0")}>0</button>
    <button type="button" aria-label="Delete last digit" onclick={() => edit("Backspace")} disabled={!value}>⌫</button>
    {#if decimal}<button type="button" aria-label="Decimal point" onclick={() => edit(".")}>.</button>{/if}
    {#if sign !== "none"}<button type="button" aria-label="Minus sign" onclick={() => edit("-")}>−</button>{/if}
    {#if sign === "both"}<button type="button" aria-label="Plus sign" onclick={() => edit("+")}>+</button>{/if}
</div>

<style>
    .keypad { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:0.3rem; }
    .keypad button { min-width:0; min-height:44px; font-size:1rem; padding-inline:0.25rem; }
</style>
