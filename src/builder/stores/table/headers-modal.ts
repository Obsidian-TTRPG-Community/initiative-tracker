import { mount, unmount } from "svelte";
import { Modal, type App } from "obsidian";

import Headers from "./Headers.svelte";
import type { TableHeaderState } from "src/builder/builder.types";
import { copy } from "fast-copy";

export class HeadersModal extends Modal {
    private ui: ReturnType<typeof mount>;
    constructor(app: App, public headers: TableHeaderState[], private save: (headers: TableHeaderState[]) => void) {
        super(app);
    }
    onOpen() {
        this.titleEl.setText("Edit Headers");
        this.ui = mount(Headers, {
            target: this.contentEl,
            props: {
                headers: copy(this.headers),
                ownerApp: this.app,
                onSave: (value: TableHeaderState[]) => {
                    this.save(copy(value));
                    this.close();
                },
                onCancel: () => this.close()
            }
        });
    }
    onClose() {
        if (this.ui) void unmount(this.ui);
    }
}
