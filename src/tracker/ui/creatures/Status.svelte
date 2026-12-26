<script lang="ts">
    import { fromAction } from "svelte/attachments";
    import { setIcon } from "obsidian";
    import type { Condition } from "src/types/creatures";

    import { conditionAmount } from "src/utils/conditions";

    interface Props {
        onChangeAmount?: (value: number) => void;
        onRemove?: () => void;
        status: Condition;
    }

    let { onChangeAmount, onRemove, status }: Props = $props();
    let amount = $derived(conditionAmount(status));
    const deleteIcon = (node: HTMLElement) => {
        setIcon(node, "cross-in-box");
    };
    const minus = (node: HTMLElement) => {
        setIcon(node, "minus");
    };
    const plus = (node: HTMLElement) => {
        setIcon(node, "plus");
    };
</script>

<div class="tag">
    <span
        data-tooltip-classes="initiative-tracker-condition-tooltip"
        aria-label={status.description?.length ? status.description : null}
        >{status.name}</span
    >
    {#if status.hasAmount}
        <div class="amount">
            <button type="button" aria-label={`Decrease ${status.name}`}
                class="icon"
                {@attach fromAction(minus)}
                onclick={(event) => { event.stopPropagation(); onChangeAmount?.(amount - 1); }}></button>
            <span>{amount}</span>
            <button type="button" aria-label={`Increase ${status.name}`} class="icon" {@attach fromAction(plus)} onclick={(event) => { event.stopPropagation(); onChangeAmount?.(amount + 1); }}></button>
        </div>
    {/if}
    <button type="button" aria-label={`Remove ${status.name}`} class="clickable-icon" {@attach fromAction(deleteIcon)} onclick={(event) => { event.stopPropagation(); onRemove?.(); }}></button>
</div>

<style>
    .amount,
    .tag {
        display: flex;
        align-items: center;
        gap: 0.125rem;
    }
    .tag {
        color: var(--text-muted);
        font-size: small;
        width: fit-content;
        border-color: var(--border-color);
        border-radius: 0.25rem;
    }
    .tag :global(.clickable-icon) {
        margin: 0;
    }
    .icon {
        display: flex;
        align-items: center;
    }
</style>
