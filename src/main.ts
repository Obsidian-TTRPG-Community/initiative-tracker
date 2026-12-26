import {
    type FrontMatterCache,
    Notice,
    type Component,
    Plugin,
    TFile,
    WorkspaceLeaf
} from "obsidian";

import {
    BUILDER_ICON,
    BUILDER_VIEW,
    Conditions,
    CREATURE_TRACKER_VIEW,
    DEFAULT_SETTINGS,
    INITIATIVE_TRACKER_VIEW
} from "./utils";

import { PLAYER_VIEW_VIEW } from "./utils/constants";
import type { InitiativeTrackerData } from "./settings/settings.types";
import { SyncedSettings } from "./settings/synced-settings";
import { readPlayerNoteFields, unlinkPlayerNote } from "./settings/player-note";
import type { BuilderState } from "./builder/builder.types";
import { recoverBattle, validateEncounterState, type InitiativeViewState } from "./tracker/view.types";
import Logger from "./logger/logger";
import type { HomebrewCreature } from "./types/creatures";
import type { SRDMonster } from "./types/creatures";
import InitiativeTrackerSettings from "./settings/settings";
import { EncounterBlock } from "./encounter";
import { registerInlineEncounters } from "./encounter/inline";
import { Creature, getId, playerIdentity } from "./utils/creature";
import TrackerView, { CreatureView } from "./tracker/view";
import { CombatView, COMBAT_VIEW } from "./tracker/combat-view";
import { CombatSession } from "./tracker/stores/combat";
import BuilderView from "./builder/view";
import PlayerView from "./tracker/player-view";
import { tracker } from "./tracker/stores/tracker";
import { combatNote, combatPortrait, mountCombatantDetails } from "./tracker/combatant-details";
import { EncounterSuggester } from "./encounter/editor-suggestor";
import { API } from "./api/api";

import "@javalent/fantasy-statblocks";
import type { DiceRollerStack } from "./types/dice-roller";
import { get, readable } from "svelte/store";

type BestiaryCatalogue = {
    available: boolean;
    enabled: boolean;
    indexing: boolean;
    creatures: SRDMonster[];
};

export default class InitiativeTracker extends Plugin {
    api = new API(this);
    public data: InitiativeTrackerData;
    public tracker = tracker;
    playerCreatures: Map<string, Creature> = new Map();
    private lastCombatantLeaf: WorkspaceLeaf | null = null;
    private creatingTrackerLeaf: Promise<WorkspaceLeaf> | undefined;
    private pendingEncounterStarts = 0;
    private syncedSettings: SyncedSettings;
    watchers: Map<TFile, HomebrewCreature> = new Map();
    getRoller(str: string): DiceRollerStack | null | undefined {
        if (!this.canUseDiceRoller) return;
        return window.DiceRoller?.getRoller?.(str, "statblock");
    }
    get canUseDiceRoller() {
        if (window.DiceRoller != null) {
            if (typeof window.DiceRoller.getRoller !== "function") {
                new Notice(
                    "Please update Dice Roller to the latest version to use with Initiative Tracker."
                );
            } else {
                return true;
            }
        }
        return false;
    }

    getInitiativeValue(modifier: number | number[] = 0): number {
        const bonus = typeof modifier === "number" ? modifier : modifier.reduce((sum, part) => sum + part, 0);
        const formula = this.data.initiative?.trim();
        if (formula === "%mod%") return bonus;
        const defaultIfNoResult = Math.floor(Math.random() * 20) + 1 + bonus;
        if (!this.canUseDiceRoller) {
            return defaultIfNoResult;
        }
        let dice = this.data.initiative;
        if (typeof modifier == "number") {
            dice = dice.replace(/%mod\d?%/g, `${modifier}`);
        } else {
            dice = dice.replace(/%mod%/g, `${bonus}`);
            for (let i = 0; i < modifier.length; i++) {
                dice = dice.replaceAll(`%mod${i + 1}%`, `${modifier[i]}`);
            }
        }
        // Dice Roller cannot evaluate a standalone negative literal after substitution.
        if (/^[+-]?\d+(?:\.\d+)?$/.test(dice.trim()) && Number.isFinite(Number(dice))) return Number(dice);
        const roller = this.getRoller(dice);
        const initiative = roller?.rollSync() ?? defaultIfNoResult;
        if (isNaN(initiative)) return defaultIfNoResult;
        return initiative;
    }

