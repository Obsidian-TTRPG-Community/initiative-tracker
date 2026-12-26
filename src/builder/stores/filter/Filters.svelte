<script lang="ts">
    import { fromAction } from "svelte/attachments";
    import Filters from './Filters.svelte';
    import { flip } from "svelte/animate";
    import { dndzone, SHADOW_PLACEHOLDER_ITEM_ID } from "svelte-dnd-action";
    import type {
        Filter,
        FilterLayout,
        FilterLayoutItem,
        LayoutItem
    } from "./filter";
    import LayoutItemContainer from "./LayoutItemContainer.svelte";

    interface Props {
        onUpdate?: () => void;
        onDeleted?: (value: string) => void;
        layout: FilterLayout;
        block: LayoutItem;
        inline?: boolean;
    }

    let { onUpdate, onDeleted, layout = $bindable(), block = $bindable(), inline = false }: Props = $props();

    const flipDurationMs = 300;
    function handleDndConsider(
        e: CustomEvent<GenericDndEvent<FilterLayoutItem[]>>
    ) {
        if (block.type == "nested") {
            block.nested = e.detail.items;
        }
    }
    function handleDndFinalize(
        e: CustomEvent<GenericDndEvent<FilterLayoutItem[]>>
    ) {
        if (block.type == "nested") {
            block.nested = e.detail.items;
        }
        layout = [...layout];
        onUpdate?.();
    }

    const handleDeleted = (id: string) => {
        if (block.type == "filter") return;
        block.nested = block.nested.filter((f) => f.id != id);
        layout = [...layout];
        onUpdate?.();
    };
</script>

{#if block.type == "nested"}
    <section
        {@attach fromAction(dndzone, () => ({
            items: block.nested,
            flipDurationMs,
            centreDraggedOnCursor: true
        }))}
        onconsider={handleDndConsider}
        onfinalize={handleDndFinalize}
        class={{ "inline": inline }}
    >
        {#each block.nested.filter((item) => item.id !== SHADOW_PLACEHOLDER_ITEM_ID) as item (item.id)}
            <div animate:flip={{ duration: flipDurationMs }} class="item">
                <Filters
                    {layout}
                    block={item}
                    inline={true}
                    onDeleted={(e) => handleDeleted(e)}
                />
            </div>
        {/each}
    </section>
{:else}
    <LayoutItemContainer
        id={block.id}
        onDeleted={(e) => onDeleted?.(e)}
    />
{/if}

<style>
    section {
        padding: 0.4em;
        /* this will allow the dragged element to scroll the list */
        overflow-y: auto;
        height: auto;
        width: 100%;
    }
    section.inline {
        display: flex;
        justify-content: space-between;
        flex-flow: row;
        gap: 0.5rem;
    }
</style>
