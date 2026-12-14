import {
    ExtraButtonComponent,
    normalizePath,
    Notice,
    PluginSettingTab,
    setIcon,
    Setting,
    TextComponent,
    TFolder,
    type SettingDefinitionItem,
    type SettingDefinitionRender
} from "obsidian";

import type InitiativeTracker from "../main";

import { PlayerSuggestionModal } from "../utils/suggester";
import { readPlayerModifier, readPlayerNoteFields, unlinkPlayerNote } from "./player-note";
import { FileInputSuggest, FolderInputSuggest } from "obsidian-utilities";
import {
    AC,
    Conditions,
    DEFAULT_UNDEFINED,
    HP,
    INITIATIVE,
    OVERFLOW_TYPE,
    RESOLVE_TIES
} from "../utils";
import { RpgSystemSetting, getRpgSystem } from "../utils/rpg-system";
import type { InitiativeTrackerData, InputValidate, Party } from "./settings.types";
import type { Condition } from "src/types/creatures";
import type { HomebrewCreature } from "src/types/creatures";

type TrackerControl = { name: string; desc: string; render: (setting: Setting) => void };

export default class InitiativeTrackerSettings extends PluginSettingTab {
    private stopWatchingBestiary?: () => void;

    hide() {
        this.stopWatchingBestiary?.();
        this.stopWatchingBestiary = undefined;
        super.hide();
    }

    constructor(private plugin: InitiativeTracker) {
        super(plugin.app, plugin);
    }
    private addSectionSummary(section: HTMLDetailsElement, title: string) {
        const summary = section.createEl("summary");
        new Setting(summary).setHeading().setName(title);
        const arrow = summary.createSpan({
            cls: "initiative-tracker-disclosure-icon",
            attr: { "aria-hidden": "true" }
        });
        setIcon(arrow, "chevron-right");
    }

    private refreshAfterSave(operation: Promise<void>, refresh: () => void, message: string) {
        operation.then(refresh).catch((error: unknown) => this.plugin.reportFailure(message, error));
    }

    getSettingDefinitions(): SettingDefinitionItem[] {
        return [
            ...this.trackerControls(),
            ...this.sections().map(({ key, name, render }): SettingDefinitionRender => ({
                name,
                render: (setting) => {
                    setting.settingEl.addClass("initiative-tracker-section-setting");
                    setting.infoEl.hide();
                    this.mountSection(setting.controlEl, key, render);
                }
            }))
        ];
    }

    display(): void {
        try {
            const { containerEl } = this;
            containerEl.empty();
            containerEl.addClass("initiative-tracker-settings");
            for (const { name, desc, render } of this.trackerControls()) {
                render(new Setting(containerEl).setName(name).setDesc(desc));
            }
            for (const { key, render } of this.sections()) {
                this.mountSection(containerEl, key, render);
            }
        } catch (error) {
            this.plugin.reportFailure("Could not display Initiative Tracker settings.", error);
        }
    }

    private trackerControls(): Array<TrackerControl> {
        const toggle = (
            key: "beginnerTips" | "displayDifficulty" | "showBaseColorColumn" | "condense" | "preferStatblockLink" | "showLeafOnStartup",
            name: string,
            desc: string,
            fallback = false
        ): TrackerControl => ({
            name,
            desc,
            render: (setting) => {
                setting.addToggle((control) => {
                    control.setValue(this.plugin.data[key] ?? fallback).onChange((enabled) => {
                        this.plugin.data[key] = enabled;
                        this.plugin.saveSettingsWithNotice();
                    });
                });
            }
        });
        return [
            toggle("showLeafOnStartup", "Open tracker on startup",
                "Add a tracker tab to the sidebar when the vault opens. Turn this off and close the tab to keep it closed. Obsidian still restores tabs you leave open.", true),
            toggle("beginnerTips", "Display Beginner Tips",
                "Display instructions in the initiative tracker, helping you get used to the workflow."),
            toggle("displayDifficulty", "Display Encounter Difficulty",
                "Display encounter difficulty based on creature CR and player level. Creatures without CR or level will not be considered in the calculation."),
            toggle("showBaseColorColumn", "Display Mini Colour Indicators",
                "Show the Mini Colour Indicator column for bases, rings, tokens, or other miniature identifiers. Turning this off hides the tracker column without removing saved colours.", true),
            toggle("condense", "Roll Equivalent Creatures Together",
                "Matching non-player creatures share initiative when rolled. Mini colours are ignored; different modifiers and allies/enemies stay separate. Changing this setting does not reroll existing combat."),
            toggle("preferStatblockLink", "Embed statblock-link content in the Creature View",
                "Prefer embedded content from a statblock-link attribute when present. Fall back to the TTRPG plugin if the link is missing and the plugin is enabled.")
        ];
    }

    private sections(): Array<{
        key: keyof InitiativeTrackerData["openState"];
        name: string;
        render: (section: HTMLDetailsElement) => void;
    }> {
        return [
            { key: "battle", name: "Battle", render: (section) => this.renderBattle(section) },
            { key: "player", name: "Players", render: (section) => this._displayPlayers(section) },
            { key: "party", name: "Parties", render: (section) => this._displayParties(section) },
            { key: "builder", name: "Encounters", render: (section) => this._displayBuilder(section) },
            { key: "status", name: "Statuses", render: (section) => this._displayStatuses(section) },
            { key: "plugin", name: "Plugin Integrations", render: (section) => this._displayIntegrations(section) }
        ];
    }

    private mountSection(
        container: HTMLElement,
        key: keyof InitiativeTrackerData["openState"],
        render: (section: HTMLDetailsElement) => void
    ) {
        this.plugin.data.openState ??= {
            battle: true, player: true, party: true,
            builder: true, status: true, plugin: true
        };
        this.containerEl.addClass("initiative-tracker-settings");
        const section = container.createEl("details", { cls: "initiative-tracker-additional-container" });
        section.open = this.plugin.data.openState[key];
        render(section);
    }

    private renderBattle(section: HTMLDetailsElement) {
        this._displayBattle(section).catch((error: unknown) =>
            this.plugin.reportFailure("Could not display combat log settings.", error)
        );
    }

