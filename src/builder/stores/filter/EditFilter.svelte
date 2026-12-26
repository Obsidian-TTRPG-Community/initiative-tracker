<script lang="ts">
    import { untrack } from "svelte";
    import { fromAction } from "svelte/attachments";


    import {
        ExtraButtonComponent,
        Notice,
        Setting,
        TextComponent
    } from "obsidian";
    import { type Filter, FilterType } from "./filter";
    import { copy } from "fast-copy";

    import DraggableField from "./DraggableField.svelte";
    import { writable } from "svelte/store";

    interface Props {
        onCancel?: () => void;
        onSave?: (filter: Filter) => void;
        original: Filter;
    }

    let { onCancel, onSave, original }: Props = $props();
    let filter = $state(untrack(() => copy(original)));

    const reset = (node: HTMLElement) => {
        new Setting(node).setName("Reset").addExtraButton((b) => {
            b.setIcon("reset").onClick(() => {
                $field = "";
                filter = copy(original);
            });
        });
    };

    const type = (node: HTMLElement) => {
        new Setting(node).setName("Filter Type").addDropdown((d) => {
            d.addOption(`${FilterType.Range}`, "Range");
            d.addOption(`${FilterType.Options}`, "Options");
            d.addOption(`${FilterType.Search}`, "Search");
            d.setValue(`${filter.type}`).onChange((v) => {
                filter.type = Number(v);
                switch (filter.type) {
                    case FilterType.Range:
                        filter.options = [0, 0];
                        break;
                    case FilterType.Search:
                        filter.options = "";
                        break;
                    case FilterType.Options:
                        filter.options = [];
                        break;
                }
            });
        });
    };
    const text = (node: HTMLElement) => {
        new Setting(node).setName("Display Text").addText((t) => {
            t.setValue(filter.text).onChange((v) => (filter.text = v));
        });
    };
    let field = writable(""),
        addField: ExtraButtonComponent = $state();
    $effect.pre(() => {
        addField?.setDisabled(!$field?.length);
    });

    const fields = (node: HTMLElement) => {
        let input: TextComponent;
        new Setting(node)
            .setName("Fields")
            .addText((t) => {
                input = t.onChange((v) => ($field = v));
            })
            .addExtraButton(
                (b) =>
                    (addField = b.setIcon("plus-circle").onClick(() => {
                        if (filter.fields.includes($field)) {
                            new Notice(
                                createFragment((e) => {
                                    e.createSpan({ text: "The field " });
                                    e.createEl("code", { text: $field });
                                    e.createSpan(
                                        " has already been added to the options for this filter."
                                    );
                                })
                            );
                            return;
                        }
                        filter.fields = [...filter.fields, $field];
                        $field = "";
                        input.setValue($field);
                    }))
            );
    };
    const updateFields = (fields: string[]) => {
        filter.fields = fields;
    };
    const derive = (node: HTMLElement) => {
        if (filter.type == FilterType.Search) return;
        new Setting(node).setName("Derive Options").addToggle((t) => {
            t.setValue(filter.derive).onChange((v) => (filter.derive = v));
        });
    };
    const options = (node: HTMLElement) => {
        let input: TextComponent;
        new Setting(node).setName("Options")
            .addText(t => { input = t; })
            .addExtraButton(b => b.setIcon("plus-circle").onClick(() => {
                const value = input.inputEl.value.trim();
                if (!value || filter.type !== FilterType.Options || filter.options.some(v => String(v) === value)) return;
                filter.options = [...filter.options, value];
                input.setValue("");
            }));
    };
    const updateOptions = (fields: (string | number)[]) => {
        if (filter.type === FilterType.Options) filter.options = fields;
    };
    const range = (node: HTMLElement) => {
        if (filter.type != FilterType.Range) return;
        const range = filter;
        new Setting(node)
            .setName("Options")
            .addText(
                (t) =>
                    (t
                        .setValue(`${range.options[0]}`)
                        .onChange(
                            (v) => (range.options[0] = Number(v))
                        ).inputEl.type = "number")
            )
            .addText(
                (t) =>
                    (t
                        .setValue(`${range.options[1]}`)
                        .onChange(
                            (v) => (range.options[1] = Number(v))
                        ).inputEl.type = "number")
            );
    };
</script>

<div {@attach fromAction(reset)}></div>
{#key filter}
    <div {@attach fromAction(type)}></div>
    <div {@attach fromAction(text)}></div>
    <div {@attach fromAction(fields)}></div>
    <DraggableField
        fields={filter.fields}
        onUpdate={(evt) => updateFields(evt)}
    />
    {#key filter.type}
        <div {@attach fromAction(derive)}></div>
    {/key}
    {#if filter.type === FilterType.Options && filter.derive}
        <label><input type="checkbox" bind:checked={filter.contextual} />
            Limit choices to creatures matching the other filters</label>
    {/if}
    {#if !filter.derive}
        {#if filter.type == FilterType.Range}
            <div {@attach fromAction(range)}></div>
        {:else if filter.type == FilterType.Options}
            <div {@attach fromAction(options)}></div>
            <DraggableField
                fields={filter.options}
                onUpdate={(evt) => updateOptions(evt)}
            />
        {/if}
    {/if}
{/key}
<div class="cancel-button">
    <button type="button" onclick={() => onCancel?.()}>Cancel</button>
    <button type="button" class="mod-cta" onclick={() => onSave?.($state.snapshot(filter))}>Save filter</button>
</div>
