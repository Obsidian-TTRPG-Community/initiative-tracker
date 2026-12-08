import { ItemView, type ViewStateResult, WorkspaceLeaf } from "obsidian";
import type InitiativeTracker from "src/main";
import { BUILDER_ICON, BUILDER_VIEW } from "../utils";

import Builder from "./view/Builder.svelte";
import { encounter } from "./stores/encounter";
import { get } from "svelte/store";
import type { SRDMonster } from "src/types/creatures";
import { savePlayerSelection, type BuilderPlayerSelection } from "./stores/players";

interface BuilderContext {
    plugin: InitiativeTracker;
    playerCount: number;
}
declare module "svelte" {
    function setContext<T extends keyof BuilderContext>(
        key: T,
        context: BuilderContext[T]
    ): BuilderContext[T];
    function getContext<T extends keyof BuilderContext>(
        key: T
    ): BuilderContext[T];
}

export default class BuilderView extends ItemView {
    private stopSavingDraft: (() => void)[] = [];
    private stopWaitingForBestiary?: () => void;
    constructor(leaf: WorkspaceLeaf, public plugin: InitiativeTracker) {
        super(leaf);
    }
    getState(): Record<string, unknown> {
        return { encounter: [...get(encounter).entries()],
            name: get(encounter.name), partySelection: savePlayerSelection(get(encounter.players)) };
    }
    async setState(
        state: Record<string, unknown>,
        result: ViewStateResult
    ): Promise<void> {
        // Support both legacy array format and new object format
        const entries = (
            Array.isArray(state)
                ? state
                : state?.encounter
        ) as [SRDMonster, number][] | undefined;
        if (entries && Array.isArray(entries)) encounter.setMultiple(entries);
        if (typeof state?.name === "string") encounter.name.set(state.name);
        if (Array.isArray(state?.partySelection)) encounter.players.restore([], state.partySelection as BuilderPlayerSelection[]);
        await super.setState(state, result);
    }
    ui: Builder;
    async onOpen() {
        const saveDraft = () => this.app.workspace.requestSaveLayout();
        this.stopSavingDraft = [encounter.subscribe(saveDraft), encounter.name.subscribe(saveDraft), encounter.players.subscribe(saveDraft)];
        const mount = () => {
            this.ui = new Builder({
                target: this.contentEl,
                props: { plugin: this.plugin }
            });
        };
        if (!this.plugin.indexingSyncedBestiary) {
            mount();
            return;
        }

        this.contentEl.addClasses(["waiting-for-bestiary", "is-loading"]);
        const loading = this.contentEl.createEl("p", {
            text: "Waiting for Fantasy Statblocks Bestiary..."
        });
        this.stopWaitingForBestiary = this.plugin.bestiaryCatalogue.subscribe(() => {
            if (this.plugin.indexingSyncedBestiary) return;
            this.stopWaitingForBestiary?.();
            this.stopWaitingForBestiary = undefined;
            this.contentEl.removeClasses(["waiting-for-bestiary", "is-loading"]);
            loading.detach();
            mount();
        });
    }
    async onClose() {
        this.stopWaitingForBestiary?.();
        this.stopWaitingForBestiary = undefined;
        this.stopSavingDraft.forEach((stop) => stop());
        this.stopSavingDraft = [];
        this.ui?.$destroy();
        this.ui = undefined;
    }
    getDisplayText(): string {
        return "Encounter Builder";
    }
    getIcon(): string {
        return BUILDER_ICON;
    }
    getViewType(): string {
        return BUILDER_VIEW;
    }
}
