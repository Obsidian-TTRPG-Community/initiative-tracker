<script lang="ts">
    import { untrack } from "svelte";
    import { fromAction } from "svelte/attachments";
    import { flip } from "svelte/animate";
    import { dndzone } from "svelte-dnd-action";
    import { DEFAULT_HEADERS, NAME_HEADER, TableHeader } from "./table";
    import { type App, Setting, setIcon } from "obsidian";

    import { SORT_NUMBER, SORT_STRING } from "src/utils";
    import { EditModal } from "./edit-modal";
    import { getId } from "src/utils/creature";
    import {
        SortFunctions,
        type TableHeaderState
    } from "src/builder/builder.types";

    interface Props {
        onCancel?: () => void;
        onSave?: (value: TableHeaderState[]) => void;
        headers: TableHeaderState[];
        ownerApp: App;
    }

    let { onCancel, onSave, headers, ownerApp }: Props = $props();
    type DraggableHeader = { id: string; header: TableHeaderState };
    let items: DraggableHeader[] = $state(untrack(() => headers.map((header) => ({ id: getId(), header }))));
    const flipDurationMs = 300;
    function handleDndConsider(e: CustomEvent<GenericDndEvent<DraggableHeader[]>>) {
        items = e.detail.items;
    }
    function handleDndFinalize(e: CustomEvent<GenericDndEvent<DraggableHeader[]>>) {
        items = e.detail.items;
    }

    const openModal = async (header?: TableHeaderState) => {
        const modal = new EditModal(ownerApp);
        modal.header = header ? { ...header } : TableHeader.defaultState;
        if (header) modal.editing = true;
        modal.open();
        return new Promise<TableHeaderState | void>((resolve) => {
            modal.onClose = () => {
                if (modal.canceled) {
                    resolve();
                } else {
                    resolve(modal.header);
                }
            };
        });
    };

    const icon = (type: SortFunctions) =>
        type === SortFunctions.CONVERT_FRACTION ? SORT_NUMBER : SORT_STRING;

    const headerSettingName = (node: HTMLElement) => {
        new Setting(node)
            .setName(
                createFragment((e) => {
                    const desc = e.createDiv("header-desc");
                    setIcon(desc.createDiv(), icon(NAME_HEADER.type));
                    desc.createSpan({ text: NAME_HEADER.text });
                })
            )
            .setDesc(
                createFragment((e) => {
                    e.createEl("em", { text: NAME_HEADER.field });
                })
            );
    };
    const headerSetting = (node: HTMLElement, draggable: DraggableHeader) => {
        const { header, id } = draggable;
        new Setting(node)
            .setName(
                createFragment((e) => {
                    const desc = e.createDiv("header-desc");
                    setIcon(desc.createDiv(), icon(header.type));
                    desc.createSpan({ text: header.text });
                })
            )
            .setDesc(
                createFragment((e) => {
                    e.createEl("em", { text: header.field });
                })
            )
            .addExtraButton((b) => {
                b.setIcon("edit").setTooltip("Edit column").onClick(async () => {
                    const state = await openModal(header);
                    if (state) {
                        items.splice(
                            items.findIndex((i) => i.id == id),
                            1,
                            { id: getId(), header: state }
                        );
                        items = items;
                    }
                });
            })
            .addExtraButton((b) =>
                b.setIcon("trash").setTooltip("Remove column").onClick(() => {
                    items = items.filter((i) => i.id != id);
                })
            );
    };
    const add = (node: HTMLElement) => {
        new Setting(node).setName("Add Header").addExtraButton((b) =>
            b.setIcon("plus-circle").onClick(async () => {
                const state = await openModal();
                if (state) {
                    items.push({
                        id: getId(),
                        header: state
                    });
                    items = items;
                }
            })
        );
    };
    const reset = (node: HTMLElement) => {
        new Setting(node)
            .setName("Reset Headers")
            .setDesc("Reset table headers to defaults.")
            .addExtraButton((b) =>
                b.setIcon("reset").onClick(() => {
                    items = DEFAULT_HEADERS.map(header => ({ id: getId(), header: { ...header } }));
                })
            );
    };
</script>

<div {@attach fromAction(reset)}></div>

<div {@attach fromAction(add)}></div>

<p>
    <small>
        Organize your headers here. Headers can be drag-and-dropped!
    </small>
</p>
<div class="header-container">
    <div {@attach fromAction(headerSettingName)} class="header"></div>
    <section
        {@attach fromAction(dndzone, () => ({ items, flipDurationMs }))}
        onconsider={handleDndConsider}
        onfinalize={handleDndFinalize}
    >
        {#each items as item (item.id)}
            <div animate:flip={{ duration: flipDurationMs }}>
                <div {@attach fromAction(headerSetting, () => (item))} class="header"></div>
            </div>
        {/each}
    </section>
</div>

<div class="cancel-button">
    <button type="button" onclick={() => onCancel?.()}>Cancel</button>
    <button type="button" class="mod-cta" onclick={() => onSave?.(items.map(item => item.header))}>Save headers</button>
</div>

<style scoped>
    .header-container {
        margin: 0 0.5rem;
    }
    /* .header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 0.5rem;
    } */
    .header :global(.header-desc) {
        display: flex;
        align-items: center;
        gap: 0.25rem;
    }
    .header :global(.header-desc *:has(svg)) {
        display: flex;
        align-items: center;
    }
    .cancel-button {
        gap: 0.5rem;
        display: flex;
        justify-content: flex-end;
    }
</style>
