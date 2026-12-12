import type { SRDMonster } from "src/types/creatures";

// Virtual properties keep imported statblocks and the original sort IDs intact.
export function bestiaryValue(row: SRDMonster, field: string): unknown {
    if (field === "pf2.level" || field === "pf2.type") {
        const match = /^(?:(.+?)\s+)?([+-]?\d+)$/.exec(String(row.level ?? "").trim().replace("−", "-"));
        if (!match) return undefined;
        return field === "pf2.level" ? Number(match[2]) : match[1] ?? "Creature";
    }
    if (field === "pf2.traits") {
        const keys = Object.keys(row).filter(key => /^trait_\d+$/i.test(key)).sort();
        const values: unknown[] = [row.traits, ...keys.map(key => row[key])];
        const traits = values.flat().filter((v): v is string => typeof v === "string" && !!v.trim());
        return [...new Set(traits.map(t => t.trim()))];
    }
    return row[field];
}
