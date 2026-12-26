export interface CreatureState extends HomebrewCreature {
    status: string[];
    statusAmounts?: Record<string, number>;
    autoUnconsciousName?: string;
    enabled: boolean;
    hpMissing?: boolean;
    currentMaxHP: number;
    currentHP: number;
    tempHP: number;
    currentAC: number | string;
    revealedAC?: boolean;
    initiative: number;
    manualOrder?: number;
    number?: number;
    static: boolean;
    player: boolean;
    xp: number;
    active: boolean;
    hit_dice: string;
}
export interface SRDMonster {
    source?: string | string[];
    name: string;
    ac: number | string;
    hp: number;
    hit_dice?: string;
    cr: string | number;
    monster?: string;
    friendly?: boolean;
    hidden?: boolean;
    bestiary?: boolean;
    player?: boolean;

    level?: string | number;
    xp?: number;
    stats?: number[];
    traits?: unknown;

    [key: string]: unknown;
}
export interface HomebrewCreature {
    name?: string;
    display?: string;
    hp?: number;
    ac?: number | string;
    stats?: number[];
    traits?: unknown;
    source?: string | string[];
    cr?: number | string;
    modifier?: number | number[];
    note?: string;
    path?: string;
    level?: number | string;
    player?: boolean;
    marker?: string;
    builderPlaceholder?: boolean;
    baseColor?: string;
    id?: string;
    xp?: number;
    hidden?: boolean;
    friendly?: boolean;
    active?: boolean;
    static?: boolean;
    rollHP?: boolean;
    "statblock-link"?: string;
}
export type Condition = {
    name: string;
    description: string;
    id: string;
    resetOnRound?: boolean;
    hasAmount?: boolean;
    startingAmount?: number;
    amount?: number;
};