    private async _displayBattle(additionalContainer: HTMLDetailsElement) {
        additionalContainer.empty();
        additionalContainer.ontoggle = () => {
            this.plugin.data.openState.battle = additionalContainer.open;
        };
        this.addSectionSummary(additionalContainer, "Battle");
        new Setting(additionalContainer)
            .setName("Clamp Minimum HP")
            .setDesc(
                "When a creature takes damage that would reduce its HP below 0, its HP is set to 0 instead."
            )
            .addToggle((t) => {
                t.setValue(this.plugin.data.clamp).onChange((v) => {
                    this.plugin.data.clamp = v;
                    this.plugin.saveSettingsWithNotice();
                });
            });
        new Setting(additionalContainer)
            .setName("Overflow Healing")
            .setDesc(
                "Set what happens to healing which goes above creatures' max HP threshold."
            )
            .addDropdown((d) => {
                d.addOption(OVERFLOW_TYPE.ignore, "Ignore");
                d.addOption(OVERFLOW_TYPE.temp, "Add to temp HP");
                d.addOption(OVERFLOW_TYPE.current, "Add to current HP");
                d.setValue(this.plugin.data.hpOverflow ?? OVERFLOW_TYPE.ignore);
                d.onChange((v) => {
                    this.plugin.data.hpOverflow = v;
                    this.plugin.saveSettingsWithNotice();
                });
            });
        new Setting(additionalContainer)
            .setName("Automatic Unconscious Status Application")
            .setDesc(
                'When a creature takes damage that would reduce its HP below 0, it gains the "Unconscious" status effect.'
            )
            .addToggle((t) => {
                t.setValue(this.plugin.data.autoStatus).onChange((v) => {
                    this.plugin.data.autoStatus = v;
                    this.plugin.saveSettingsWithNotice();
                });
            });
        new Setting(additionalContainer)
            .setName("Remove automatic Unconscious on healing")
            .setDesc("When HP rises from zero or below to above zero, remove only Unconscious added automatically by this tracker. Manual conditions and temporary HP are unaffected.")
            .addToggle(t => t.setValue(this.plugin.data.autoRemoveUnconscious ?? false).onChange(v => {
                this.plugin.data.autoRemoveUnconscious = v; this.plugin.saveSettingsWithNotice();
            }));
        new Setting(additionalContainer)
            .setName("Player view Mini Colour Indicators")
            .setDesc("Show read-only colour indicators beside visible creatures in player view.")
            .addToggle(t => t.setValue(this.plugin.data.showPlayerViewColours ?? true).onChange(v => {
                this.plugin.data.showPlayerViewColours = v; this.plugin.saveSettingsWithNotice();
            }));
        new Setting(additionalContainer)
            .setName("Additive Temporary HP")
            .setDesc(
                "Any temporary HP added to a creature will be added on top of existing temporary HP."
            )
            .addToggle((t) => {
                t.setValue(this.plugin.data.additiveTemp).onChange(
                    (v) => {
                        this.plugin.data.additiveTemp = v;
                        this.plugin.saveSettingsWithNotice();
                    }
                );
            });
        new Setting(additionalContainer)
            .setName("Display Player HP in Player View")
            .setDesc("Choose when players see exact HP for party members. Otherwise they see a health description.")
            .addDropdown(d => {
                const data = this.plugin.data;
                d.addOptions({ always: "Always", never: "Never", outsideCombat: "Outside combat",
                    whenFull: "When full", outsideCombatOrFull: "When full or outside combat" });
                d.setValue(data.diplayPlayerHPValues ? "always" : data.playerHPException ?? "never");
                d.onChange(value => {
                    // Keep the original boolean safe for clients without conditional visibility.
                    data.diplayPlayerHPValues = value === "always";
                    data.playerHPException = value === "whenFull" || value === "outsideCombat" ||
                        value === "outsideCombatOrFull" ? value : "never";
                    this.plugin.saveSettingsWithNotice();
                });
            });
        new Setting(additionalContainer)
            .setName("Reveal enemy AC in Player View")
            .setDesc("Reveal AC after a visible enemy loses HP. Use its actions menu to reveal or hide AC manually. Reset HP / Status clears reveals.")
            .addDropdown(d => {
                d.addOptions({ off: "Off", individual: "Damaged enemy", sameName: "Visible enemies of the same name" });
                d.setValue(this.plugin.data.playerViewAC ?? "off");
                d.onChange(value => {
                    this.plugin.data.playerViewAC = value === "individual" || value === "sameName" ? value : "off";
                    this.plugin.saveSettingsWithNotice();
                });
            });
        new Setting(additionalContainer)
            .setName("Initiative when adding enemies and allies")
            .setDesc("Choose the default for Add in the tracker. Players start with manual entry. You can override either choice for a single addition.")
            .addDropdown(d => {
                d.addOptions({ roll: "Roll initiative", manual: "Enter manually" });
                d.setValue(this.plugin.data.addInitiativeMode ?? "roll");
                d.onChange(value => {
                    this.plugin.data.addInitiativeMode = value === "manual" ? "manual" : "roll";
                    this.plugin.saveSettingsWithNotice();
                });
            });
        new Setting(additionalContainer)
            .setName("Roll HP for Creatures")
            .setDesc(
                createFragment((e) => {
                    e.createSpan({
                        text: "Creatures added to encounters will automatically roll for HP if the "
                    });
                    e.createEl("code", { text: "hit_dice" });
                    e.createSpan({
                        text: " property is set for the creature."
                    });
                })
            )
            .addToggle((t) => {
                t.setValue(this.plugin.data.rollHP).onChange((v) => {
                    this.plugin.data.rollHP = v;
                    this.plugin.saveSettingsWithNotice();
                });
            });

        new Setting(additionalContainer)
            .setName("Log Battles")
            .setDesc(
                "Actions taken during battle will be logged to the specified log folder."
            )
            .addToggle((t) =>
                t.setValue(this.plugin.data.logging).onChange((v) => {
                    this.plugin.data.logging = v;
                    this.plugin.saveSettingsWithNotice();
                })
            );

        new Setting(additionalContainer)
            .setName("Include round summaries")
            .setDesc("With battle logging enabled, record HP, conditions and initiative each round, plus initiative for reinforcements. Includes hidden combatants.")
            .addToggle(t => t.setValue(this.plugin.data.roundSummaries ?? false).onChange(enabled => {
                this.plugin.data.roundSummaries = enabled;
                this.plugin.saveSettingsWithNotice();
            }));

        const exists = await this.plugin.app.vault.adapter.exists(
            this.plugin.data.logFolder
        );
        new Setting(additionalContainer)
            .setName("Log Folder")
            .setDesc(
                createFragment((e) => {
                    e.createSpan({
                        text: "A new note will be created in this folder for each battle."
                    });
                    e.createEl("br");
                    e.createSpan({ text: "Current: " });
                    e.createEl("code", { text: this.plugin.data.logFolder });

                    if (!exists) {
                        e.createEl("br");
                        const container = e.createDiv(
                            "initiative-tracker-warning"
                        );
                        setIcon(container, "triangle-alert");
                        container.createSpan({
                            text: "This folder does not exist and will be created when a log file is written for the first time."
                        });
                    }
                })
            )
            .addText((t) => {
                t.setValue(this.plugin.data.logFolder);
                const folders = this.app.vault
                    .getAllLoadedFiles()
                    .filter((file): file is TFolder => file instanceof TFolder);
                const modal = new FolderInputSuggest(
                    this.app,
                    t,
                    folders
                );
                modal.onSelect(({ item }) => {
                    this.plugin.data.logFolder = normalizePath(item.path);
                    this.plugin.saveSettingsWithNotice();
                    this.renderBattle(additionalContainer);
                });
            });
        new Setting(additionalContainer)
            .setName("Resolve Initiative Ties")
            .setDesc(
                "Define what happens if two creatures have the same initiative."
            )
            .addDropdown((d) => {
                d.addOption(RESOLVE_TIES.playerFirst, "Player first");
                d.addOption(RESOLVE_TIES.npcFirst, "NPC first");
                d.addOption(RESOLVE_TIES.random, "Random");
                d.setValue(
                    this.plugin.data.resolveTies ?? RESOLVE_TIES.playerFirst
                );
                d.onChange((v) => {
                    this.plugin.data.resolveTies = v;
                    this.plugin.saveSettingsWithNotice();
                });
            });
    }
    private _displayPlayers(additionalContainer: HTMLDetailsElement) {
        additionalContainer.empty();
        additionalContainer.ontoggle = () => {
            this.plugin.data.openState.player = additionalContainer.open;
        };
        this.addSectionSummary(additionalContainer, "Players");
        new Setting(additionalContainer)
            .setName("Add New Player")
            .setDesc(
                "Players added here will be available to add to a party. If you do not have a party created, all players will be added to a new encounter."
            )
            .addButton((button: ButtonComponent): ButtonComponent => {
                let b = button
                    .setTooltip("Add Player")
                    .setButtonText("+")
                    .onClick(() => {
                        const modal = new NewPlayerModal(this.plugin);
                        modal.open();
                        modal.onClose = () => {
                            if (!modal.saved) return;

                            this.refreshAfterSave(
                                this.plugin.savePlayer({
                                    ...modal.player,
                                    player: true
                                }),
                                () => this._displayPlayers(additionalContainer),
                                "Could not update the saved player."
                            );
                        };
                    });

                return b;
            });
        const additional = additionalContainer.createDiv("additional");
        const playerView = additional.createDiv("initiative-tracker-players");
        if (!this.plugin.players.size) {
            additional
                .createDiv({
                    attr: {
                        style: "display: flex; justify-content: center; padding-bottom: 18px;"
                    }
                })
                .createSpan({
                    text: "No saved players! Create one to see it here."
                });
        } else {
            const headers = playerView.createDiv(
                "initiative-tracker-player headers"
            );

            headers.createDiv({ text: "Name" });
            setIcon(
                headers.createDiv({
                    attr: {
                        "aria-label": "Level"
                    }
                }),
                "swords"
            );
            setIcon(
                headers.createDiv({
                    attr: {
                        "aria-label": "Max HP"
                    }
                }),
                HP
            );
            setIcon(
                headers.createDiv({
                    attr: {
                        "aria-label": "Armor Class"
                    }
                }),
                AC
            );
            setIcon(
                headers.createDiv({
                    attr: {
                        "aria-label": "Initiative Modifier"
                    }
                }),
                INITIATIVE
            );
            headers.createDiv();

            for (let player of this.plugin.data.players) {
                const playerDiv = playerView.createDiv(
                    "initiative-tracker-player"
                );
                playerDiv.createDiv({ text: player.name });
                playerDiv.createDiv({
                    text: `${player.level ?? DEFAULT_UNDEFINED}`
                });
                playerDiv.createDiv({
                    text: `${player.hp ?? DEFAULT_UNDEFINED}`
                });
                playerDiv.createDiv({
                    text: `${player.ac ?? DEFAULT_UNDEFINED}`
                });
                playerDiv.createDiv({
                    text: `${player.modifier ?? DEFAULT_UNDEFINED}`
                });
                const icons = playerDiv.createDiv(
                    "initiative-tracker-player-icon"
                );
                new ExtraButtonComponent(icons.createDiv())
                    .setIcon("pencil")
                    .setTooltip("Edit")
                    .onClick(() => {
                        const modal = new NewPlayerModal(this.plugin, player);
                        modal.open();
                        modal.onClose = () => {
                            if (!modal.saved) return;
                            this.refreshAfterSave(
                                this.plugin.updatePlayer(
                                    player,
                                    modal.player
                                ),
                                () => this._displayPlayers(additionalContainer),
                                "Could not update the saved player."
                            );
                        };
                    });
                new ExtraButtonComponent(icons.createDiv())
                    .setIcon("trash")
                    .setTooltip("Delete")
                    .onClick(() => {
                        this.refreshAfterSave(
                            this.plugin.deletePlayer(player),
                            () => this._displayPlayers(additionalContainer),
                            "Could not save the player removal."
                        );
                    });
            }
            for (let [name, player] of this.plugin.statblock_players) {
                const playerDiv = playerView.createDiv(
                    "initiative-tracker-player"
                );
                playerDiv.createDiv({ text: name });
                playerDiv.createDiv({
                    text: `${player.level ?? DEFAULT_UNDEFINED}`
                });
                playerDiv.createDiv({
                    text: `${player.hp ?? DEFAULT_UNDEFINED}`
                });
                playerDiv.createDiv({
                    text: `${player.ac ?? DEFAULT_UNDEFINED}`
                });
                playerDiv.createDiv({
                    text: `${player.modifier ?? DEFAULT_UNDEFINED}`
                });
                const icons = playerDiv.createDiv({
                    cls: "initiative-tracker-player-icon imported",
                    attr: {
                        "aria-label": "Imported from Fantasy Statblocks"
                    }
                });
                setIcon(icons, "heart-handshake");
            }
        }
    }
    private _displayBuilder(additionalContainer: HTMLDetailsElement) {
        additionalContainer.empty();
        additionalContainer.ontoggle = () => {
            this.plugin.data.openState.builder = additionalContainer.open;
        };
        this.addSectionSummary(additionalContainer, "Encounters");
        const explanation = additionalContainer.createDiv(
            "initiative-tracker-explanation"
        );
        explanation.createSpan({
            text: "The encounter builder allows you to quickly create encounters that can be saved for later use or immediately launched into a battle."
        });
        explanation.createEl("br");
        explanation.createEl("br");
        explanation.createSpan({
            text: "It can be opened using the sidebar shortcut (if enabled) or by using the Open Encounter Builder command."
        });
        new Setting(additionalContainer)
            .setName("Add Sidebar Shortcut")
            .setDesc(
                "A sidebar shortcut will be added to open the Encounter Builder."
            )
            .addToggle((t) => {
                t.setValue(this.plugin.data.builder.sidebarIcon).onChange(
                    (v) => {
                        this.plugin.data.builder.sidebarIcon = v;
                        this.plugin.setBuilderIcon();
                    }
                );
            });
        new Setting(additionalContainer)
            .setName("Encounter difficulty system")
            .setDesc("Choose the encounter calculator and its units (XP, CR or Power). This does not automate the RPG’s combat rules.")
            .addDropdown((d) => {
                for (const system of Object.values(RpgSystemSetting)) {
                    d.addOption(system, getRpgSystem(this.plugin, system).displayName);
                }
                d.setValue(
                    this.plugin.data.rpgSystem ?? RpgSystemSetting.Dnd5e
                );
                d.onChange((v) => {
                    this.plugin.data.rpgSystem = v;
                    this.plugin.saveSettingsWithNotice();
                });
            });

        const additional = additionalContainer.createDiv("additional");
        new Setting(additional).setHeading().setName("Saved Encounters");
        if (!Object.keys(this.plugin.data.encounters).length) {
            additional
                .createDiv({
                    attr: {
                        style: "display: flex; justify-content: center; padding-bottom: 18px;"
                    }
                })
                .createSpan({
                    text: "No saved encounters! Create one to see it here."
                });
        } else {
            for (const [name, encounter] of Object.entries(
                this.plugin.data.encounters
            )) {
                new Setting(additional)
                    .setName(name)
                    .setDesc(
                        createFragment((e) => {
                            if (!Array.isArray(encounter?.creatures)) {
                                e.createSpan({ text: "Unreadable encounter" });
                                return;
                            }
                            const players: string[] = [], creatures: string[] = [];
                            for (const creature of encounter.creatures) {
                                if (!creature?.name) continue;
                                if (creature.player) {
                                    players.push(creature.name);
                                } else {
                                    creatures.push(creature.name);
                                }
                            }

                            if (players.length) {
                                e.createSpan({
                                    text: `Players: ${players.join(", ")}`
                                });
                                e.createEl("br");
                            }
                            if (creatures.length) {
                                e.createSpan({
                                    text: `Creatures: ${creatures.join(", ")}`
                                });
                                e.createEl("br");
                            }

                            if (encounter.timestamp) {
                                e.createSpan({
                                    text: `${new Date(
                                        encounter.timestamp
                                    ).toLocaleString()}`
                                });
                            }
                        })
                    )
                    .addExtraButton((b) => {
                        b.setIcon("trash").onClick(() => {
                            this.refreshAfterSave(
                                this.plugin.removeEncounter(name),
                                () => this._displayBuilder(additionalContainer),
                                "Could not delete the saved encounter."
                            );
                        });
                    });
            }
        }
    }
    private _displayParties(additionalContainer: HTMLDetailsElement) {
        additionalContainer.empty();
        additionalContainer.ontoggle = () => {
            this.plugin.data.openState.party = additionalContainer.open;
        };
        this.addSectionSummary(additionalContainer, "Parties");
        const explanation = additionalContainer.createDiv(
            "initiative-tracker-explanation"
        );
        explanation.createSpan({
            text: "Parties allow you to create different groups of your players. Each player can be a member of multiple parties."
        });
        explanation.createEl("br");
        explanation.createEl("br");
        explanation.createSpan({
            text: "You can set a default party for encounters to use, or specify the party for the encounter in the encounter block. While running an encounter in the tracker, you can change the active party, allowing you to quickly switch which players are in combat."
        });
        new Setting(additionalContainer)
            .setName("Default Party")
            .setDesc(
                "The tracker will load this party to encounters by default."
            )
            .addDropdown((d) => {
                d.addOption("none", "None");
                for (const party of this.plugin.data.parties) {
                    d.addOption(party.name, party.name);
                }
                d.setValue(this.plugin.data.defaultParty ?? "none");
                d.onChange((v) => {
                    this.plugin.data.defaultParty = v == "none" ? null : v;
                    this.plugin.saveSettingsWithNotice();
                });
            });
        new Setting(additionalContainer)
            .setName("Add New Party")
            .addButton((button: ButtonComponent): ButtonComponent => {
                let b = button
                    .setTooltip("Add Party")
                    .setButtonText("+")
                    .onClick(() => {
                        const modal = new PartyModal(this.plugin);
                        modal.open();
                        modal.onClose = () => {
                            if (modal.canceled) return;
                            if (!modal.party.name || !modal.party.name.length)
                                return;
                            if (
                                this.plugin.data.parties.filter(
                                    (party) => party.name == modal.party.name
                                )
                            ) {
                                const map = new Map(
                                    [...this.plugin.data.parties].map((c) => [
                                        c.name,
                                        c
                                    ])
                                );
                                map.set(modal.party.name, modal.party);
                                this.plugin.data.parties = Array.from(
                                    map.values()
                                );
                            } else {
                                this.plugin.data.parties.push(modal.party);
                            }

                            this.refreshAfterSave(
                                this.plugin.saveSettings(),
                                () => this._displayParties(additionalContainer),
                                "Could not update the saved party."
                            );
                        };
                    });

                return b;
            });
        const additional = additionalContainer.createDiv("additional");
        if (!this.plugin.data.parties.length) {
            additional
                .createDiv({
                    attr: {
                        style: "display: flex; justify-content: center; padding-bottom: 18px;"
                    }
                })
                .createSpan({
                    text: "No saved parties! Create one to see it here."
                });
        } else {
            for (const party of this.plugin.data.parties) {
                new Setting(additional)
                    .setName(party.name)
                    .setDesc(party.players.join(", "))
                    .addExtraButton((b) => {
                        b.setIcon("pencil").onClick(() => {
                            const modal = new PartyModal(this.plugin, party);
                            modal.open();
                            modal.onClose = () => {
                                if (modal.canceled) return;
                                if (
                                    !modal.party.name ||
                                    !modal.party.name.length
                                )
                                    return;

                                this.plugin.data.parties.splice(
                                    this.plugin.data.parties.indexOf(party),
                                    1,
                                    modal.party
                                );
                                if (
                                    this.plugin.data.parties.filter(
                                        (s) => s.name == modal.party.name
                                    ).length > 1
                                ) {
                                    if (
                                        this.plugin.data.parties.filter(
                                            (status) =>
                                                status.name == modal.party.name
                                        )
                                    ) {
                                        const map = new Map(
                                            this.plugin.data.parties.map(
                                                (c) => [c.name, c]
                                            )
                                        );
                                        map.set(modal.party.name, modal.party);
                                        this.plugin.data.parties = Array.from(
                                            map.values()
                                        );
                                    }
                                }

                                this.refreshAfterSave(
                                    this.plugin.saveSettings(),
                                    () => this._displayParties(additionalContainer),
                                    "Could not update the saved party."
                                );
                            };
                        });
                    })
                    .addExtraButton((b) => {
                        b.setIcon("trash").onClick(() => {
                            this.plugin.data.parties =
                                this.plugin.data.parties.filter(
                                    (p) => p.name != party.name
                                );
                            if (this.plugin.data.defaultParty == party.name) {
                                this.plugin.data.defaultParty =
                                    this.plugin.data.parties[0]?.name ?? null;
                            }
                            this.refreshAfterSave(
                                this.plugin.saveSettings(),
                                () => this._displayParties(additionalContainer),
                                "Could not save the party removal."
                            );
                        });
                    });
            }
        }
    }
    private _displayStatuses(additionalContainer: HTMLDetailsElement) {
        additionalContainer.empty();
        additionalContainer.ontoggle = () => {
            this.plugin.data.openState.status = additionalContainer.open;
        };
        this.addSectionSummary(additionalContainer, "Statuses");

        new Setting(additionalContainer)
            .setName("Unconscious Status")
            .setDesc(
                "Choose a different status to be used as the default Unconscious status."
            )
            .addDropdown((d) => {
                for (const status of this.plugin.data.statuses) {
                    d.addOption(status.id, status.name);
                }
                d.setValue(this.plugin.data.unconsciousId);
                d.onChange((id) => (this.plugin.data.unconsciousId = id));
            });
        const add = new Setting(additionalContainer)
            .setName("Add New Status")
            .setDesc("These statuses will be available to apply to creatures.")
            .addButton((button: ButtonComponent): ButtonComponent => {
                let b = button
                    .setTooltip("Add Status")
                    .setButtonText("+")
                    .onClick(() => {
                        const modal = new StatusModal(this.plugin);
                        modal.onClose = () => {
                            if (modal.canceled) return;
                            if (!modal.status.name) return;
                            if (
                                this.plugin.data.statuses.filter(
                                    (status) => status.name == modal.status.name
                                )
                            ) {
                                const map = new Map(
                                    [...this.plugin.data.statuses].map((c) => [
                                        c.name,
                                        c
                                    ])
                                );
                                map.set(modal.status.name, modal.status);
                                this.plugin.data.statuses = Array.from(
                                    map.values()
                                );
                            } else {
                                this.plugin.data.statuses.push(modal.status);
                            }
                            this.refreshAfterSave(
                                this.plugin.saveSettings(),
                                () => this._displayStatuses(additionalContainer),
                                "Could not update the saved status."
                            );
                        };
                        modal.open();
                    });

                return b;
            });
        if (!Conditions.every((c) => this.plugin.data.statuses.includes(c))) {
            add.addExtraButton((b) =>
                b
                    .setIcon("reset")
                    .setTooltip("Re-add Default Statuses")
                    .onClick(() => {
                        this.plugin.data.statuses = Array.from(
                            new Map(
                                [
                                    ...this.plugin.data.statuses,
                                    ...Conditions
                                ].map((c) => [c.name, c])
                            ).values()
                        );
                        this.refreshAfterSave(
                            this.plugin.saveSettings(),
                            () => this._displayStatuses(additionalContainer),
                            "Could not restore the default statuses."
                        );
                    })
            );
        }
        const additional = additionalContainer.createDiv("additional");
        for (const status of this.plugin.data.statuses) {
            new Setting(additional)
                .setName(
                    createFragment((e) => {
                        const div = e.createDiv("status-name-container");
                        div.createSpan({ text: status.name });

                        div.createDiv("status-metadata-container");
                        if (status.resetOnRound) {
                            setIcon(
                                div.createDiv({
                                    attr: {
                                        "aria-label": "Reset Each Round"
                                    }
                                }),
                                "timer-reset"
                            );
                        }
                        if (status.hasAmount) {
                            setIcon(
                                div.createDiv({
                                    attr: {
                                        "aria-label": "Has Amount"
                                    }
                                }),
                                "hash"
                            );
                        }
                    })
                )
                .setDesc(status.description ?? "")
                .addExtraButton((b) =>
                    b.setIcon("pencil").onClick(() => {
                        const modal = new StatusModal(this.plugin, status);
                        modal.onClose = () => {
                            if (modal.canceled) return;
                            if (!modal.status.name) return;
                            this.plugin.data.statuses.splice(
                                this.plugin.data.statuses.indexOf(status),
                                1,
                                modal.status
                            );
                            if (
                                this.plugin.data.statuses.filter(
                                    (s) => s.name == modal.status.name
                                ).length > 1
                            ) {
                                if (
                                    this.plugin.data.statuses.filter(
                                        (status) =>
                                            status.name == modal.status.name
                                    )
                                ) {
                                    const map = new Map(
                                        this.plugin.data.statuses.map((c) => [
                                            c.name,
                                            c
                                        ])
                                    );
                                    map.set(modal.status.name, modal.status);
                                    this.plugin.data.statuses = Array.from(
                                        map.values()
                                    );
                                }
                            }
                            this.refreshAfterSave(
                                this.plugin.saveSettings(),
                                () => this._displayStatuses(additionalContainer),
                                "Could not update the saved status."
                            );
                        };
                        modal.open();
                    })
                )
                .addExtraButton((b) =>
                    b.setIcon("trash").onClick(() => {
                        this.plugin.data.statuses =
                            this.plugin.data.statuses.filter(
                                (s) => s.name != status.name
                            );
                        if (this.plugin.data.unconsciousId == status.id) {
                            this.plugin.data.unconsciousId = "Unconscious";
                        }
                        this.refreshAfterSave(
                            this.plugin.saveSettings(),
                            () => this._displayStatuses(additionalContainer),
                            "Could not save the status removal."
                        );
                    })
                )
                .setClass("initiative-status-item");
        }
    }
    private _displayIntegrations(containerEl: HTMLDetailsElement) {
        containerEl.empty();
        containerEl.ontoggle = () => {
            this.plugin.data.openState.plugin = containerEl.open;
        };
        this.addSectionSummary(containerEl, "Plugin Integrations");
        this.stopWatchingBestiary?.();
        const sync = new Setting(containerEl)
            .setName("Sync Monsters from Fantasy Statblocks")
            .setDesc("Make creatures from Fantasy Statblocks available in the bestiary and new encounter lookups.");
        const help = sync.descEl.createDiv();
        help.appendText("Install and enable a supported version of ");
        help.createEl("a", {
            text: "Fantasy Statblocks",
            href: "obsidian://show-plugin?id=obsidian-5e-statblocks"
        });
        help.appendText(" to sync creatures.");

        const synced = new Setting(containerEl).setClass("initiative-synced");
        setIcon(synced.nameEl, "check-in-circle");
        synced.nameEl.createSpan({ text: "Synced" });

        sync.addToggle((toggle) => {
            toggle.onChange((enabled) => {
                this.plugin.data.sync = enabled;
                this.plugin.saveSettingsWithNotice();
            });
            this.stopWatchingBestiary = this.plugin.bestiaryCatalogue.subscribe(({ available, enabled, creatures }) => {
                toggle.setDisabled(!available).setValue(enabled);
                if (available) help.hide();
                else help.show();
                if (available && enabled) {
                    synced.setDesc(creatures.length === 1 ? "1 creature synced." : `${creatures.length} creatures synced.`);
                    synced.settingEl.show();
                } else synced.settingEl.hide();
            });
        });

        new Setting(containerEl)
            .setName("Initiative Formula")
            .setDesc(
                createFragment((e) => {
                    e.createSpan({
                        text: "Initiative formula to use when calculating initiative. Use "
                    });
                    e.createEl("code", { text: "%mod%" });
                    e.createSpan({
                        text: " alone to use the modifier as the total without rolling."
                    });
                    if (!this.plugin.canUseDiceRoller) {
                        e.createEl("br");
                        e.createEl("br");
                        e.createSpan({
                            attr: {
                                style: `color: var(--text-error);`
                            },
                            text: "Other custom formulas require the "
                        });
                        e.createEl("a", {
                            text: "Dice Roller",
                            href: "https://github.com/valentine195/obsidian-dice-roller",
                            cls: "external-link"
                        });
                        e.createSpan({
                            attr: {
                                style: `color: var(--text-error);`
                            },
                            text: " plugin. Otherwise the tracker rolls 1d20 plus the modifier."
                        });
                    }
                })
            )
            .addText((t) => {
                t.setValue(this.plugin.data.initiative);
                t.inputEl.onblur = () => {
                    const formula = t.getValue().trim();
                    if (formula === this.plugin.data.initiative) return;
                    this.plugin.data.initiative = formula;
                    this.plugin.saveSettingsWithNotice();
                    tracker.roll(this.plugin);
                };
            });
    }
}