    getPlayerByName(name: string) {
        const player = this.players.get(name);
        return Creature.from({ ...player?.creature, ...player, name, player: true });
    }
    getPlayerNamesForParty(party: string): string[] {
        return this.data.parties?.find((p) => p.name === party)?.players ?? [];
    }
    getPlayersForParty(party: string) {
        const names = new Map<string, string>();
        for (const name of this.getPlayerNamesForParty(party)) names.set(playerIdentity({ name }), name);
        return [...names.values()].map((name) => this.getPlayerByName(name));
    }

    get canUseStatBlocks(): boolean {
        if (this.app.plugins.enabledPlugins.has("obsidian-5e-statblocks")) {
            return (window["FantasyStatblocks"]?.getVersion()?.major ?? 0) >= 4;
        }
        return false;
    }
    get statblockVersion() {
        return window.FantasyStatblocks?.getVersion() ?? { major: 0 };
    }
    private get canSyncBestiary() {
        return this.data.sync && this.canUseStatBlocks;
    }
    get statblock_creatures() {
        if (!this.canUseStatBlocks) return [];
        return window.FantasyStatblocks.getBestiaryCreatures() as SRDMonster[];
    }
    get bestiary() {
        if (!this.canSyncBestiary) return [];
        return this.statblock_creatures.filter(
            (p) => !p.player && p.bestiary !== false
        );
    }

    get indexingSyncedBestiary() {
        return this.canSyncBestiary && !window.FantasyStatblocks.isResolved();
    }

    readonly bestiaryCatalogue = readable<BestiaryCatalogue>(
        { available: false, enabled: false, indexing: false, creatures: [] },
        (set) => {
            let last: BestiaryCatalogue;
            const refresh = () => {
                const available = this.canUseStatBlocks;
                const enabled = this.data.sync;
                const indexing = this.indexingSyncedBestiary;
                const creatures = this.bestiary;
                if (last?.available === available && last.enabled === enabled &&
                    last.indexing === indexing && last.creatures.length === creatures.length &&
                    creatures.every((creature, index) => creature === last.creatures[index])) return;
                last = { available, enabled, indexing, creatures };
                set(last);
            };
            const stopSettings = tracker.data.subscribe(refresh);
            // Fantasy Statblocks' update callback is one-shot in some supported versions.
            // Check only while the Builder or Settings is observing the catalogue.
            const interval = window.setInterval(refresh, 500);
            return () => {
                stopSettings();
                window.clearInterval(interval);
            };
        }
    );

    async saveEncounter(name: string, encounter: InitiativeViewState, overwrite = false): Promise<boolean> {
        let accepted = false;
        await this.syncedSettings.reconcile(true, (data) => {
            if (!overwrite && Object.hasOwn(data.encounters, name)) return;
            accepted = true;
            return { encounters: { ...data.encounters, [name]: encounter } };
        });
        return accepted;
    }

    async removeEncounter(name: string) {
        await this.syncedSettings.reconcile(true, (data) => {
            if (!Object.hasOwn(data.encounters, name)) return;
            const encounters = { ...data.encounters };
            delete encounters[name];
            return { encounters };
        });
    }

    async importBuilderSettings(builder: BuilderState) {
        await this.syncedSettings.reconcile(true, () => ({ builder }));
    }

    registerCommand(encounter: string) {
        this.addCommand({
            id: `start-${encounter}`,
            name: `Start ${encounter}`,
            checkCallback: (checking) => {
                // checking if the command should appear in the Command Palette
                if (checking) {
                    // make sure the active view is a MarkdownView.
                    return Object.hasOwn(this.data.encounters, encounter);
                }
                if (Object.hasOwn(this.data.encounters, encounter)) {
                    void this.switchBattle(this.data.encounters[encounter], true);
                }
            }
        });
    }
    unregisterCommandsFor(encounter: string) {
        if (
            this.app.commands.findCommand(
                `${this.manifest.id}:start-${encounter}`
            )
        ) {
            delete this.app.commands.commands[
                `${this.manifest.id}:start-${encounter}`
            ];
        }
    }

