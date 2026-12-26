<script lang="ts">
    import type InitiativeTracker from "src/main";
    import { onMount, setContext } from "svelte";

    import Creatures from "./creatures/Creatures.svelte";
    import BuilderLayout from "./BuilderLayout.svelte";
    import {
        type BuiltFilterStore,
        createFilterStore
    } from "../stores/filter/filter";
    import { type BuiltTableStore, createTable } from "../stores/table/table";

    interface Props {
        plugin: InitiativeTracker;
    }

    let { plugin = $bindable() }: Props = $props();
    const table = createTable(plugin, plugin.bestiary);

    setContext<BuiltTableStore>("table", table);
    const filterStore = createFilterStore(table.creatures, plugin);
    setContext<BuiltFilterStore>("filters", filterStore);

    if (!plugin.data.builder) {
        plugin.data.builder = {
            sidebarIcon: true,
            showParty: true,
            showXP: true
        };
    }
    setContext("plugin", plugin);

    onMount(() => plugin.bestiaryCatalogue.subscribe(({ creatures }) => {
        filterStore.refreshOptions(creatures);
        table.replaceCreatures(creatures);
    }));
</script>

<div class="initiative-tracker encounter-builder markdown-rendered">
    <BuilderLayout><Creatures /></BuilderLayout>
</div>

<style>
    .encounter-builder {
        margin: 1rem;
    }
</style>
