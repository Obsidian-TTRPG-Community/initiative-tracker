/** The subset of the optional Dice Roller plugin API used by Initiative Tracker. */
export interface DiceRollerStack {
    readonly result: number;
    readonly isStatic?: boolean;
    readonly containerEl: HTMLElement;
    rollSync(): number;
    on(event: "new-result", callback: () => void): void;
}

declare global {
    interface Window {
        DiceRoller?: {
            getRoller?: (formula: string, source: string) => DiceRollerStack | null;
        };
    }
}
