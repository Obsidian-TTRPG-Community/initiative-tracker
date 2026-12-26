<script lang="ts" generics="T extends string | number">
    import { fromAction } from "svelte/attachments";
    import { Setting } from "obsidian";
    import { getId } from "src/utils/creature";

    import { dndzone } from "svelte-dnd-action";
    import { flip } from "svelte/animate";

    interface Props {
        onUpdate?: (value: T[]) => void;
        fields: T[];
    }

    let { onUpdate, fields }: Props = $props();

    type DraggableField = { id: string; field: T };
    // Preserve the drag identity of existing values when the editor updates
    // its draft after a drop. Imported filters may contain repeated values.
    const ids = new Map<T, string[]>();
    let items: DraggableField[] = $derived.by(() => {
        const seen = new Map<T, number>();
        return fields.map(field => {
            const occurrence = seen.get(field) ?? 0;
            seen.set(field, occurrence + 1);
            const keys = ids.get(field) ?? [];
            ids.set(field, keys);
            return { id: keys[occurrence] ??= getId(), field };
        });
    });
    const flipDurationMs = 300;
    function handleDndConsider(e: CustomEvent<GenericDndEvent<DraggableField[]>>) {
        items = e.detail.items;
    }
    function handleDndFinalize(e: CustomEvent<GenericDndEvent<DraggableField[]>>) {
        items = e.detail.items;
        onUpdate?.(items.map(i => i.field));
    }
    const fieldSetting = (node: HTMLElement, draggable: DraggableField) => {
        const { field, id } = draggable;
        new Setting(node).setName(String(field)).addExtraButton((b) =>
            b.setIcon("trash").onClick(() => {
                items = items.filter((i) => i.id != id);
                onUpdate?.(items.map(i => i.field));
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
    {#each items as item (item.id)}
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