class NewPlayerModal extends Modal {
    player: HomebrewCreature;
    saved: boolean;
    constructor(
        private plugin: InitiativeTracker,
        private original: HomebrewCreature = {}
    ) {
        super(plugin.app);
        this.player = { ...(original ?? {}) };
    }
    display(load?: boolean) {
        const { contentEl } = this;

        contentEl.addClass("initiative-tracker-add-player-modal");

        contentEl.empty();

        contentEl.createEl("h2", {
            text: this.original ? "Edit Player" : "New Player"
        });

        new Setting(contentEl)
            .setName("Link to Note")
            .setDesc("Link player to a note in your vault.")
            .addText((t) => {
                t.setValue(this.player.note ?? "");

                const files = this.app.vault.getFiles();
                const modal = new FileInputSuggest(this.app, t, files);
                modal.onSelect(({ item: file }) => {
                    if (!file) return;
                    this.player.note = file.basename;
                    this.player.path = file.path;
                    const frontmatter = this.app.metadataCache.getFileCache(file)?.frontmatter;
                    const details = readPlayerNoteFields(frontmatter ?? {});
                    this.player.name = details.name ?? file.basename;
                    this.player.ac = details.ac ?? this.player.ac;
                    this.player.hp = details.hp ?? this.player.hp;
                    this.player.level = details.level ?? this.player.level;
                    this.player.modifier = details.modifier ?? this.player.modifier;
                    this.player["statblock-link"] = details["statblock-link"];
                    this.display();
                });
            })
            .addExtraButton((button) => button
                .setIcon("unlink")
                .setTooltip("Unlink player note")
                .setDisabled(!this.player.path && !this.player.note)
                .onClick(() => {
                    unlinkPlayerNote(this.player);
                    this.display();
                })
            );

        let nameInput: InputValidate,
            hpInput: InputValidate,
            modInput: InputValidate;

        new Setting(contentEl)
            .setName("Name")
            .setDesc("Player name. Must be unique!")
            .addText((t) => {
                nameInput = {
                    input: t.inputEl,
                    validate: (i: HTMLInputElement) => {
                        let error = false;
                        if (
                            (!i.value.length && !load) ||
                            (this.plugin.players.has(i.value) &&
                                this.player.name != this.original.name)
                        ) {
                            i.addClass("has-error");
                            error = true;
                        }
                        return error;
                    }
                };
                t.setValue(this.player.name ?? "");
                t.onChange((v) => {
                    t.inputEl.removeClass("has-error");
                    this.player.name = v;
                });
            });
        new Setting(contentEl)
            .setName("Level")
            .setDesc("Player level.")
            .addText((t) => {
                t.setValue(`${this.player.level ?? ""}`);
                t.onChange((v) => {
                    t.inputEl.removeClass("has-error");
                    this.player.level = Number(v);
                });
            });
        new Setting(contentEl).setName("Max Hit Points").addText((t) => {
            hpInput = {
                input: t.inputEl,
                validate: (i: HTMLInputElement) => {
                    let error = false;
                    if (isNaN(Number(i.value))) {
                        i.addClass("has-error");
                        error = true;
                    }
                    return error;
                }
            };
            t.setValue(`${this.player.hp ?? ""}`);
            t.onChange((v) => {
                t.inputEl.removeClass("has-error");
                this.player.hp = Number(v);
            });
        });
        new Setting(contentEl).setName("Armor Class").addText((t) => {
            t.setValue(`${this.player.ac ?? ""}`);
            t.onChange((v) => {
                this.player.ac = v;
            });
        });
        new Setting(contentEl)
            .setName("Initiative Modifier")
            .setDesc("Enter a number or a list of modifiers such as [3, -1].")
            .addText((t) => {
                modInput = {
                    input: t.inputEl,
                    validate: (i) => {
                        const invalid = readPlayerModifier(i.value.trim() || "0") === undefined;
                        if (invalid) i.addClass("has-error");
                        return invalid;
                    }
                };
                t.setValue(this.player.modifier === undefined ? "" : JSON.stringify(this.player.modifier));
                t.onChange((v) => {
                    const modifier = readPlayerModifier(v.trim() || "0");
                    if (modifier !== undefined) {
                        this.player.modifier = modifier;
                        t.inputEl.removeClass("has-error");
                    }
                });
            });

        let footerEl = contentEl.createDiv();
        let footerButtons = new Setting(footerEl);
        footerButtons.addButton((b) => {
            b.setTooltip("Save")
                .setIcon("checkmark")
                .onClick(() => {
                    const error = this.validateInputs(
                        nameInput,
                        hpInput,
                        modInput
                    );
                    if (error) {
                        new Notice("Fix errors before saving.");
                        return;
                    }
                    this.saved = true;
                    this.close();
                });
            return b;
        });
        footerButtons.addExtraButton((b) => {
            b.setIcon("cross")
                .setTooltip("Cancel")
                .onClick(() => {
                    this.saved = false;
                    this.close();
                });
            return b;
        });

        this.validateInputs(nameInput, hpInput, modInput);
    }
    validateInputs(...inputs: InputValidate[]) {
        let error = false;
        for (let input of inputs) {
            if (input.validate(input.input)) {
                error = true;
            } else {
                input.input.removeClass("has-error");
            }
        }
        return error;
    }
    onOpen() {
        this.display(true);
    }
}