    get bestiaryNames(): string[] {
        return this.canSyncBestiary ? window.FantasyStatblocks.getBestiaryNames() : [];
    }
    get view() {
        const leaves = this.app.workspace.getLeavesOfType(
            INITIATIVE_TRACKER_VIEW
        );
        const leaf = leaves?.length ? leaves[0] : null;
        if (leaf && leaf.view && leaf.view instanceof TrackerView)
            return leaf.view;
    }
    get combatant() {
        const leaves = this.app.workspace.getLeavesOfType(
            CREATURE_TRACKER_VIEW
        );
        const leaf = leaves?.length ? leaves[0] : null;
        if (leaf && leaf.view && leaf.view instanceof CreatureView)
            return leaf.view;
    }

    get defaultParty() {
        return this.data.parties.find((p) => p.name == this.data.defaultParty);
    }

    getBaseCreatureFromBestiary(name: string): SRDMonster {
        /** Check statblocks */
        try {
            if (
                this.canSyncBestiary &&
                window.FantasyStatblocks.hasCreature(name)
            ) {
                return window.FantasyStatblocks.getCreatureFromBestiary(
                    name
                ) as SRDMonster;
            }
        } catch (error) {
            console.warn("Initiative Tracker could not look up", name, "in Fantasy Statblocks.", error);
        }
        return null;
    }
    getCreatureFromBestiary(name: string) {
        let creature = this.getBaseCreatureFromBestiary(name);
        if (creature) return Creature.from(creature);
    }
    getCreatureFromBestiaryByDefinition(
        creature: SRDMonster | HomebrewCreature
    ): Creature {
        if (creature.player && this.playerCreatures.has(creature.name)) {
            return this.playerCreatures.get(creature.name);
        }
        return (
            this.getCreatureFromBestiary(creature.name) ??
            Creature.from(creature)
        );
    }
    get statblock_players() {
        return this.statblock_creatures
            .filter((p) => p.player)
            .map((p) => [p.name, Creature.from(p)] as [string, Creature]);
    }
    get players() {
        return new Map([
            ...this.playerCreatures.entries(),
            ...this.statblock_players
        ]);
    }

