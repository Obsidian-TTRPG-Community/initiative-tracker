<script lang="ts">
    import { fromAction } from "svelte/attachments";
    import {
        type MenuItem,
        setIcon,
        Notice,
        Platform,
        Menu
    } from "obsidian";
    import {
        BACKWARD,
        DICE,
        EXPAND,
        FORWARD,
        GROUP,
        NEW,
        PLAYER_VIEW_ICON,
        PLAY,
        REDO,
        RollPlayerInitiativeBehavior,
        STOP
    } from "src/utils";
    import { getContext } from "svelte";
    import type InitiativeTracker from "src/main";
    import { tracker } from "../stores/tracker";
    import { tooltip } from "src/ui/tooltip";
    import PlayerInitiative from "./PlayerInitiative.svelte";

    const { state: inCombat, data, logFile, sort, party, ordered } = tracker;
    let hasTurns = $derived($ordered.some(row => row.enabled));

    const desktop = Platform.isDesktop;

    const icon = (node: HTMLElement, value: string) => setIcon(node, value);

    const plugin = getContext<InitiativeTracker>("plugin");

    let editingPlayerInitiative = $state(false);
    let playerInitiativeButton: HTMLButtonElement = $state();

    function closePlayerInitiative() {
        editingPlayerInitiative = false;
        playerInitiativeButton?.focus();
    }

    const open = (evt: MouseEvent) => {
        const menu = new Menu();
        menu.addItem((item) => {
            item.setIcon(NEW)
                .setTitle("New Encounter")
                .onClick(() => { void plugin.switchBattle(); });
        });
        menu.addItem((item) => {
            item.setIcon(REDO)
                .setTitle("Reset HP / Status")
                .onClick(() => tracker.reset());
        });
        menu.addItem((item) => {
            item.setIcon(DICE)
                .setTitle("Re-roll Initiatives")
                .onClick(() => tracker.roll(plugin));
        });
        menu.addItem((item) => {
            item.setIcon(GROUP)
                .setTitle(
                    plugin.data.condense
                        ? "Use individual initiative rolls"
                        : "Use shared creature initiative"
                )
                .onClick(async () => {
                    plugin.data.condense = !plugin.data.condense;
                    await plugin.saveSettings();
                    item.setIcon(plugin.data.condense ? EXPAND : GROUP);
                    item.setTitle(
                        plugin.data.condense
                            ? "Use individual initiative rolls"
                            : "Use shared creature initiative"
                    );
                });
        });
        menu.addItem((item) => {
            item.setTitle($sort ? "Sort Ascending" : "Sort Descending").onClick(
                async () => {
                    plugin.data.descending = !plugin.data.descending;
                    await plugin.saveSettings();
                    item.setTitle(
                        plugin.data.descending
                            ? "Sort Ascending"
                            : "Sort Descending"
                    );
                }
            );
        });
        menu.addSeparator();

        if ($data.parties && $data.parties.length) {
            if (Platform.isMobile) {
                menu.addItem((item) => {
                    /* const partyMenu =  */ item.setIcon("switch")
                        .setTitle("Switch Party")
                        .setIsLabel(true);
                });
                menu.addItem((item) => {
                    item.setTitle("None")
                        .onClick(() => {
                            tracker.setParty("", plugin);
                        })
                        .setChecked(!$party || $party == "");
                });
                for (const p of $data.parties) {
                    menu.addItem((item) => {
                        item.setTitle(p.name)
                            .onClick(() => {
                                tracker.setParty(p.name, plugin);
                            })
                            .setChecked($party == p.name);
                    });
                }
            } else {
                menu.addItem((item) => {
                    const partyMenu = item
                        .setIcon("switch")
                        .setTitle("Switch Party")
                        .setSubmenu();
                    partyMenu.addItem((item) => {
                        item.setTitle("None")
                            .onClick(() => {
                                tracker.setParty("", plugin);
                            })
                            .setChecked(!$party || $party == "");
                    });
                    for (const p of $data.parties) {
                        partyMenu.addItem((item) => {
                            item.setTitle(p.name)
                                .onClick(() => {
                                    tracker.setParty(p.name, plugin);
                                })
                                .setChecked($party == p.name);
                        });
                    }
                });
            }
        }
        if (Platform.isMobile) {
            menu.addItem((item) => {
                item.setIcon("dice")
                    .setTitle("Party Rolling Behavior")
                    .setIsLabel(true);
            });
            menu.addItem((item) => {
                item.setTitle("Always Roll")
                    .onClick(async () => {
                        plugin.data.rollPlayerInitiatives =
                            RollPlayerInitiativeBehavior.Always;
                        await plugin.saveSettings();
                    })
                    .setChecked(
                        plugin.data.rollPlayerInitiatives ==
                            RollPlayerInitiativeBehavior.Always
                    );
            });
            menu.addItem((item) => {
                item.setTitle("Never Roll")
                    .onClick(async () => {
                        plugin.data.rollPlayerInitiatives =
                            RollPlayerInitiativeBehavior.Never;
                        await plugin.saveSettings();
                    })
                    .setChecked(
                        plugin.data.rollPlayerInitiatives ==
                            RollPlayerInitiativeBehavior.Never
                    );
            });
            menu.addItem((item) => {
                item.setTitle("Set to Zero")
                    .onClick(async () => {
                        plugin.data.rollPlayerInitiatives =
                            RollPlayerInitiativeBehavior.SetToZero;
                        await plugin.saveSettings();
                    })
                    .setChecked(
                        plugin.data.rollPlayerInitiatives ==
                            RollPlayerInitiativeBehavior.SetToZero
                    );
            });
        } else {
            menu.addItem((item) => {
                const partyMenu = item
                    .setIcon("dice")
                    .setTitle("Party Rolling Behavior")
                    .setSubmenu();

                partyMenu.addItem((item) => {
                    item.setTitle("Always Roll")
                        .onClick(async () => {
                            plugin.data.rollPlayerInitiatives =
                                RollPlayerInitiativeBehavior.Always;
                            await plugin.saveSettings();
                        })
                        .setChecked(
                            plugin.data.rollPlayerInitiatives ==
                                RollPlayerInitiativeBehavior.Always
                        );
                });
                partyMenu.addItem((item) => {
                    item.setTitle("Never Roll")
                        .onClick(async () => {
                            plugin.data.rollPlayerInitiatives =
                                RollPlayerInitiativeBehavior.Never;
                            await plugin.saveSettings();
                        })
                        .setChecked(
                            plugin.data.rollPlayerInitiatives ==
                                RollPlayerInitiativeBehavior.Never
                        );
                });
                partyMenu.addItem((item) => {
                    item.setTitle("Set to Zero")
                        .onClick(async () => {
                            plugin.data.rollPlayerInitiatives =
                                RollPlayerInitiativeBehavior.SetToZero;
                            await plugin.saveSettings();
                        })
                        .setChecked(
                            plugin.data.rollPlayerInitiatives ==
                                RollPlayerInitiativeBehavior.SetToZero
                        );
                });
            });
        }

        menu.addSeparator();
        menu.addItem((item) => {
            item.setIcon("copy").setTitle("Copy initiative order").onClick(async () => {
                try {
                    await navigator.clipboard.writeText($ordered.map((creature) => `${creature.initiative} ${creature.name}`).join("\n"));
                    new Notice("Initiative order copied to clipboard.");
                } catch {
                    new Notice("Could not copy the initiative order.");
                }
                });
        });

        menu.showAtMouseEvent(evt);
    };

    const openLogFile = async () => {
        if ($logFile) {
            const leaf = plugin.app.workspace.getLeaf();
            leaf.openFile($logFile);
        }
    };
    interface Props {
        onAddCreatures?: () => void;
        onSave?: () => void;
        onLoad?: () => void;
        onPlayerView?: () => void;
    }
    let { onAddCreatures, onSave, onLoad, onPlayerView }: Props = $props();
