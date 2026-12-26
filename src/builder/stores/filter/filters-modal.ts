import { mount, unmount } from "svelte";
import { Modal, type App } from "obsidian";

import { copy } from "fast-copy";
import Filters from "./Container.svelte";
import EditFilter from "./EditFilter.svelte";
import type { BuiltFilterStore, Filter, FilterLayout } from "./filter";

export class FiltersModal extends Modal {
    private ui: ReturnType<typeof mount>;
    constructor(app: App, private filterStore: BuiltFilterStore, private save: BuiltFilterStore["applyDraft"]) {
        super(app);
    }
    onOpen() {
        this.titleEl.setText("Edit Filters");
        this.ui = mount(Filters, {
            target: this.contentEl,
            props: {
                filterStore: this.filterStore,
                ownerApp: this.app,
                onSave: (value: FilterLayout) => {
                    this.save(value, this.filterStore.filterMap);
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

export class EditFilterModal extends Modal {
    private ui: ReturnType<typeof mount>;
    canceled = true;
    filter: Filter;
    constructor(app: App, public original: Filter) {
        super(app);
        this.filter = copy(original);
    }
    onOpen(): void {
        this.titleEl.setText("Edit Filter");
        this.ui = mount(EditFilter, {
            target: this.contentEl,
            props: {
                filter: this.filter,
                original: this.original,
                onUpdate: (filter: Filter) => { this.filter = filter; },
                onSave: () => {
                    this.canceled = false;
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