    async onload() {
        // On first trust, Obsidian may be replacing a restored placeholder
        // while the newly enabled plugin registers its view factory.
        const workspace = this.app.workspace;
        const hadRestoredTracker = workspace.getLeavesOfType(INITIATIVE_TRACKER_VIEW).length > 0;
        await this.loadSettings();

        this.setBuilderIcon();

        this.addSettingTab(new InitiativeTrackerSettings(this));
        this.register(this.combat.watch());
        this.registerView(COMBAT_VIEW, leaf => new CombatView(leaf, this));

        this.registerView(
            INITIATIVE_TRACKER_VIEW,
            (leaf: WorkspaceLeaf) => new TrackerView(leaf, this)
        );
        this.registerView(
            PLAYER_VIEW_VIEW,
            (leaf: WorkspaceLeaf) => new PlayerView(leaf, this)
        );
        this.registerView(
            CREATURE_TRACKER_VIEW,
            (leaf: WorkspaceLeaf) => new CreatureView(leaf, this)
        );
        this.registerView(
            BUILDER_VIEW,
            (leaf: WorkspaceLeaf) => new BuilderView(leaf, this)
        );

        this.registerHoverLinkSource(INITIATIVE_TRACKER_VIEW, {
            display: "Initiative Tracker",
            defaultMod: false
        });

        this.addCommands();
        this.addEvents();

        this.registerEditorSuggest(new EncounterSuggester(this));
        this.registerMarkdownCodeBlockProcessor("encounter", (src, el, ctx) => {
            if (
                this.canUseStatBlocks &&
                !window["FantasyStatblocks"].isResolved()
            ) {
                el.addClasses(["waiting-for-bestiary", "is-loading"]);
                const loading = el.createEl("p", {
                    text: "Waiting for Fantasy Statblocks Bestiary..."
                });
                const unload = window["FantasyStatblocks"].onResolved(() => {
                    el.removeClasses(["waiting-for-bestiary", "is-loading"]);
                    loading.detach();
                    const handler = new EncounterBlock(this, src, el);
                    ctx.addChild(handler);
                    unload();
                });
            } else {
                const handler = new EncounterBlock(this, src, el);
                ctx.addChild(handler);
            }
        });
        this.registerMarkdownCodeBlockProcessor(
            "encounter-table",
            (src, el, ctx) => {
                if (
                    this.canUseStatBlocks &&
                    !window["FantasyStatblocks"].isResolved()
                ) {
                    el.addClasses(["waiting-for-bestiary", "is-loading"]);
                    const loading = el.createEl("p", {
                        text: "Waiting for Fantasy Statblocks Bestiary..."
                    });
                    const unload = window["FantasyStatblocks"].onResolved(
                        () => {
                            el.removeClasses([
                                "waiting-for-bestiary",
                                "is-loading"
                            ]);
                            loading.detach();
                            const handler = new EncounterBlock(
                                this,
                                src,
                                el,
                                true
                            );
                            ctx.addChild(handler);
                            unload();
                        }
                    );
                } else {
                    const handler = new EncounterBlock(this, src, el, true);
                    ctx.addChild(handler);
                }
            }
        );

        registerInlineEncounters(this);

        this.playerCreatures = new Map(
            this.data.players.map((p) => [p.name, Creature.from(p)])
        );

        this.app.workspace.onLayoutReady(async () => {
            if (!hadRestoredTracker && this.data.showLeafOnStartup !== false) await this.addTrackerView();
            //Update players from < 7.2
            for (const player of this.data.players) {
                if (player.path) continue;
                if (!player.note) continue;
                const file = this.app.metadataCache.getFirstLinkpathDest(
                    player.note,
                    ""
                );
                if (
                    !file ||
                    !this.app.metadataCache.getFileCache(file)?.frontmatter
                ) {
                    new Notice(
                        `Initiative Tracker: There was an issue with the linked note for ${player.name}.\n\nPlease re-link it in settings.`
                    );
                    continue;
                }
            }
            this.registerEvent(
                this.app.metadataCache.on("changed", (file) => {
                    if (!(file instanceof TFile)) return;
                    const players = this.data.players.filter(
                        (p) => p.path == file.path
                    );
                    if (!players.length) return;
                    const frontmatter: FrontMatterCache =
                        this.app.metadataCache.getFileCache(file)?.frontmatter;
                    if (!frontmatter) return;
                    for (const player of players) {
                        const fields = readPlayerNoteFields(frontmatter);
                        if (fields.name && !this.renamePlayerReferences(player.name, fields.name)) continue;
                        Object.assign(player, fields, { name: fields.name ?? player.name });

                        this.playerCreatures.set(
                            player.name,
                            Creature.from(player)
                        );
                        if (this.sessionReady) {
                            const creature = tracker
                                .getOrderedCreatures()
                                .find((c) => c.player && c.name === player.name);
                            if (creature) {
                                creature.level = player.level;
                                creature["statblock-link"] = player["statblock-link"];
                                tracker.updateCreatures({
                                    creature,
                                    change: {
                                        set_max_hp: player.hp,
                                        ac: player.ac
                                    }
                                });
                            }
                        }
                    }
                    this.saveSettingsWithNotice();
                })
            );
            this.registerEvent(
                this.app.vault.on("rename", (file, old) => {
                    if (!(file instanceof TFile)) return;
                    const players = this.data.players.filter(
                        (p) => p.path == old
                    );
                    if (!players.length) return;
                    for (const player of players) {
                        const link = { path: file.path, note: file.basename };
                        Object.assign(player, link);
                        const stored = this.playerCreatures.get(player.name);
                        if (stored) Object.assign(stored, link);
                        // A restored turn can still carry the path from an earlier move.
                        const active = [...tracker.getOrderedCreatures(), ...(this.data.state?.creatures ?? [])];
                        for (const row of active) {
                            if (row.player && !row.builderPlaceholder && row.name === player.name) {
                                Object.assign(row, link);
                            }
                        }
                    }
                    this.saveSettingsWithNotice();
                })
            );
            this.registerEvent(
                this.app.vault.on("delete", (file) => {
                    if (!(file instanceof TFile)) return;
                    const players = this.data.players.filter(
                        (p) => p.path == file.path
                    );
                    if (!players.length) return;
                    for (const player of players) {
                        unlinkPlayerNote(player);
                        const stored = this.playerCreatures.get(player.name);
                        if (stored) unlinkPlayerNote(stored);
                        for (const creature of tracker.getOrderedCreatures()) {
                            if (creature.player && creature.name === player.name) unlinkPlayerNote(creature);
                        }
                    }
                    tracker.updateState();
                    this.saveSettingsWithNotice();
                })
            );
        });

    }