import { App, ButtonComponent, Modal } from "obsidian";
import { tracker } from "src/tracker/stores/tracker";
import { getId } from "src/utils/creature";

export async function confirmWithModal(
    app: App,
    text: string,
    buttons: { cta: string; secondary: string } = {
        cta: "Yes",
        secondary: "No"
    }
): Promise<boolean> {
    return new Promise((resolve) => {
        const modal = new ConfirmModal(app, text, buttons);
        modal.onClose = () => {
            resolve(modal.confirmed);
        };
        modal.open();
    });
}

export class ConfirmModal extends Modal {
    constructor(
        app: App,
        public text: string,
        public buttons: { cta: string; secondary: string }
    ) {
        super(app);
    }
    confirmed: boolean = false;
    display() {
        this.contentEl.empty();
        this.contentEl.addClass("confirm-modal");
        this.contentEl.createEl("p", {
            text: this.text
        });
        const buttonEl = this.contentEl.createDiv(
            "fantasy-calendar-confirm-buttons"
        );
        new ButtonComponent(buttonEl)
            .setButtonText(this.buttons.cta)
            .setCta()
            .onClick(() => {
                this.confirmed = true;
                this.close();
            });
        new ButtonComponent(buttonEl)
            .setButtonText(this.buttons.secondary)
            .onClick(() => {
                this.close();
            });
    }
    onOpen() {
        this.display();
    }
}
// Retain save-on-dismiss for existing users and make the save action discoverable.
function addEditorActions(modal: Modal & { canceled: boolean }, name: () => string) {
    const actions = modal.contentEl.createDiv("initiative-tracker-cancel");
    new ButtonComponent(actions).setButtonText("Cancel").onClick(() => {
        modal.canceled = true;
        modal.close();
    });
    new ButtonComponent(actions).setButtonText("Save").setCta().onClick(() => {
        if (!name()?.trim()) {
            new Notice("Enter a name before saving.");
            return;
        }
        modal.close();
    });
}

