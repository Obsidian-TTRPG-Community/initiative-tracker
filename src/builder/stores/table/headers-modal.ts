import { Modal, type App } from "obsidian";

import Headers from "./Headers.svelte";
import type { TableHeaderState } from "src/builder/builder.types";
import copy from "fast-copy";

export class HeadersModal extends Modal {
    private ui: Headers;
    constructor(app: App, public headers: TableHeaderState[], private save: (headers: TableHeaderState[]) => void) {
        super(app);
    }
    onOpen() {
        this.titleEl.setText("Edit Headers");
        this.ui = new Headers({
            target: this.contentEl,
            props: {
                headers: copy(this.headers),
                ownerApp: this.app
            }
        });
        this.ui.$on("save", (evt: CustomEvent<TableHeaderState[]>) => {
            this.save(copy(evt.detail));
            this.close();
        });
        this.ui.$on("cancel", () => this.close());
    }
    onClose() {
        this.ui?.$destroy();
    }
}