    addCommands() {
        this.addCommand({
            id: "open-combat",
            name: "Open GM combat tab",
            callback: () => this.showCombat()
        });
        this.addCommand({
            id: "open-tracker",
            name: "Open tracker",
            checkCallback: (checking) => {
                if (!this.view) {
                    if (!checking) {
                        this.revealTrackerView().catch((error: unknown) =>
                            this.reportFailure("Could not open Initiative Tracker.", error)
                        );
                    }
                    return true;
                }
            }
        });
        this.addCommand({
            id: "open-builder",
            name: "Open Encounter Builder",
            checkCallback: (checking) => {
                if (!this.builder) {
                    if (!checking) {
                        this.addBuilderView().catch((error: unknown) =>
                            this.reportFailure("Could not open Encounter Builder.", error)
                        );
                    }
                    return true;
                }
            }
        });

        this.addCommand({
            id: "toggle-encounter",
            name: "Toggle Encounter",
            checkCallback: (checking) => {
                if (this.hasTrackerView && (tracker.getState() || tracker.canNavigate())) {
                    if (!checking) {
                        tracker.toggleState();
                    }
                    return true;
                }
                return false;
            }
        });

        this.addCommand({
            id: "next-combatant",
            name: "Next Combatant",
            checkCallback: (checking) => {
                if (this.hasTrackerView && tracker.getState() && tracker.canNavigate()) {
                    if (!checking) {
                        tracker.goToNext();
                    }
                    return true;
                }
                return false;
            }
        });

        this.addCommand({
            id: "prev-combatant",
            name: "Previous Combatant",
            checkCallback: (checking) => {
                if (this.hasTrackerView && tracker.getState() && tracker.canNavigate()) {
                    if (!checking) {
                        tracker.goToPrevious();
                    }
                    return true;
                }
                return false;
            }
        });

        for (const encounter in this.data.encounters) {
            this.registerCommand(encounter);
        }
    }

    addEvents() {
        this.registerEvent(
            this.app.workspace.on(
                "initiative-tracker:should-save",
                () => this.saveSettingsWithNotice()
            )
        );
        this.registerEvent(
            this.app.workspace.on(
                "initiative-tracker:save-state",
                (state: InitiativeViewState) => {
                    this.data.state = state;
                    this.loadedRoster = state;
                    this.saveSettingsWithNotice();
                }
            )
        );
        this.registerEvent(
            this.app.workspace.on(
                "initiative-tracker:start-encounter",
                (homebrews: HomebrewCreature[]) => {
                    this.startEncounterFromCreatures(homebrews).catch((error: unknown) =>
                        this.reportFailure("Could not start the encounter. Check the creature list and retry.", error)
                    );
                }
            )
        );
    }

    private async startEncounterFromCreatures(homebrews: HomebrewCreature[]) {
        const creatures = homebrews.map((creature) => Creature.from(creature).toJSON());
        await this.startEncounter({ creatures, state: false, name: null, round: 1, logFile: null, roll: true });
    }

    get startingEncounter() {
        return this.pendingEncounterStarts > 0;
    }

    async startEncounter(state: InitiativeViewState, useSavedRoster = false) {
        this.pendingEncounterStarts++;
        try {
            // Reveal the existing GM destination before switching, including a
            // deferred tab that still needs to restore the previous battle.
            const combat = this.combatLeaf;
            if (combat) {
                await this.app.workspace.revealLeaf(combat);
                if (!(combat.view instanceof CombatView)) throw new Error("Combat view is unavailable");
                this.app.workspace.setActiveLeaf(combat, { focus: true });
            } else {
                await this.revealTrackerView();
            }
            await this.switchBattle(state, useSavedRoster);
        } catch (error) {
            this.reportFailure("Could not start the encounter. Check the creature list and retry.", error);
        } finally {
            this.pendingEncounterStarts--;
        }
    }

    onunload() {
        if (!this.syncedSettings) return;
        this.saveSettings()
            .then(() => this.app.workspace.trigger("initiative-tracker:unloaded"))
            .catch((error: unknown) => this.reportFailure("Could not save Initiative Tracker on close.", error));
    }

    private loadedRoster?: InitiativeViewState;
    readonly combat = new CombatSession();
    private sessionReady = false;
    private changingCombatView = false;

    get combatLeaf() {
        if (!get(this.combat.docked)) return this.app.workspace.getLeavesOfType(COMBAT_VIEW)[0];
    }

