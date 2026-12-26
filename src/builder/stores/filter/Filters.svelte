<script lang="ts">
    import { fromAction } from "svelte/attachments";
    import Filters from './Filters.svelte';
    import { flip } from "svelte/animate";
    import { dndzone } from "svelte-dnd-action";
    import type {
        FilterLayoutItem,
        LayoutItem
    } from "./filter";
    import LayoutItemContainer from "./LayoutItemContainer.svelte";

    interface Props {
        onUpdate?: (items: FilterLayoutItem[]) => void;
        onDeleted?: (value: string) => void;
        block: LayoutItem;
        inline?: boolean;
    }

    let { onUpdate, onDeleted, block, inline = false }: Props = $props();

    const flipDurationMs = 300;
    function reorder(e: CustomEvent<GenericDndEvent<FilterLayoutItem[]>>) {
        onUpdate?.(e.detail.items);
    }
    const handleDeleted = (id: string) => {
        if (block.type === "nested") onUpdate?.(block.nested.filter(f => f.id !== id));
    };
</script>

{#if block.type == "nested"}
    <section
        {@attach fromAction(dndzone, () => ({
            items: block.nested,
            flipDurationMs,
            centreDraggedOnCursor: true
        }))}
        onconsider={reorder}
        onfinalize={reorder}
        class={{ "inline": inline }}
    >
        {#each block.nested as item (item.id)}
            <div animate:flip={{ duration: flipDurationMs }} class="item">
                <Filters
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
