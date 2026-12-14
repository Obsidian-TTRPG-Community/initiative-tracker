import type { InitiativeViewState } from "src/tracker/view.types";
import type { RollPlayerInitiativeBehavior } from "src/utils";
import type { Condition } from "src/types/creatures";
import type { HomebrewCreature } from "src/types/creatures";
import type { BuilderState } from "src/builder/builder.types";

export interface InitiativeTrackerData {
    beginnerTips: boolean;
    displayDifficulty: boolean;
    showLeafOnStartup: boolean;
    preferStatblockLink: boolean;
    statuses: Condition[];
    unconsciousId: string;
    openState: {
        battle: boolean;
        party: boolean;
        status: boolean;
        plugin: boolean;
        player: boolean;
        builder: boolean;
    };
    players: HomebrewCreature[];
    parties: Party[];
    defaultParty: string;

    rpgSystem: string;
    canUseDiceRoll: boolean;
    initiative: string;
    modifier: string;
    sync: boolean;
    playerMarker: string;
    monsterMarker: string;
    state: InitiativeViewState;
    encounters: { [key: string]: InitiativeViewState };
    previousBattle?: InitiativeViewState | null;
    condense: boolean;
    clamp: boolean;
    hpOverflow: string;
    additiveTemp: boolean;
    autoStatus: boolean;
    autoRemoveUnconscious: boolean;
    warnedAboutImports: boolean;
    logging: boolean;
    roundSummaries: boolean;
    logFolder: string;
    resolveTies: string;
    useLegacy: boolean;
    diplayPlayerHPValues: boolean;
    playerHPException?: "never" | "outsideCombat" | "whenFull" | "outsideCombatOrFull";
    playerViewAC?: "off" | "individual" | "sameName";
    addInitiativeMode?: "roll" | "manual";
    rollHP: boolean;
    builder: BuilderState;
    descending: boolean;
    dragEnabled: boolean;
    showBaseColorColumn: boolean;
    showPlayerViewColours: boolean;
    recentBaseColours: string[];
    version: number[];

    rollPlayerInitiatives: RollPlayerInitiativeBehavior;
}
export interface InputValidate {
    input: HTMLInputElement;
    validate: (i: HTMLInputElement) => boolean;
}
export interface Party {
    players: string[];
    name: string;
}