    get trackerInitialised() { return this.sessionReady; }

    private get hasTrackerView() {
        return !!this.view || this.app.workspace.getLeavesOfType(COMBAT_VIEW)
            .some(leaf => leaf.view instanceof CombatView);
    }

    // Either view can be restored first, including while the other leaf is deferred.
    initialiseTracker() {
        if (this.sessionReady) return;
        tracker.setData(this.data, this.app.workspace);
        if (!tracker.getLogger()) tracker.setLogger(new Logger(this));
        const saved = this.data.state;
        if (saved) {
            if (saved !== this.loadedRoster && !this.restoreBattle(saved, false)) return;
        } else {
            tracker.setParty(this.data.defaultParty, this);
            if (!this.startingEncounter) tracker.roll(this);
        }
        this.sessionReady = true;
    }

    async showCombat(dock = false) {
        if (this.changingCombatView) return;
        this.changingCombatView = true;
        const workspace = this.app.workspace;
        try {
            const existing = workspace.getLeavesOfType(COMBAT_VIEW)[0];
            if (dock) {
                await this.revealTrackerView();
                this.combat.docked.set(true);
                existing?.detach();
            } else {
                const leaf = existing ?? workspace.getLeaf("tab");
                if (!existing) await leaf.setViewState({ type: COMBAT_VIEW, active: true });
                await workspace.revealLeaf(leaf);
                this.combat.docked.set(false);
                if (this.view?.leaf.getRoot() === workspace.rightSplit) workspace.rightSplit.collapse();
            }
        } catch (error) {
            this.reportFailure("Could not switch combat views.", error);
        } finally {
            this.changingCombatView = false;
        }
    }

    // A deferred sidebar owns a leaf but has not mounted App.svelte. The public
    // API also needs the saved roster synchronously, without opening a pane.
    prepareTrackerAdd(): boolean {
        const saved = this.data.state;
        if (saved && this.loadedRoster === saved) return true;
        if (!saved && this.sessionReady) return true;
        if (!tracker.getLogger()) tracker.setLogger(new Logger(this));
        if (saved) return this.restoreBattle(saved, false);
        try {
            tracker.new(this, {
                creatures: this.getPlayersForParty(this.data.defaultParty).map(c => c.toJSON()),
                state: false, round: 1, name: null, logFile: null, roll: false, rollHP: false
            }, { useSavedRoster: true, persist: false });
            return true;
        } catch (error) {
            this.reportFailure("Could not prepare the tracker. No creatures were added.", error);
            return false;
        }
    }

    async addTrackerView(): Promise<WorkspaceLeaf> {
        const workspace = this.app.workspace;
        const existing = workspace.getLeavesOfType(INITIATIVE_TRACKER_VIEW)[0];
        if (existing) return existing;

        this.creatingTrackerLeaf ??= workspace.ensureSideLeaf(
            INITIATIVE_TRACKER_VIEW, "right", { active: false }
        ).finally(() => { this.creatingTrackerLeaf = undefined; });
        return this.creatingTrackerLeaf;
    }

    private async revealTrackerView() {
        const leaf = this.view?.leaf ?? await this.addTrackerView();
        await this.app.workspace.revealLeaf(leaf);
        if (!(leaf.view instanceof TrackerView)) {
            throw new Error("Initiative Tracker view is unavailable");
        }
    }
    get builder() {
        const leaves = this.app.workspace.getLeavesOfType(BUILDER_VIEW);
        const leaf = leaves.length ? leaves[0] : null;
        if (leaf && leaf.view && leaf.view instanceof BuilderView)
            return leaf.view;
    }
    async addBuilderView() {
        if (this.app.workspace.getLeavesOfType(BUILDER_VIEW)?.length) {
            return;
        }
        await this.app.workspace.getLeaf(true).setViewState({
            type: BUILDER_VIEW
        });
        if (this.builder) await this.app.workspace.revealLeaf(this.builder.leaf);
    }
    private renamePlayerReferences(previous: string, next: string): boolean {
        if (previous === next) return true;
        const key = playerIdentity({ name: next });
        const active = this.sessionReady ? tracker.getOrderedCreatures() : this.data.state?.creatures ?? [];
        if ([...this.players.keys(), ...active.filter(c => c.player).map(c => c.name)]
            .some(name => name !== previous && playerIdentity({ name }) === key)) {
            new Notice(`A player named ${next} already exists. Kept ${previous} unchanged.`);
            return false;
        }
        this.playerCreatures.delete(previous);
        for (const party of this.data.parties) {
            party.players = party.players.map(name => name === previous ? next : name);
        }
        // Named saves are historical snapshots. Only follow the rename in the current battle.
        for (const row of active) {
            if (row.player && row.name === previous) row.name = next;
        }
        return true;
    }

