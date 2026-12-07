import type { HomebrewCreature } from "src/types/creatures";
import { parsePlayerLevel } from "src/utils/creature";

function readNumber(value: unknown): number | undefined {
    if (typeof value === "string" && value.trim()) value = Number(value);
    return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

export function readPlayerNoteFields(frontmatter: Record<string, unknown>): HomebrewCreature {
    const { ac, hp, modifier, level, name, "statblock-link": statblockLink } = frontmatter;
    return {
        name: typeof name === "string" && name.trim() ? name : undefined,
        hp: readNumber(hp),
        ac: readNumber(ac) ?? (typeof ac === "string" && ac.trim() ? ac : undefined),
        level: parsePlayerLevel(level),
        modifier: readPlayerModifier(modifier),
        "statblock-link": typeof statblockLink === "string" ? statblockLink : undefined
    };
}

export function readPlayerModifier(value: unknown): number | number[] | undefined {
    if (typeof value === "string" && value.trim().startsWith("[")) {
        try {
            value = JSON.parse(value);
        } catch {
            return undefined;
        }
    }
    if (Array.isArray(value)) {
        const modifiers = value.map(readNumber);
        return modifiers.every((entry) => entry !== undefined) ? modifiers : undefined;
    }
    return readNumber(value);
}

export function unlinkPlayerNote(player: HomebrewCreature) {
    player.note = null;
    player.path = null;
    player["statblock-link"] = undefined;
}
