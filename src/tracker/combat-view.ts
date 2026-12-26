import { ItemView, type WorkspaceLeaf } from "obsidian";
import { mount, unmount } from "svelte";
import type InitiativeTracker from "src/main";
import Combat from "./ui/Combat.svelte";

export const COMBAT_VIEW = "initiative-tracker-combat";

export class CombatView extends ItemView {
    private ui?: ReturnType<typeof mount>;

    constructor(leaf: WorkspaceLeaf, private plugin: InitiativeTracker) {
        super(leaf);
    }

    getViewType() { return COMBAT_VIEW; }
    getDisplayText() { return "Combat"; }
    getIcon() { return "swords"; }

    async onOpen() {
        this.plugin.initialiseTracker();
        this.contentEl.addClass("it-combat-host");
        this.ui = mount(Combat, { target: this.contentEl, props: { plugin: this.plugin } });
    }

    async onClose() {
        if (this.ui) await unmount(this.ui);
        this.contentEl.removeClass("it-combat-host");
    }
}
