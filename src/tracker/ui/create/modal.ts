import { mount, unmount } from "svelte";
import { App, ButtonComponent, Modal } from "obsidian";
import type InitiativeTracker from "src/main";
import type { Creature } from "src/utils/creature";
import Creator from "./Creator.svelte";
import AddCombatant from "./AddCombatant.svelte";
export class AddCreatureModal extends Modal {
    private component: ReturnType<typeof mount>;
    onClose() { if (this.component) void unmount(this.component); }
    constructor(public plugin: InitiativeTracker, public creature?: Creature) {
        super(plugin.app);
    }
    onOpen() {
        this.containerEl.addClass("initiative-tracker-modal");
        const Component = this.creature ? Creator : AddCombatant;
        this.component = mount(Component, {
            target: this.contentEl,
            props: {
                plugin: this.plugin,
                onClose: () => this.close(),
                ...(this.creature
                    ? { creature: this.creature, isEditing: true }
                    : {})
            }
        });
    }
}

export async function confirmWithModal(
    app: App,
    text: string,
    buttons: { cta: string; secondary: string } = {
        cta: "Yes",
        secondary: "No"
    }
): Promise<boolean> {
    return new Promise((resolve, reject) => {
        try {
            const modal = new ConfirmModal(app, text, buttons);
            modal.onClose = () => {
                resolve(modal.confirmed);
            };
            modal.open();
        } catch (error) {
            reject(error instanceof Error ? error : new Error("Could not open the confirmation dialog."));
        }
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
        this.containerEl.addClass("initiative-tracker-modal");
        this.contentEl.empty();
        this.contentEl.addClass("confirm-modal");
        this.contentEl.createEl("p", {
            text: this.text
        });
        const buttonEl = this.contentEl.createDiv("confirm-buttons");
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
