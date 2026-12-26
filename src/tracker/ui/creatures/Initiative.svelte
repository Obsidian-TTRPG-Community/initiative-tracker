<script lang="ts">
    import { Notice } from "obsidian";

    import NumberEntry from "src/ui/NumberEntry.svelte";

    interface Props {
        onInitiative?: (value: number) => void;
        initiative: number;
        modifier: number;
        creatureName: string;
    }

    let { onInitiative, initiative, modifier, creatureName }: Props = $props();
</script>

<div class="tree-item-flair-outer">
    <NumberEntry label={`Initiative: ${creatureName}`} value={initiative} showLabel={false} compact decimal sign="minus"
        onSet={(event) => onInitiative?.(Number(event))}>
    {#key initiative}
        <input
            class="editable initiative tree-item-flair"
            aria-label={`${initiative - modifier} + ${modifier}`}
            onclick={(evt) => {
                evt.currentTarget.select();
            }}
            onblur={(evt) => {
                const value = evt.currentTarget.value;
                if (isNaN(Number(value))) {
                    new Notice("Enter a valid initiative.");
                    evt.currentTarget.value = `${initiative}`;
                    return;
                }
                if (initiative == Number(value)) {
                    return;
                }
                onInitiative?.(Number(value));
            }}
            onkeydown={(evt) => {
                if (evt.key === "Enter" || evt.key === "Tab") {
                    evt.preventDefault();
                    evt.currentTarget.blur();
                    return;
                }
                if (
                    !/^(-?\d*\.?\d*|Backspace|Delete|Arrow\w+)$/.test(evt.key)
                ) {
                    evt.preventDefault();
                    return false;
                }
            }}
            value={initiative}
        />
    {/key}
    </NumberEntry>
</div>

<style>
    .tree-item-flair-outer {
        display: flex;
        justify-content: center;
        width: 100%;
    }
    .tree-item-flair-outer::after {
        content: "";
    }
    .initiative {
        display: block;
        padding: 0;
        width: 20px;
        text-align: center;
        white-space: nowrap;
        user-select: all;
        border: 0;
        color: inherit;
    }
</style>