    async updatePlayer(existing: HomebrewCreature, player: HomebrewCreature) {
        if (!this.playerCreatures.has(existing.name)) {
            await this.savePlayer(player);
            return;
        }

        const creature = this.playerCreatures.get(existing.name);
        if (!this.renamePlayerReferences(existing.name, player.name)) return;
        creature.update(player);

        this.data.players.splice(
            this.data.players.indexOf(existing),
            1,
            player
        );

        this.playerCreatures.set(player.name, creature);

        if (this.sessionReady) {
            for (const combatant of tracker.getOrderedCreatures()) {
                if (!combatant.player || combatant.name !== player.name) continue;
                combatant.path = player.path;
                combatant.note = player.note;
                combatant.level = player.level;
                combatant["statblock-link"] = player["statblock-link"];
            }
            tracker.updateAndSave();
        }

        await this.saveSettings();
    }

    async savePlayer(player: HomebrewCreature) {
        this.data.players.push(player);
        this.playerCreatures.set(player.name, Creature.from(player));
        await this.saveSettings();
    }
    async savePlayers(...players: HomebrewCreature[]) {
        for (let monster of players) {
            this.data.players.push(monster);
            this.playerCreatures.set(monster.name, Creature.from(monster));
        }
        await this.saveSettings();
    }

    async deletePlayer(player: HomebrewCreature) {
        this.data.players = this.data.players.filter((p) => p != player);
        this.playerCreatures.delete(player.name);
        await this.saveSettings();
    }

    async loadSettings() {
        this.data = await this.readSettings() ?? { ...structuredClone(DEFAULT_SETTINGS), state: null };
        this.syncedSettings = new SyncedSettings(this.data, {
            current: () => this.data,
            read: () => this.readSettings(),
            apply: (data) => this.applySyncedSettings(data),
            write: (data) => this.saveData(data)
        });
        tracker.setData(this.data, this.app.workspace);
        if (this.data.statuses?.some((c) => !c.id)) {
            for (const condition of this.data.statuses) {
                condition.id =
                    condition.id ??
                    Conditions.find((c) => c.name == condition.name)?.id ??
                    getId();
            }
            await this.saveSettings();
        }

        this.data.version = this.manifest.version.split("-")[0]
            .split(".")
            .map((n) => Number(n));
    }

    private async readSettings(): Promise<InitiativeTrackerData | null> {
        const data: unknown = await this.loadData();
        if (data == null) return null;
        if (typeof data !== "object" || Array.isArray(data) ||
            ("players" in data && !Array.isArray(data.players)) ||
            ("parties" in data && !Array.isArray(data.parties)) ||
            ("encounters" in data && (data.encounters === null || typeof data.encounters !== "object" || Array.isArray(data.encounters)))) {
            throw new Error("Invalid Initiative Tracker settings file");
        }
        return { ...structuredClone(DEFAULT_SETTINGS), state: null, ...data };
    }

    private applySyncedSettings(data: InitiativeTrackerData) {
        const { state, players, encounters, builder } = this.data;
        Object.assign(this.data, data);
        if (builder?.sidebarIcon !== data.builder?.sidebarIcon) this.setBuilderIcon();
        if (players !== data.players) {
            this.playerCreatures = new Map(data.players.map((player) => [player.name, Creature.from(player)]));
        }
        if (encounters !== data.encounters) {
            for (const name of Object.keys(encounters)) {
                if (!Object.hasOwn(data.encounters, name)) this.unregisterCommandsFor(name);
            }
            for (const name of Object.keys(data.encounters)) {
                if (!Object.hasOwn(encounters, name)) this.registerCommand(name);
            }
        }
        tracker.setData(this.data, this.app.workspace);
        if (state !== data.state && data.state?.creatures && this.sessionReady) {
            this.restoreBattle(data.state, false);
        }
    }

    async onExternalSettingsChange() {
        try {
            await this.syncedSettings?.reconcile(false);
        } catch (error) {
            this.reportFailure("Could not refresh Initiative Tracker data. The current tracker was kept.", error);
        }
    }

