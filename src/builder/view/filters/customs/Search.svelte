<script lang="ts">
    import { fromAction } from "svelte/attachments";
    import { TextComponent, debounce } from "obsidian";
    import type { StringFilterStore } from "src/builder/stores/filter/filter";

    interface Props {
        filter: StringFilterStore;
    }

    let { filter }: Props = $props();
    const search = (node: HTMLElement) => {
        new TextComponent(node).setPlaceholder(filter.text).onChange(
            debounce((v) => {
                $filter = v;
            }, 10)
        );
    };
</script>

<div class="search" {@attach fromAction(search)}></div>

<style scoped>
    .search,
    .search :global(input) {
        width: 100%;
    }
</style>
