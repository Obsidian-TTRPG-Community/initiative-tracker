// Host adapters only; the beta harness uses the real tracker, creatures, and UI.
export const Platform = { isMacOS: false, isMobile: false };
export function debounce<T extends unknown[]>(fn: (...args: T) => void, ms: number) {
    let timer: ReturnType<typeof setTimeout>;
    return (...args: T) => {
        clearTimeout(timer);
        timer = setTimeout(() => fn(...args), ms);
    };
}
export const setIcon = (node: HTMLElement, icon: string) => {
    node.dataset.icon = icon;
    const shape = icon === "check" ? '<path d="m5 12 4 4 10-10"/>' : '<path d="m6 6 12 12M6 18 18 6"/>';
    node.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">${shape}</svg>`;
};
export const addIcon = () => {};
export function prepareSimpleSearch(query: string) {
    const normalized = query.toLowerCase();
    return (text: string) => text.toLowerCase().includes(normalized) ? { matches: [] } : null;
}

HTMLElement.prototype.createSpan = function () {
    const span = this.ownerDocument.createElement("span");
    this.append(span);
    return span;
};
export function setTooltip(node: HTMLElement, text: string, options?: {classes?: string[]; delay?: number}) {
    node.setAttribute("aria-label", text);
    node.setAttribute("data-tooltip-classes", options?.classes?.join(" ") ?? "");
    node.setAttribute("data-tooltip-delay", String(options?.delay ?? 0));
}
// Model the host's delegated aria-label tooltips, including class styling. The
// production action calls Obsidian; positioning here is only a test-host adapter.
let shownTooltip: HTMLElement | undefined;
let tooltipTimer: ReturnType<typeof setTimeout>;
const hideTooltip = () => { clearTimeout(tooltipTimer); shownTooltip?.remove(); shownTooltip = undefined; };
document.addEventListener("mouseover", (event) => {
    hideTooltip();
    const target = (event.target as Element)?.closest<HTMLElement>("[aria-label]");
    const text = target?.getAttribute("aria-label");
    if (!text) return;
    tooltipTimer = setTimeout(() => {
        shownTooltip = document.createElement("div");
        shownTooltip.className = `tooltip ${target.dataset.tooltipClasses ?? ""}`;
        shownTooltip.setAttribute("role", "tooltip");
        shownTooltip.textContent = text;
        Object.assign(shownTooltip.style, {position:"fixed",zIndex:"9999",pointerEvents:"none",boxSizing:"border-box"});
        document.body.append(shownTooltip);
        const anchor = target.getBoundingClientRect(), bounds = shownTooltip.getBoundingClientRect();
        shownTooltip.style.left = `${Math.max(8,Math.min(anchor.left,innerWidth-bounds.width-8))}px`;
        shownTooltip.style.top = `${Math.max(8,Math.min(anchor.bottom+8,innerHeight-bounds.height-8))}px`;
    }, Number(target.dataset.tooltipDelay) || 0);
});
document.addEventListener("mouseout", hideTooltip);
Object.assign(HTMLElement.prototype, { setText(this: HTMLElement, text: string) { this.textContent = text; } });
Object.assign(window, { createFragment(build: (fragment: DocumentFragment) => void) {
    const fragment = document.createDocumentFragment();
    function host(node: Node) {
        function createEl(name: string, opts?: { text?: string }) {
            const child = document.createElement(name);
            child.textContent = opts?.text ?? "";
            host(child);
            return node.appendChild(child);
        }
        Object.assign(node, { createEl, createDiv: () => createEl("div"),
            createSpan: (opts: { text?: string }) => createEl("span", opts) });
    }
    host(fragment);
    build(fragment);
    return fragment;
} });
export class Scope {
    private keys = new Map<string, (event: KeyboardEvent) => unknown>();
    constructor(private parent?: Scope) {}
    register(_modifiers: string[], key: string, handler: (event: KeyboardEvent) => unknown) {
        this.keys.set(key, handler);
    }
    handleKey(event: KeyboardEvent): unknown {
        const handler = this.keys.get(event.key);
        return handler ? handler(event) : this.parent?.handleKey(event);
    }
}
export class Events { on() {} off() {} trigger() {} }
export class TFile {}
export class EditorSuggest<T> {
    constructor(_app: unknown) {}
}
export class MarkdownRenderChild {}
export class Notice { constructor(message: string) { console.info(message); } }
export const parseYaml = (source: string) => {
    // JSON provides the mapping and list fixtures needed by the editor test.
    if (!source.trim()) return null;
    try { return JSON.parse(source); } catch { return {}; }
};
export const stringifyYaml = (value: unknown) => JSON.stringify(value, null, 2);
export class Modal {
    containerEl = document.createElement("div");
    titleEl = Object.assign(document.createElement("h2"), { setText(text: string) { this.textContent = text; } });
    contentEl = document.createElement("div");
    constructor(_app: unknown) { this.containerEl.setAttribute("role", "dialog"); this.containerEl.append(this.titleEl, this.contentEl); }
    onOpen() {}
    onClose() {}
    open() { document.body.append(this.containerEl); this.onOpen(); }
    close() { this.onClose(); this.containerEl.remove(); }
}
export class Setting {
    settingEl: HTMLDivElement;
    constructor(node: HTMLElement) { this.settingEl = document.createElement("div"); node.append(this.settingEl); }
    setName(name: string | DocumentFragment) { const label = document.createElement("span"); label.append(name); this.settingEl.append(label); return this; }
    setDesc(value: string | DocumentFragment) { this.settingEl.dataset.description = typeof value === "string" ? value : value.textContent; return this; }
    addToggle(cb: (item: ToggleComponent) => void) { cb(new ToggleComponent(this.settingEl)); return this; }
    addDropdown(cb: (item: DropdownComponent) => void) { cb(new DropdownComponent(this.settingEl)); return this; }
    addExtraButton(cb: (item: ExtraButtonComponent) => void) { cb(new ExtraButtonComponent(this.settingEl)); return this; }
    addText(callback: (text: any) => void) {
        const text = new TextComponent(this.settingEl);
        callback(Object.assign(text, { setPlaceholder(value: string) { text.inputEl.placeholder = value; return this; } })); return this;
    }
    addButton(callback: (button: any) => void) {
        const button = new ExtraButtonComponent(this.settingEl);
        callback(Object.assign(button, { setButtonText(value: string) { button.extraSettingsEl.textContent = value; return this; } })); return this;
    }
}
export class Menu {
    items: any[] = [];
    addItem(callback: (item: any) => void) {
        const item: any = { setIcon() { return this; }, setTitle(title: string) { this.title = title; return this; },
            onClick(action: () => void) { this.action = action; return this; } };
        callback(item); this.items.push(item); return this;
    }
    addSeparator() { return this; }
    showAtPosition() { (window as any).lastMenu = this.items; }
    showAtMouseEvent() { (window as any).lastMenu = this.items; }
}
export class ExtraButtonComponent {
    extraSettingsEl: HTMLButtonElement;
    constructor(node: HTMLElement) { this.extraSettingsEl = node.ownerDocument.createElement("button"); node.append(this.extraSettingsEl); }
    setIcon(icon: string) { setIcon(this.extraSettingsEl, icon); return this; }
    setTooltip(text: string, options?: {classes?: string[]}) { setTooltip(this.extraSettingsEl, text, options); return this; }
    setDisabled(disabled: boolean) { this.extraSettingsEl.disabled = disabled; return this; }
    onClick(callback: () => void) { this.extraSettingsEl.onclick = callback; return this; }
}
export class TextComponent {
    inputEl: HTMLInputElement;
    constructor(node: HTMLElement) { this.inputEl = node.ownerDocument.createElement("input"); node.append(this.inputEl); }
    onChange(callback: (value: string) => void) { this.inputEl.oninput = () => callback(this.inputEl.value); return this; }
    setValue(value: string) { this.inputEl.value = value; return this; }
    setPlaceholder(value: string) { this.inputEl.placeholder = value; return this; }
}
export class ToggleComponent {
    input = document.createElement("input");
    constructor(node: HTMLElement) { this.input.type = "checkbox"; node.append(this.input); }
    setValue(value: boolean) { this.input.checked = value; return this; }
    onChange(cb: (value: boolean) => void) { this.input.onchange = () => cb(this.input.checked); return this; }
}
export class DropdownComponent {
    select = document.createElement("select");
    constructor(node: HTMLElement) { node.append(this.select); }
    addOption(value: string, label: string) { this.select.add(new Option(label, value)); return this; }
    addOptions(options: Record<string, string>) {
        for (const [key, label] of Object.entries(options)) this.addOption(key, label);
        return this;
    }
    setValue(value: string) { this.select.value = value; return this; }
    onChange(cb: (value: string) => void) { this.select.onchange = () => cb(this.select.value); return this; }
}
export class ButtonComponent extends ExtraButtonComponent {
    setCta() { return this; }
    setButtonText(value: string) { this.extraSettingsEl.textContent = value; return this; }
}
export const normalizePath = (path: string) => path;