class StatusModal extends Modal {
    status: Condition = { name: null, description: null, id: getId() };
    canceled = false;
    editing: boolean = false;
    original: string;
    constructor(public plugin: InitiativeTracker, status?: Condition) {
        super(plugin.app);
        if (status) {
            this.editing = true;
            this.original = status.name;
            this.status = {
                ...status,
                id: status.id ?? getId()
            };
        }
    }
    warned = false;
    onOpen() {
        this.titleEl.setText(this.editing ? "Edit Status" : "New Status");
        this.contentEl.empty();
        const name = new Setting(this.contentEl)
            .setName("Name")
            .addText((t) => {
                t.setValue(this.status.name).onChange((v) => {
                    this.status.name = v;
                    if (
                        this.plugin.data.statuses.find(
                            (s) => s.name == this.status.name
                        ) &&
                        !this.warned &&
                        this.original != this.status.name
                    ) {
                        this.warned = true;
                        name.setDesc(
                            createFragment((e) => {
                                const container = e.createDiv(
                                    "initiative-tracker-warning"
                                );
                                setIcon(
                                    container,
                                    "triangle-alert"
                                );
                                container.createSpan({
                                    text: "A status by this name already exists and will be overwritten."
                                });
                            })
                        );
                    } else if (this.warned) {
                        this.warned = false;
                        name.setDesc("");
                    }
                });
            });
        new Setting(this.contentEl).setName("Description").addTextArea((t) => {
            t.setValue(this.status.description).onChange(
                (v) => (this.status.description = v)
            );
        });
        new Setting(this.contentEl)
            .setName("Remove Each Round")
            .setDesc(
                "This status will be removed from all creatures at the start of a new round."
            )
            .addToggle((t) =>
                t
                    .setValue(this.status.resetOnRound)
                    .onChange((v) => (this.status.resetOnRound = v))
            );
        new Setting(this.contentEl)
            .setName("Has Amount")
            .setDesc(
                "This status has an amount that can be increased or decreased during combat."
            )
            .addToggle((t) =>
                t.setValue(this.status.hasAmount).onChange((v) => {
                    this.status.hasAmount = v;
                    this.onOpen();
                })
            );
        if (this.status.hasAmount) {
            new Setting(this.contentEl)
                .setName("Starting Amount")
                .setDesc("The status will default to this amount when added.")
                .addText(
                    (t) =>
                        (t
                            .setValue(`${this.status.startingAmount}`)
                            .onChange((v) => {
                                this.status.amount =
                                    this.status.startingAmount = Number(v);
                            }).inputEl.type = "number")
                );
        }

        addEditorActions(this, () => this.status.name);
    }
}

