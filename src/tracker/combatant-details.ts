import { Component, MarkdownRenderer, parseLinktext, resolveSubpath } from "obsidian";
import type InitiativeTracker from "src/main";
import type { Creature } from "src/utils/creature";

function statblockSource(plugin: InitiativeTracker, creature: Creature) {
    const fsb = plugin.canUseStatBlocks ? window.FantasyStatblocks : undefined;
    let link = creature.getStatblockLink();
    if (!link) return;
    if (fsb?.isStatblockLink?.(link)) link = fsb.parseStatblockLink(link);
    link = link.match(/\[.+?\]\((.+?)\)/)?.[1] ?? link.match(/\[\[(.+?)(?:\|.+?)?\]\]/)?.[1] ?? link;
    const { path, subpath } = parseLinktext(link);
    const file = plugin.app.metadataCache.getFirstLinkpathDest(path, creature.path || "/");
    return { file, subpath };
}

export function combatNote(plugin: InitiativeTracker, creature: Creature) {
    const source = creature.path || creature.note;
    const file = (creature.path && plugin.app.vault.getFileByPath(creature.path))
        || (!creature.path && source && plugin.app.metadataCache.getFirstLinkpathDest(source, ""))
        || statblockSource(plugin, creature)?.file;
    return file?.extension === "md" ? file : null;
}

export function combatPortrait(plugin: InitiativeTracker, creature: Creature) {
    const file = combatNote(plugin, creature);
    const image: unknown = (file && plugin.app.metadataCache.getFileCache(file)?.frontmatter?.image)
        ?? ("image" in creature.creature ? creature.creature.image : null);
    if (typeof image !== "string" || !image || image.includes(":")) return;
    const path = image.replace(/^!?\[\[/, "").split(/\||\]\]/)[0];
    const asset = plugin.app.metadataCache.getFirstLinkpathDest(path, file?.path ?? "");
    if (asset && /^(png|jpeg|jpg|gif|webp|avif)$/i.test(asset.extension)) {
        return plugin.app.vault.getResourcePath(asset);
    }
}

export function mountCombatantDetails(plugin: InitiativeTracker, creature: Creature, target: HTMLElement, owner: Component) {
    const child = owner.addChild(new Component());
    let mounted = true;

    async function render() {
        const fsb = plugin.canUseStatBlocks ? window.FantasyStatblocks : undefined;
        if (!creature["statblock-link"] || (fsb && !plugin.data.preferStatblockLink)) {
            if (fsb) child.addChild(fsb.render(creature.creature, target, creature.display));
            else target.createEl("p", { text: "This creature has no linked statblock. Add a statblock link or enable Fantasy Statblocks." });
            return;
        }

        const { file, subpath } = statblockSource(plugin, creature) ?? {};
        if (!file) {
            target.createEl("p", { text: `Could not find the linked statblock for ${creature.getName()}.` });
            return;
        }
        let content = await plugin.app.vault.cachedRead(file);
        if (!mounted) return;
        if (subpath) {
            const result = resolveSubpath(plugin.app.metadataCache.getFileCache(file), subpath);
            if (result) content = content.slice(result.start.offset, result.end?.offset);
        }
        await MarkdownRenderer.render(plugin.app, content, target.createDiv("markdown-rendered"), file.path, child);
    }
    void render().catch((error) => {
        if (!mounted) return;
        console.error("Failed to render creature details", error);
        target.createEl("p", { text: "Could not open the statblock." });
    });
    return () => { mounted = false; owner.removeChild(child); };
}
