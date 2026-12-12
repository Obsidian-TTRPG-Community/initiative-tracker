
export interface UpdateLogMessage {
    name: string;
    hp: number | null;
    temp: boolean;
    status: string[] | null;
    remove_status: string[] | null;
    max: boolean;
    saved: boolean;
    automaticCondition?: { name: string; knockedUnconscious: boolean };
    depletedHP?: number;
    ac: string;
    ac_add: boolean;
}
