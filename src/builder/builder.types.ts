import type { Filter, FilterLayout } from "src/builder/stores/filter/filter";

export interface BuilderState {
    sidebarIcon: boolean;
    showXP: boolean;
    showParty: boolean;
    xpColumnAdded?: boolean;
    headers?: TableHeaderState[];
    filters?: {
        layout: FilterLayout;
        filters: Filter[];
    };
}
export enum SortFunctions {
    LOCAL_COMPARE,
    CONVERT_FRACTION,
    LEGACY_CUSTOM // Persisted value 2 from releases with scripted sorting.
}
export type TableHeaderState = {
    text: string;
    field: string;
    type: SortFunctions;
    /** Legacy user-authored text retained for reference. */
    func?: string;
};
export interface BuilderPartyPlayer {
    level: number;
    enabled: boolean;
    name: string;
}
export interface BuilderGenericPlayer {
    level: number;
    enabled: boolean;
    amount: number;
}

export type BuilderPlayer = BuilderPartyPlayer | BuilderGenericPlayer;
