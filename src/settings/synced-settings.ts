import type { InitiativeTrackerData } from "./settings.types";
import { recoverBattle, validateEncounterState, type InitiativeViewState } from "../tracker/view.types";

function equal(left: unknown, right: unknown): boolean {
    return left === right || JSON.stringify(left) === JSON.stringify(right);
}

function snapshot(data: InitiativeTrackerData): InitiativeTrackerData {
    return structuredClone(data);
}

type StageChange = (data: InitiativeTrackerData) => Partial<InitiativeTrackerData> | undefined;

export class SyncedSettings {
    private baseline: InitiativeTrackerData;
    private pending = Promise.resolve();

    constructor(initial: InitiativeTrackerData, private host: {
        current: () => InitiativeTrackerData;
        read: () => Promise<InitiativeTrackerData | null>;
        apply: (data: InitiativeTrackerData) => void;
        write: (data: InitiativeTrackerData) => Promise<void>;
    }) {
        this.baseline = snapshot(initial);
    }

    async checkpointBattle(battle: InitiativeViewState, current: () => InitiativeViewState | null) {
        if (!battle.state) return;
        const original = structuredClone(battle);
        const previousBattle = recoverBattle(original);
        validateEncounterState(previousBattle);
        const assertUnchanged = () => {
            if (!equal(current(), original)) throw new Error("Battle changed while saving");
        };
        await this.reconcile(true, () => {
            assertUnchanged();
            return { previousBattle };
        });
        // Damage or turn changes during disk I/O must not be lost on switch.
        assertUnchanged();
    }

    reconcile(save: boolean, stage?: StageChange): Promise<void> {
        const operation = this.pending.then(async () => {
            const incoming = await this.host.read() ?? this.baseline;
            const local = this.host.current();
            const merged = { ...local };
            // A local change wins for its own setting. Whole combat snapshots stay intact.
            for (const key of Object.keys(incoming) as (keyof InitiativeTrackerData)[]) {
                if (key === "encounters" || !equal(local[key], this.baseline[key]) || equal(local[key], incoming[key])) continue;
                Object.assign(merged, { [key]: incoming[key] });
            }
            // Saved encounters are independent. A settings change on another device can
            // coexist with a new encounter, and changing one encounter preserves the others.
            const encounters = new Map(Object.entries(local.encounters));
            const remote = new Map(Object.entries(incoming.encounters));
            const baseline = new Map(Object.entries(this.baseline.encounters));
            const names = new Set([...encounters.keys(), ...remote.keys()]);
            for (const name of names) {
                if (!equal(encounters.get(name), baseline.get(name))) continue;
                if (remote.has(name)) encounters.set(name, remote.get(name));
                else encounters.delete(name);
            }
            const mergedEncounters = Object.fromEntries(encounters);
            if (!equal(mergedEncounters, local.encounters)) merged.encounters = mergedEncounters;
            this.baseline = snapshot(incoming);
            this.host.apply(merged);
            const change = stage?.(merged);
            if (stage && !change) return;
            const next = change ? { ...merged, ...change } : merged;
            if (save && !equal(next, incoming)) {
                const saved = snapshot(next);
                await this.host.write(saved);
                this.baseline = saved;
            }
            // Keep uncommitted changes out of the UI and out of subsequent saves.
            if (change) this.host.apply({ ...this.host.current(), ...change });
        });
        // A failed operation should not prevent later writes or sync notifications.
        this.pending = operation.catch(() => {});
        return operation;
    }
}