</script>

<div class="buttons">
    <div class="state">
        {#if $inCombat}
            <button aria-label={"Stop combat"} type="button" {@attach fromAction(icon, () => (STOP))} {@attach fromAction(tooltip, () => ({text:"Stop combat",label:"Stop combat"}))} onclick={() => tracker.setState(false)}></button>
            <button aria-label={"Previous turn"} type="button" {@attach fromAction(icon, () => (BACKWARD))} {@attach fromAction(tooltip, () => ({text:"Previous turn",label:"Previous turn"}))} disabled={!hasTurns} onclick={() => tracker.goToPrevious()}></button>
            <button type="button" class="mod-cta" disabled={!hasTurns} onclick={() => tracker.goToNext()}><span {@attach fromAction(icon, () => (FORWARD))} aria-hidden="true"></span> Next turn</button>
        {:else}
            <button type="button" class="mod-cta" disabled={!hasTurns} onclick={() => tracker.setState(true)}><span {@attach fromAction(icon, () => (PLAY))} aria-hidden="true"></span> Start combat</button>
        {/if}
        {#if $ordered.some((creature) => creature.player)}
            <button type="button" aria-haspopup="dialog" aria-expanded={editingPlayerInitiative}
                bind:this={playerInitiativeButton} onclick={() => editingPlayerInitiative = true}>Set player initiative</button>
        {/if}
    </div>
    <div class="clean">
        <button type="button" onclick={() => onAddCreatures?.()}>Add</button>
        <button type="button" onclick={() => onSave?.()}>Save</button>
        <button type="button" onclick={() => onLoad?.()}>Load</button>
        {#if $logFile}
            <button aria-label={"Open log file"} type="button" {@attach fromAction(icon, () => ("file-signature"))} {@attach fromAction(tooltip, () => ({text:"Open log file",label:"Open log file"}))} onclick={openLogFile}></button>
        {/if}
        {#if desktop}
            <button aria-label={"Open player view"} type="button" {@attach fromAction(icon, () => (PLAYER_VIEW_ICON))} {@attach fromAction(tooltip, () => ({text:"Open player view",label:"Open player view"}))} onclick={() => onPlayerView?.()}></button>
        {/if}
        <button type="button" aria-label="Open GM combat tab" {@attach fromAction(icon, () => "swords")} onclick={() => void plugin.showCombat()}></button>
        <button aria-label={"More tracker actions"} type="button" {@attach fromAction(icon, () => ("ellipsis-vertical"))} {@attach fromAction(tooltip, () => ({text:"More tracker actions",label:"More tracker actions"}))} onclick={open}></button>
    </div>
</div>

{#if editingPlayerInitiative}
    <PlayerInitiative onClose={closePlayerInitiative} />
{/if}

<style>
    .buttons {
        display: flex;
        flex-wrap:wrap;
        gap:0.4rem;
        justify-content: space-between;
        padding: 0 0 0.5rem 0;
    }
    .state {
        display: flex;
        justify-content: flex-start;
        align-items: center;
    }
    .clean {
        display: flex;
        justify-content: flex-end;
        align-items: center;
    }

    .state, .clean { flex-wrap:wrap; gap:0.3rem; }
    .mod-cta { display:inline-flex; align-items:center; gap:0.35rem; }
    .mod-cta span { display:flex; }
</style>
