import type { Creature } from "../creature";
import type { SRDMonster } from "src/types/creatures";
import type InitiativeTracker from "../../main";
import { Dnd5eRpgSystem } from "./dnd5e";
import { Dnd55eRpgSystem } from "./dnd5e-55";
import { Dnd5eLazyGmRpgSystem } from "./dnd5e-lazygm";
import { Dnd5eCr2SimpleRpgSystem } from "./dnd5e-cr2-simple";
import { Dnd5eFleeMortalsRpgSystem } from "./dnd5e-flee-mortals";
import { Pathfinder2eRpgSystem } from "./pf2e"
import { RpgSystem } from "./rpgSystem";
import { DEFAULT_UNDEFINED } from "../constants";

export type GenericCreature = Creature | SRDMonster;

export type DifficultyLevel = {
  /** Name of the difficulty level, eg "trivial". Used to display the difficulty level in encounters. */
  displayName: string,
  /** The CSS class to apply when formatting the display name. Should map to DnD 5e thresholds (low, easy, medium, hard, extreme) + trivial
   *  so systems do not have have their own custom styling.
   */
  cssClass: string,
  /** Associated value for the difficulty level. This should be the value used to calculate the difficulty level. */
  value: number,
  /** Title to display for the difficulty value, eg "Total XP". Used to label the difficulty value. */
  title: string,
  /**
   * A summary of the difficulty of an enounter, including the thresholds involved
   * and any intermediate calculation values.
   * 
   * @example
   * ```
   * Encounter is Deadly
   * Total XP: 400
   * Adjusted XP: 600 (x1.5)
   * 
   * Threshold
   * Easy: 100
   * Medium: 200
   * Hard: 300
   * Deadly: 400
   * ```
   */
  summary: string,
  /** Any intermediate values involved in the calculation that should be displayed */
  intermediateValues: {label: string, value: number}[]
};

export type DifficultyThreshold = {
  /** The display name for the budget item, eg "Trivial" */
  displayName: string,
  /** The minimum value required to meet this difficulty threshold. */
  minValue: number;
  exclusive?: boolean;
  unit?: string;
}

export type IntermediateValues = { label: string, value: number }[]

export enum RpgSystemSetting {
  Dnd5e = "dnd5e",
  Dnd55e = "dnd5e-55",
  Dnd5eLazyGm = "dnd5e-lazygm",
  Dnd5eCR2Simple = "dnd5e-cr2-simple",
  Dnd5eFleeMortals = "dnd5e-flee-mortals",
  Pathfinder2e = "pathfinder2e"
}


class UndefinedRpgSystem extends RpgSystem {
  systemDifficulties: [string, string, ...string[]] = [DEFAULT_UNDEFINED, DEFAULT_UNDEFINED];
}

const systems = {
  [RpgSystemSetting.Dnd5e]: Dnd5eRpgSystem,
  [RpgSystemSetting.Dnd55e]: Dnd55eRpgSystem,
  [RpgSystemSetting.Dnd5eLazyGm]: Dnd5eLazyGmRpgSystem,
  [RpgSystemSetting.Dnd5eCR2Simple]: Dnd5eCr2SimpleRpgSystem,
  [RpgSystemSetting.Dnd5eFleeMortals]: Dnd5eFleeMortalsRpgSystem,
  [RpgSystemSetting.Pathfinder2e]: Pathfinder2eRpgSystem
};

/**
 * Returns the RpgSystem associated with the settings value. If not provided,
 * use the value in the plugin settings.
 */
export function getRpgSystem(plugin: InitiativeTracker, settingId?: string): RpgSystem {
  const id = settingId || plugin.data.rpgSystem;
  if (!Object.hasOwn(systems, id)) return new UndefinedRpgSystem();
  const System = systems[id as RpgSystemSetting];
  return new System(plugin);
}
