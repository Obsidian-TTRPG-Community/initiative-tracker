import { get, writable } from "svelte/store";
import type { Creature } from "src/utils/creature";
import { tracker } from "./tracker";

// One session per plugin. Never serialise GM selections into a battle or Player View.
export class CombatSession {
    readonly docked = writable(false);
    readonly pinned = writable<Creature | null>(null);
    readonly targets = writable<Creature[]>([]);
    readonly damage = writable("");
    readonly reading = new WeakMap<Creature, { top: number; heading: number; offset: number }>();
    readonly portraits = writable(true);
    readonly difficulty = writable(true);

    watch() {
        return tracker.subscribe(rows => {
            // Loading a save can reuse every ID while replacing every actor.
            if (!rows.includes(get(this.pinned))) this.pinned.set(null);
            const targets = get(this.targets);
            const retained = targets.filter(row => rows.includes(row));
            if (retained.length !== targets.length) {
                this.targets.set(retained);
                if (!retained.length) this.damage.set("");
            }
        });
    }

    toggle(row: Creature) {
        this.targets.update(rows => rows.includes(row)
            ? rows.filter(item => item !== row) : [...rows, row]);
        if (!get(this.targets).length) this.damage.set("");
    }

    clear() {
        this.targets.set([]);
        this.damage.set("");
    }

    resetBattle() {
        this.pinned.set(null);
        this.clear();
    }

    apply() {
        const raw = get(this.damage).trim();
        if (/^\d+$/.test(raw) && tracker.applyCombatDamage(get(this.targets), Number(raw))) {
            this.clear();
            return true;
        }
        return false;
    }
}