class PartyModal extends Modal {
    party: Party = { name: null, players: [] };
    canceled = false;
    editing = false;
    warned = false;
    original: string;
    constructor(public plugin: InitiativeTracker, party?: Party) {
        super(plugin.app);
        if (party) {
            this.editing = true;
            this.original = party.name;
            this.party = {
                name: party.name,
                players: [...(party.players ?? [])]
            };
        }
    }
    onOpen(): void {
        this.titleEl.setText(
            this.editing ? `Edit ${this.party.name ?? "Party"}` : "New Party"
        );

        const name = new Setting(this.contentEl)
            .setName("Name")
            .addText((t) => {
                t.setValue(this.party.name).onChange((v) => {
                    this.party.name = v;
                    if (
                        this.plugin.data.parties.find(
                            (s) => s.name == this.party.name
                        ) &&
                        !this.warned &&
                        this.original != this.party.name
                    ) {
                        this.warned = true;
                        name.setDesc(
                            createFragment((e) => {
                                const container = e.createDiv(
                                    "initiative-tracker-warning"
                                );
                                setIcon(
                                    container,
                                    "triangle-alert"
                                );
                                container.createSpan({
                                    text: "A party by this name already exists and will be overwritten."
                                });
                            })
                        );
                    } else if (this.warned) {
                        this.warned = false;
                        name.setDesc("");
                    }
                });
            });

        const playersEl = this.contentEl.createDiv(
            "initiative-tracker-additional-container"
        );
        let playerText: TextComponent;
        new Setting(playersEl)
            .setName("Add Player to Party")
            .addText((t) => {
                playerText = t;
                const modal = new PlayerSuggestionModal(this.plugin.app, t, [
                    ...this.plugin.players.values()
                ]).onSelect(({ item }) => {
                    t.setValue(item.name);
                    modal.close();
                });
            })
            .addExtraButton((b) =>
                b.setIcon("plus-with-circle").onClick(() => {
                    if (!playerText.getValue() || !playerText.getValue().length)
                        return;
                    if (this.party.players.includes(playerText.getValue())) {
                        new Notice("That player is already in this party!");
                        return;
                    }
                    if (!this.plugin.players.has(playerText.getValue())) {
                        new Notice(
                            "That player doesn't exist! You should make them first."
                        );
                        return;
                    }
                    this.party.players.push(playerText.getValue());
                    this.displayPlayers(playersDisplayEl);
                    playerText.setValue("");
                })
            );
        const playersDisplayEl = playersEl.createDiv("additional");
        this.displayPlayers(playersDisplayEl);

        addEditorActions(this, () => this.party.name);
    }
    displayPlayers(containerEl: HTMLDivElement) {
        containerEl.empty();
        if (this.party.players.length) {
            for (const player of this.party.players) {
                new Setting(containerEl).setName(player).addExtraButton((b) => {
                    b.setIcon("trash").onClick(() => {
                        this.party.players.splice(
                            this.party.players.indexOf(player),
                            1
                        );
                        this.displayPlayers(containerEl);
                    });
                });
            }
        } else {
            containerEl
                .createDiv({
                    attr: {
                        style: "display: flex; justify-content: center; padding-bottom: 18px;"
                    }
                })
                .createSpan({
                    text: "Add a player to the party to see it here."
                });
        }
    }
}
