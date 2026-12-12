import { Modal, type App } from "obsidian";

import copy from "fast-copy";
import Filters from "./Container.svelte";
import EditFilter from "./EditFilter.svelte";
import type { BuiltFilterStore, Filter, FilterLayout } from "./filter";

export class FiltersModal extends Modal {
    private ui: Filters;
    constructor(app: App, private filterStore: BuiltFilterStore, private save: BuiltFilterStore["applyDraft"]) {
        super(app);
    }
    onOpen() {
        this.titleEl.setText("Edit Filters");
        this.ui = new Filters({
            target: this.contentEl,
            props: {
                filterStore: this.filterStore,
                ownerApp: this.app
            }
        });
        this.ui.$on("save", (evt: CustomEvent<FilterLayout>) => {
            this.save(evt.detail, this.filterStore.filterMap);
            this.close();
        });
        this.ui.$on("cancel", () => this.close());
    }
    onClose() {
        this.ui?.$destroy();
    }
}

export class EditFilterModal extends Modal {
    canceled = true;
    filter: Filter;
    constructor(app: App, public original: Filter) {
        super(app);
        this.filter = copy(original);
    }
    onOpen(): void {
        this.titleEl.setText("Edit Filter");
        const ui = new EditFilter({
            target: this.contentEl,
            props: {
                filter: this.filter,
                original: this.original
            }
        });

        ui.$on("update", (evt: CustomEvent<Filter>) => {
            this.filter = evt.detail;
        });
        ui.$on("save", () => {
            this.canceled = false;
            this.close();
        });
        ui.$on("cancel", () => {
            this.canceled = true;
            this.close();
        });
    }
}
