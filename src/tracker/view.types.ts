import type { BuilderPlayerSelection } from "src/builder/stores/players";
import type { CreatureState } from "src/types/creatures";

export interface InitiativeViewState {
    creatures: CreatureState[];
    state: boolean;
    name: string;
    round: number;
    logFile: string;
    newLog?: boolean;
    roll?: boolean;
    rollHP?: boolean;
    timestamp?: number;
    builderPlayers?: BuilderPlayerSelection[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Accept older snapshots with omitted optional fields. Refuse broken rows before replacing a battle. */
export function validateEncounterState(state: unknown): asserts state is InitiativeViewState {
    if (!isRecord(state) || !Array.isArray(state.creatures) ||
        (state.name != null && typeof state.name !== "string") ||
        (state.state != null && typeof state.state !== "boolean") ||
        (state.round != null && (!Number.isInteger(state.round) || Number(state.round) < 1)) ||
        (state.logFile != null && typeof state.logFile !== "string")) {
        throw new Error("Invalid encounter snapshot");
    }
    if (!state.creatures.every((row: unknown) =>
        isRecord(row) && typeof row.name === "string" && row.name.trim() &&
        (row.id == null || typeof row.id === "string") &&
        (row.status == null || (Array.isArray(row.status) && row.status.every((status) => typeof status === "string"))) &&
        (row.statusAmounts == null || (isRecord(row.statusAmounts) &&
            Object.values(row.statusAmounts).every(amount => typeof amount === "number" && Number.isFinite(amount) && amount >= 0))) &&
        [row.initiative, row.currentHP, row.currentMaxHP, row.tempHP, row.manualOrder]
            .every((value) => value == null || Number.isFinite(value))
    )) throw new Error("Invalid creature in encounter snapshot");
}

