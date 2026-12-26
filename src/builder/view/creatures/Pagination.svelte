<script lang="ts">
    import { fromAction } from "svelte/attachments";


    import {
        debounce,
        DropdownComponent,
        ExtraButtonComponent,
        Menu,
        TextComponent
    } from "obsidian";

    interface Props {
        onSlice?: (value: number) => void;
        onPrevious?: () => void;
        onNext?: () => void;
        onPage?: (value: number) => void;
        slice: number;
        page: number;
        pages: number;
    }

    let { onSlice, onPrevious, onNext, onPage, slice, page, pages }: Props = $props();

    const slicer = (node: HTMLElement) => {
        new DropdownComponent(node)
            .addOptions({
                "10": "10",
                "25": "25",
                "50": "50",
                "100": "100",
                "200": "200"
            })
            .setValue(`${slice}`)
            .onChange((v) => onSlice?.(Number(v)));
    };
    let prev: ExtraButtonComponent = $state();
    const previous = (node: HTMLElement) => {
        prev = new ExtraButtonComponent(node)
            .setIcon("chevron-left")
            .setDisabled(page == 1)
            .onClick(() => {
                onPrevious?.();
            });
    };
    let nex: ExtraButtonComponent = $state();
    const next = (node: HTMLElement) => {
        nex = new ExtraButtonComponent(node)
            .setIcon("chevron-right")
            .setDisabled(page == pages)
            .onClick(() => {
                onNext?.();
            });
    };

    let keys = $derived([...Array(pages).keys()].map((k) => k + 1));

    const paginationMenu = (evt: MouseEvent) => {
        const menu = new Menu();
        for (const number of keys) {
            menu.addItem((item) => {
                item.setTitle(`${number}`).onClick(() => {
                    onPage?.(number);
                });
            });
        }
        menu.showAtMouseEvent(evt);
    };

    $effect.pre(() => {
        if (nex && prev) {
            nex.setDisabled(page == pages);
            prev.setDisabled(page == 1);
        }
    });

    let displayed = $derived(keys.reduce((a, c) => {
        if (c == 1) {
            a.push(c);
        } else if (page == 1 && (c == 2 || c == 3)) {
            a.push(c);
        } else if (
            c == pages ||
            (page == pages && (c == pages - 1 || c == pages - 2))
        ) {
            a.push(c);
        } else if (c == page - 1 || c == page || c == page + 1) {
            a.push(c);
        } else if (a.length >= 1 && a[a.length - 1] != null) {
            a.push(null);
        }
        return a;
    }, []));
</script>

<div class="pagination">
    <div class="slicer">
        <div {@attach fromAction(slicer)}></div>
        <span>per page</span>
    </div>
    <div class="paginated-container">
        <div class="previous" {@attach fromAction(previous)}></div>
        <div class="paginated">
            {#each displayed as num}
                {#if num == null}
                    <button type="button" class="clickable-icon" aria-label="Choose page" onclick={(evt) => paginationMenu(evt)}>...</button>
                {:else}
                    <button type="button"
                        class={["clickable-icon", { "active": num == page }]}

                        onclick={() => onPage?.(num)}
                    >
                        {num}
                    </button>
                {/if}
            {/each}
        </div>
        <div class="next" {@attach fromAction(next)}></div>
    </div>
</div>

<style scoped>
    .pagination {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 1rem;
    }
    .paginated-container {
        display: flex;
        align-items: center;
        gap: 1rem;
    }
    .paginated {
        display: flex;
        align-items: center;
        gap: 1rem;
    }
    .clickable-icon.active {
        background-color: var(--background-modifier-hover);
    }
    .slicer {
        display: flex;
        align-items: center;
        gap: 0.5rem;
    }
</style>
