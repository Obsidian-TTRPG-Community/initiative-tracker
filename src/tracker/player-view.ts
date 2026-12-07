import { ItemView, WorkspaceLeaf } from "obsidian";
import type InitiativeTracker from "src/main";
import { PLAYER_VIEW_ICON, PLAYER_VIEW_VIEW } from "../utils";

import App from "./player/PlayerView.svelte";

export default class PlayerView extends ItemView {
    _app: App;
    getDisplayText(): string {
        return "Player View";
    }
    getViewType(): string {
        return PLAYER_VIEW_VIEW;
    }
    getIcon(): string {
        return PLAYER_VIEW_ICON;
    }
    constructor(public leaf: WorkspaceLeaf, public plugin: InitiativeTracker) {
        super(leaf);
    }
    async onOpen() {
        this._app = new App({
            target: this.contentEl,
            props: {}
        });
    }
    async onClose() {
        this._app?.$destroy();
    }
}
