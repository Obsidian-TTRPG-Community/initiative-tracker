import { mount, unmount } from "svelte";
import { editorLivePreviewField, MarkdownRenderChild, parseYaml } from "obsidian";
import { syntaxTree } from "@codemirror/language";
import { Decoration, EditorView, ViewPlugin, WidgetType, type ViewUpdate } from "@codemirror/view";
import type InitiativeTracker from "../main";
import { EncounterParser } from "./index";
import EncounterLine from "./ui/EncounterLine.svelte";

class InlineEncounter extends MarkdownRenderChild {
    private line?: ReturnType<typeof mount>;
    constructor(target: HTMLElement, private source: string, private plugin: InitiativeTracker) {
        super(target);
    }
    onload() {
        const provider = this.plugin.canUseStatBlocks && window.FantasyStatblocks;
        if (provider && !provider.isResolved()) {
            this.containerEl.setText("Loading bestiary…");
            this.register(provider.onResolved(() => { void this.render(); }));
        } else void this.render();
    }
    private async render() {
        try {
            const creatures: unknown = parseYaml("[" + this.source.slice("encounter:".length).trim() + "]");
            const parsed = await new EncounterParser(this.plugin).parse({ creatures });
            if (!this.alive) return;
            this.containerEl.empty();
            if (!parsed?.creatures?.size) {
                this.containerEl.setText("No creatures found.");
                return;
            }
            this.line = mount(EncounterLine, { target: this.containerEl, props: { ...parsed, plugin: this.plugin } });
        } catch {
            if (this.alive) this.containerEl.setText("Could not read this encounter. Check the creature list.");
        }
    }
    private alive = true;
    onunload() {
        this.alive = false;
        if (this.line) void unmount(this.line);
    }
}

// Keep the detached widget in its editor or pop-out document.
function encounterTarget(doc: Document) {
    const target = createSpan({ cls: "initiative-tracker-encounter-line" });
    return target.ownerDocument === doc ? target : doc.adoptNode(target);
}

class EncounterWidget extends WidgetType {
    constructor(private source: string, private plugin: InitiativeTracker) { super(); }
    private static children = new WeakMap<HTMLElement, InlineEncounter>();
    eq(other: EncounterWidget) { return this.source === other.source; }
    toDOM(view: EditorView) {
        const target = encounterTarget(view.dom.ownerDocument);
        const child = new InlineEncounter(target, this.source, this.plugin);
        EncounterWidget.children.set(target, child);
        child.load();
        return target;
    }
    destroy(dom: HTMLElement) { EncounterWidget.children.get(dom)?.unload(); }
    ignoreEvent(event: Event) {
        return !!(event.target as Element)?.closest?.(".icons, .creature-name");
    }
}

export function registerInlineEncounters(plugin: InitiativeTracker) {
    // Dataview can replace a paragraph with an HTML copy during postprocessing.
    // Resolve the final code nodes after that pass so the buttons retain listeners.
    plugin.registerMarkdownPostProcessor((el, ctx) => {
        if (!el.textContent?.includes("encounter:")) return;
        const mount = () => {
            for (const code of Array.from(el.querySelectorAll("code"))) {
                const source = code.textContent ?? "";
                if (code.closest("pre") || !/^encounter:\s/.test(source)) continue;
                const target = encounterTarget(code.ownerDocument);
                code.replaceWith(target);
                ctx.addChild(new InlineEncounter(target, source, plugin));
            }
        };
        const win = el.ownerDocument.defaultView;
        if (win && plugin.app.plugins.enabledPlugins.has("dataview")) {
            const frame = win.requestAnimationFrame(mount);
            const owner = new MarkdownRenderChild(el);
            owner.register(() => win.cancelAnimationFrame(frame));
            ctx.addChild(owner);
        } else mount();
    }, 110);

    function decorate(view: EditorView) {
        const { state } = view;
        if (!state.field(editorLivePreviewField, false)) return Decoration.none;
        const ranges = [];
        for (const { from, to } of view.visibleRanges) {
            const text = state.sliceDoc(from, to);
            for (const match of text.matchAll(/`(encounter:[ \t][^`\n]+)`/g)) {
                const start = from + match.index;
                const end = start + match[0].length;
                if (state.selection.ranges.some(r => r.from <= end && r.to >= start)) continue;
                // Match Markdown inline code only. Leave fenced examples and escaped text intact.
                if (!syntaxTree(state).resolveInner(start + 2).name.includes("inline-code")) continue;
                const widget = new EncounterWidget(match[1], plugin);
                ranges.push(Decoration.replace({ widget }).range(start, end));
            }
        }
        return Decoration.set(ranges);
    }
    plugin.registerEditorExtension(ViewPlugin.fromClass(class {
        decorations;
        constructor(view: EditorView) { this.decorations = decorate(view); }
        update(update: ViewUpdate) {
            if (update.docChanged || update.viewportChanged || update.selectionSet ||
                syntaxTree(update.startState) !== syntaxTree(update.state) ||
                update.startState.field(editorLivePreviewField, false) !== update.state.field(editorLivePreviewField, false)) {
                this.decorations = decorate(update.view);
            }
        }
    }, { decorations: value => value.decorations }));
}
