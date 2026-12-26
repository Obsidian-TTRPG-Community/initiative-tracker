<script lang="ts">
    import { untrack } from "svelte";
    import { fromAction } from "svelte/attachments";
    import { Setting } from "obsidian";
    import { getId } from "src/utils/creature";

    import { SHADOW_PLACEHOLDER_ITEM_ID, dndzone } from "svelte-dnd-action";
    import { flip } from "svelte/animate";

    interface Props {
        onUpdate?: (value: string[]) => void;
        fields: string[];
    }

    let { onUpdate, fields }: Props = $props();

    type DraggableField = { id: string; field: string };
    let items: DraggableField[] = $state(untrack(() => fields.map((field) => ({ id: getId(), field }))));
    const flipDurationMs = 300;
    function handleDndConsider(e: CustomEvent<{ items: DraggableField[] }>) {
        items = e.detail.items;
    }
    function handleDndFinalize(e: CustomEvent<{ items: DraggableField[] }>) {
        items = e.detail.items;
        onUpdate?.(items.map((i) => i.field)
        );
    }
    const fieldSetting = (node: HTMLElement, draggable: DraggableField) => {
        const { field, id } = draggable;
        new Setting(node).setName(field).addExtraButton((b) =>
            b.setIcon("trash").onClick(() => {
                items = items.filter((i) => i.id != id);
                onUpdate?.(items.map((i) => i.field)
                );
            })
        );
    };
    const type = getId();
</script>

<section
    {@attach fromAction(dndzone, () => ({ items, flipDurationMs, dropFromOthersDisabled: true, type }))}
    onconsider={handleDndConsider}
    onfinalize={handleDndFinalize}
    class="draggable-fields"
>
    {#each items.filter(({ id }) => id != SHADOW_PLACEHOLDER_ITEM_ID) as item (item.id)}
        <div animate:flip={{ duration: flipDurationMs }}>
            <div {@attach fromAction(fieldSetting, () => (item))} class="draggable-field"></div>
        </div>
    {/each}
</section>

<style scoped>
    .draggable-fields {
        margin: 0 1rem;
    }
</style>
