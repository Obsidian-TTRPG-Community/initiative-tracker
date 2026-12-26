<script lang="ts">
    import { fromAction } from "svelte/attachments";
    import { setIcon, type App } from "obsidian";
    import {
        type BuiltFilterStore,
        FilterType
    } from "src/builder/stores/filter/filter";
    import { getContext } from "svelte";
    import { EditFilterModal } from "./filters-modal";

    const filterStore = getContext<BuiltFilterStore>("filterStore");
    const ownerApp = getContext<App>("initiative-tracker-modal-app");
    const { filters } = filterStore;

    interface Props {
        onEdit?: () => void;
        onDeleted?: (value: string) => void;
        id: string;
    }

    let { onEdit, onDeleted, id }: Props = $props();

    let filter = $derived($filters.get(id)?.filter);
    const getIcon = (node: HTMLElement) => {
        switch (filter?.type) {
            case FilterType.Range:
                return setIcon(node, "sliders-horizontal");
            case FilterType.Search:
                return setIcon(node, "search");
            case FilterType.Options:
                return setIcon(node, "list");
        }
    };
    const edit = (node: HTMLElement) => {
        setIcon(node, "pencil");
    };
    const handleEdit = () => {
        if (!filter) return;
        const modal = new EditFilterModal(ownerApp, filter);

        modal.onClose = () => {
            if (modal.canceled) return;
            filterStore.update(filter.id, modal.filter);
            onEdit?.();
        };
        modal.open();
    };
    const trash = (node: HTMLElement) => {
        setIcon(node, "trash");
    };
    const warn = (node: HTMLElement) => {
        setIcon(node, "alert-triangle");
    };
    const derivedIcon = (node: HTMLElement) => {
        setIcon(node, "package-search");
    };
</script>

<div class="filter-container">
    {#if filter}
    <div class="filter">
        <div class="name-container">
            <div class="icon" {@attach fromAction(getIcon)}></div>
            <div class="text"><span>{filter.text}</span></div>
        </div>
        <div>
            <small
                ><em class="description-container">
                    {#if filter.derive}
                        <div class="icon" {@attach fromAction(derivedIcon)}></div>
                    {/if}
                    {#if filter.fields.length}
                        {filter.fields.join(", ")}
                    {:else}
                        <div {@attach fromAction(warn)} class="warning-icon icon"></div>
                        <span class="warning-icon">No fields</span>
                    {/if}
                </em>
            </small>
        </div>
    </div>
    <div class="context">
        <button type="button" aria-label={`Edit ${filter.text}`} {@attach fromAction(edit)} class="icon" onclick={() => handleEdit()}></button>
        <button type="button" aria-label={`Remove ${filter.text}`} {@attach fromAction(trash)} class="icon" onclick={() => onDeleted?.(id)}></button>
    </div>
    {:else}
        <span>Missing filter</span>
        <button type="button" onclick={() => onDeleted?.(id)}>Remove</button>
    {/if}
</div>

<style scoped>
    .filter-container {
        flex-grow: 1;
        flex-basis: 0;
        display: grid;
        grid-template-columns: 1fr auto;
        gap: 0.5rem;
        align-items: center;
    }
    .filter-container:hover .context {
        opacity: 1;
    }
    .name-container {
        display: flex;
        flex-flow: row nowrap;
        gap: 0.5rem;
        align-items: center;
    }
    .description-container {
        display: flex;
        align-items: center;
        gap: 0.25rem;
        --icon-size: 14px;
    }
    .icon {
        display: flex;
        align-items: center;
    }
    .warning-icon {
        color: var(--text-error);
    }
    .context {
        opacity: 0;
        transition: opacity 0.25s;
        display: flex;
        align-items: center;
        gap: 0.25rem;
    }
</style>
