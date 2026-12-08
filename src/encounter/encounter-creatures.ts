import { Creature } from "src/utils/creature";

const lateLookups = new WeakMap<Creature, () => Creature | undefined>();

export function retryBestiaryLookup(creature: Creature, lookup: () => Creature | undefined) {
    lateLookups.set(creature, lookup);
}

export function getEncounterEnemies(creatures: ReadonlyMap<Creature, number>): Map<Creature, number> {
    return new Map([...creatures].filter(([creature]) => !creature.player && !creature.friendly));
}

export function expandEncounterCreatures(creatures: ReadonlyMap<Creature, number>): Creature[] {
    return [...creatures].flatMap(([preview, count]) => {
        // A creature can be indexed after this note renders. Keep the quantity the note already rolled.
        const creature = lateLookups.get(preview)?.() ?? preview;
        if (isNaN(Number(count)) || count < 1) return [creature];
        return Array.from(Array(count), () => Creature.new(creature));
    });
}
