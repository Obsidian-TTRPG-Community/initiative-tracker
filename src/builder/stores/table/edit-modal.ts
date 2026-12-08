import { type TableHeaderState, SortFunctions } from "src/builder/builder.types";
import { Modal, Setting } from "obsidian";

export class EditModal extends Modal {
    public header: TableHeaderState;
    public editing: boolean;
    public canceled = true;

    onOpen() {
        this.titleEl.setText(this.editing ? "Edit column" : "Add column");

        const save = () => {
            this.header.text = this.header.text.trim();
            this.header.field = this.header.field.trim();
            if (!this.header.text || !this.header.field) return;
            this.canceled = false;
            this.close();
        };
        new Setting(this.contentEl).setName("Display name").addText((field) => {
            field.setValue(this.header.text).onChange((value) => {
                this.header.text = value;
            });
            field.inputEl.setAttribute("aria-label", "Display name");
        });
        new Setting(this.contentEl).setName("Linked property").addText((field) => {
            field.setValue(this.header.field).onChange((value) => {
                this.header.field = value;
            });
            field.inputEl.setAttribute("aria-label", "Linked property");
        });
        new Setting(this.contentEl)
            .setName("Sort as")
            .setDesc("Numbers also accept fractions such as 1/4.")
            .addDropdown((dropdown) => {
                dropdown.addOption(String(SortFunctions.LOCAL_COMPARE), "Text");
                dropdown.addOption(String(SortFunctions.CONVERT_FRACTION), "Number or fraction");
                dropdown.setValue(this.header.type === SortFunctions.CONVERT_FRACTION
                    ? String(SortFunctions.CONVERT_FRACTION)
                    : String(SortFunctions.LOCAL_COMPARE));
                dropdown.onChange((value) => {
                    this.header.type = Number(value);
                });
                dropdown.selectEl.setAttribute("aria-label", "Sort as");
            });

        if (typeof this.header.func === "string" || this.header.type === SortFunctions.LEGACY_CUSTOM) {
            new Setting(this.contentEl)
                .setName("Saved sort script")
                .setDesc("Kept for reference. Legacy columns sort by the linked property's text until you choose another sort order.");
            this.contentEl.createEl("textarea", {
                cls: "initiative-tracker-saved-sort",
                attr: { readonly: "", "aria-label": "Saved sort script" }
            }).value = this.header.func ?? "";
        }

        new Setting(this.contentEl)
            .addButton((button) => button.setButtonText("Cancel").onClick(() => this.close()))
            .addButton((button) => button.setButtonText("Save column").setCta().onClick(save));
    }
}
