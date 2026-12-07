import { setTooltip, type TooltipOptions } from "obsidian";
import { getId } from "src/utils/creature";

export const tooltipOptions: TooltipOptions = {
    classes: ["coz-initiative-tooltip"],
    delay: 350
};

type TooltipContent = string | { text: string; label?: string };

/** Name a region or dialog without triggering Obsidian's aria-label tooltips. */
export function accessibleName(node: HTMLElement, name: string) {
    const originalLabel = node.getAttribute("aria-label");
    const originalLabelledBy = node.getAttribute("aria-labelledby");
    const label = node.ownerDocument.body.createSpan();
    label.id = `initiative-region-${getId()}`;
    label.hidden = true;
    const update = (value: string) => {
        label.textContent = value;
        node.removeAttribute("aria-label");
        node.setAttribute("aria-labelledby", label.id);
    };
    update(name);
    return { update, destroy() {
        label.remove();
        if (originalLabel !== null) node.setAttribute("aria-label", originalLabel);
        if (originalLabelledBy !== null) node.setAttribute("aria-labelledby", originalLabelledBy);
        else node.removeAttribute("aria-labelledby");
    } };
}

/** Use Obsidian's tooltip engine while keeping short, meaningful accessible names. */
export function tooltip(node: HTMLElement, content: TooltipContent) {
    const originalLabel = node.getAttribute("aria-label");
    const originalLabelledBy = node.getAttribute("aria-labelledby");
    const originalDescription = node.getAttribute("aria-description");
    let accessibleLabel: HTMLSpanElement | undefined;
    const update = (value: TooltipContent) => {
        const text = typeof value === "string" ? value : value.text;
        const label = (typeof value === "string" ? undefined : value.label) ?? originalLabel ??
            (node.matches("button, summary, a, th") ? node.textContent?.trim() : undefined);
        setTooltip(node, text, tooltipOptions);
        node.setAttribute("aria-description", text);
        // Obsidian uses aria-label for hover text. aria-labelledby takes precedence
        // for assistive technology, so the action name needn't become a paragraph.
        if (label && !originalLabelledBy) {
            if (!accessibleLabel) {
                accessibleLabel = node.ownerDocument.body.createSpan();
                accessibleLabel.id = `initiative-tooltip-${getId()}`;
                accessibleLabel.hidden = true;
            }
            accessibleLabel.textContent = label;
            node.setAttribute("aria-labelledby", accessibleLabel.id);
        }
    };
    update(content);
    return { update, destroy() {
        accessibleLabel?.remove();
        setTooltip(node, "");
        for (const [name, value] of [["aria-label", originalLabel], ["aria-labelledby", originalLabelledBy],
            ["aria-description", originalDescription]]) {
            if (value === null) node.removeAttribute(name);
            else node.setAttribute(name, value);
        }
    } };
}