    async saveSettings() {
        await this.syncedSettings.reconcile(true);
    }
    saveSettingsWithNotice(message = "Initiative Tracker could not save your changes. They are still open. Try again.") {
        this.saveSettings().catch((error: unknown) => this.reportFailure(message, error));
    }
    reportFailure(message: string, error: unknown) {
        console.error(message, error);
        new Notice(message);
    }

    private switchingBattle = false;

    // Only deliberate switches rotate recovery. A background restore must never
    // replace it, even when the tracker was deferred on startup.
    async switchBattle(state?: InitiativeViewState, useSavedRoster = false): Promise<boolean> {
        if (this.switchingBattle) return false;
        this.switchingBattle = true;
        try {
            if (state !== undefined) state = recoverBattle(state);
            if (state !== undefined || useSavedRoster) validateEncounterState(state);
            const current = () => this.sessionReady ? tracker.getEncounterState() : this.data.state;
            const battle = current();
            if (battle?.state) {
                try {
                    await this.syncedSettings.checkpointBattle(battle, current);
                } catch (error) {
                    this.reportFailure("Could not safely save Previous Battle. Your battle is still open. Try again.", error);
                    return false;
                }
            }
            tracker.new(this, state, { useSavedRoster });
            return true;
        } catch (error) {
            this.reportFailure("Could not switch encounters. Check the encounter and try again.", error);
            return false;
        } finally {
            this.switchingBattle = false;
        }
    }

    restoreBattle(state: InitiativeViewState, persist = true) {
        // Existing callers rely on an explicit restore surviving a restart.
        if (persist) {
            void this.switchBattle(state, true);
            return;
        }
        try {
            // A background restore keeps the saved HP even if rolling is enabled.
            tracker.new(this, { ...state, roll: false, rollHP: false }, { useSavedRoster: true, persist: false });
            this.loadedRoster = state;
            return true;
        } catch (error) {
            this.reportFailure("Could not restore the battle. The current tracker was kept.", error);
            return false;
        }
    }
    attachCombatantDetails(creature: Creature, target: HTMLElement, owner: Component = this) {
        return mountCombatantDetails(this, creature, target, owner);
    }

    combatNote(creature: Creature) { return combatNote(this, creature); }
    combatPortrait(creature: Creature) { return combatPortrait(this, creature); }

    async openCombatNote(creature: Creature) {
        const file = this.combatNote(creature);
        if (!file) return new Notice("This creature has no resolved source note.");
        const workspace = this.app.workspace;
        try {
            const leaf = workspace.getLeavesOfType("markdown").find(item => item.getViewState().state?.file === file.path);
            if (leaf) await workspace.revealLeaf(leaf);
            else await workspace.getLeaf("tab").openFile(file);
        } catch (error) {
            this.reportFailure("Could not open the creature note.", error);
        }
    }
    async openCombatant(creature: Creature, newLeaf: boolean = false) {
        if (!this.canUseStatBlocks) return;
        const workspace = this.app.workspace;
        const leaves = workspace.getLeavesOfType(CREATURE_TRACKER_VIEW);
        // On restart a collapsed sidebar can already own a deferred combatant.
        // Reveal the leaf before accessing its view, including on mobile.
        const existing = leaves.includes(this.lastCombatantLeaf) ? this.lastCombatantLeaf : leaves[0];
        const leaf = !newLeaf && existing ? existing : workspace.getRightLeaf(true);
        if (!leaf) return;
        if (leaf !== existing) await leaf.setViewState({ type: CREATURE_TRACKER_VIEW });
        this.lastCombatantLeaf = leaf;
        await workspace.revealLeaf(leaf);
        if (leaf.view instanceof CreatureView) await leaf.view.render(creature);
    }
    private _builderIcon: HTMLElement;
    setBuilderIcon() {
        if (this.data.builder?.sidebarIcon) {
            this._builderIcon ??= this.addRibbonIcon(
                BUILDER_ICON,
                "Initiative Tracker Encounter Builder",
                () => {
                    this.addBuilderView().catch((error: unknown) =>
                        this.reportFailure("Could not open Encounter Builder.", error)
                    );
                }
            );
        } else {
            this._builderIcon?.detach();
            this._builderIcon = undefined;
        }
    }
}
