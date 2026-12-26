import { mount, unmount } from "svelte";
import { MarkdownRenderChild, Notice, parseYaml } from "obsidian";
import type InitiativeTracker from "../main";
import { Creature, isInitiativeModifier, parseInitiativeModifier, parsePlayerLevel } from "../utils/creature";

import { retryBestiaryLookup } from "./encounter-creatures";
import EncounterUI from "./ui/Encounter.svelte";
import EncounterTable from "./ui/EncounterTable.svelte";

type RawPlayers = boolean | string | string[];
export interface EncounterParameters {
    name?: string;
    players?: RawPlayers;
    party?: string;
    hide?: string | string[];
    creatures?: unknown[] | string;
    static?: boolean;
    xp?: number;
    rollHP?: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isTextList(value: unknown): value is string[] {
    return Array.isArray(value) && value.every((item: unknown) => typeof item === "string");
}

function isEncounterParameters(value: unknown): value is EncounterParameters {
    return isRecord(value) &&
        (value.name == null || typeof value.name === "string") &&
        (value.party == null || typeof value.party === "string") &&
        (value.players == null || typeof value.players === "boolean" || typeof value.players === "string" || isTextList(value.players)) &&
        (value.hide == null || typeof value.hide === "string" || isTextList(value.hide)) &&
        (value.creatures == null || typeof value.creatures === "string" || Array.isArray(value.creatures)) &&
        (value.xp == null || Number.isFinite(value.xp)) &&
        (value.static == null || typeof value.static === "boolean") &&
        (value.rollHP == null || typeof value.rollHP === "boolean");
}

function numeric(value: unknown): number | undefined {
    if (typeof value !== "number" && (typeof value !== "string" || !value.trim())) return;
    const number = Number(value);
    return Number.isFinite(number) ? number : undefined;
}
interface CreatureStats {
    name: string;
    ac: number | string;
    hp: number;
    modifier: number | number[];
    xp: number;
    display?: string;
    hidden: boolean;
    friendly?: boolean;
    static?: boolean;
    initiative?: number;
    rollHP?: boolean;
    baseColor?: string;
}

export const equivalent = (
    creature: Creature | CreatureStats,
    existing: Creature | CreatureStats
) => {
    return (
        creature.name == existing.name &&
        creature.display == existing.display &&
        creature.ac == existing.ac &&
        equivalentModifiers(creature.modifier, existing.modifier) &&
        creature.xp == existing.xp &&
        creature.hidden == existing.hidden &&
        creature.friendly == existing.friendly &&
        creature.baseColor == existing.baseColor &&
        creature.static == existing.static &&
        (!creature.static || creature.initiative === existing.initiative)
    );
};

function equivalentModifiers(
    modifier: number | number[],
    existing: number | number[]
): boolean {
    if (typeof modifier != typeof existing) return false;
    if (typeof modifier == "number") {
        return modifier == existing;
    }
    if (Array.isArray(modifier) && Array.isArray(existing)) {
        return modifier.length === existing.length &&
            modifier.every((part, index) => part === existing[index]);
    }
    return false;
}

export interface ParsedParams {
    name: string;
    players: string[];
    resolvePlayers: () => string[];
    party: string;
    hide: string[];
    creatures: Map<Creature, string | number>;
    xp: number;
    playerLevels: number[];
    rollHP?: boolean;
    useSavedRoster?: boolean;
}

export class EncounterParser {
    constructor(public plugin: InitiativeTracker) {}
    async parse(params: unknown): Promise<ParsedParams> {
        if (!isEncounterParameters(params)) throw new Error("Invalid encounter block. Check the creature list and party fields.");
        const name = params.name;
        const players: string[] = this.parsePlayers(params);
        const useSavedRoster = params.players !== undefined || !!params.party;
        const party = !useSavedRoster && !players.length ? this.plugin.data.defaultParty : null;
        const hide = this.parseHide(params);
        const rawMonsters = params.creatures ?? [];

        const rollHP = params.rollHP ?? this.plugin.data.rollHP;
        const creatures = this.parseRawCreatures(rawMonsters, rollHP, params.static);

        const xp = params.xp ?? null;
        const playerLevels = players
            .map((p) => this.plugin.getPlayerByName(p))
            .map((p) => parsePlayerLevel(p.level))
            .filter((level) => level !== undefined);

        return {
            name,
            players,
            resolvePlayers: () => this.parsePlayers(params),
            party,
            hide,
            creatures,
            xp,
            playerLevels,
            rollHP,
            useSavedRoster
        };
    }
    parseHide(params: EncounterParameters): string[] {
        if (!("hide" in (params ?? {}))) return [];
        if (typeof params.hide == "string")
            return ["creatures", "players"].filter((v) => params.hide == v);
        if (Array.isArray(params.hide))
            return ["creatures", "players"].filter((v) =>
                params.hide.includes(v)
            );

        return [];
    }
    parsePlayers(params: EncounterParameters) {
        const playersToReturn: string[] = [];
        const players = params.players;
        if (params.party) {
            if (
                this.plugin.data.parties.find(
                    (p) => p.name.toLowerCase() == params.party.toLowerCase()
                )
            ) {
                const party = this.plugin.data.parties.find(
                    (p) => p.name.toLowerCase() == params.party.toLowerCase()
                );
                playersToReturn.push(...party.players);
            }
        }
        if (players == "none" || players == false) {
            playersToReturn.splice(0, playersToReturn.length);
        } else if (players == true) {
            playersToReturn.push(
                ...[...this.plugin.players.values()].map((p) => p.name)
            );
        } else if (typeof players == "string") {
            playersToReturn.push(players);
        } else if (Array.isArray(players)) {
            const registered = new Map([...this.plugin.players.keys()].map((name) => [name.toLowerCase(), name]));
            playersToReturn.push(...players.filter((name) => typeof name === "string" && name.trim())
                .map((name) => registered.get(name.trim().toLowerCase()) ?? name.trim()));
        }
        if (!playersToReturn.length && players === undefined && !params.party) {
            const party = this.plugin.defaultParty;
            if (party) playersToReturn.push(...party.players);
            else if (!this.plugin.data.parties.length) playersToReturn.push(...this.plugin.players.keys());
        }

        return Array.from(new Set(playersToReturn));
    }
    parseRawCreatures(rawMonsters: EncounterParameters["creatures"], rollHP: boolean, fixed = false) {
        const creatureMap: Map<Creature, number | string> = new Map();
        if (rawMonsters && Array.isArray(rawMonsters)) {
            for (const raw of rawMonsters) {
                const { creature, number = 1 } = this.parseRawCreature(raw, rollHP, fixed);
                if (!creature) continue;
                // Separately declared fixed rows can resolve to different values after indexing.
                if (creature.static) {
                    creatureMap.set(creature, number);
                    continue;
                }

                const stats = {
                    name: creature.name,
                    display: creature.display,
                    ac: creature.ac,
                    hp: creature.hp,
                    modifier: creature.modifier,
                    xp: creature.xp,
                    hidden: creature.hidden,
                    friendly: creature.friendly,
                    baseColor: creature.baseColor,
                    rollHP: creature.rollHP
                };
                const existing = [...creatureMap].find(([c]) =>
                    equivalent(c, stats)
                );
                if (!existing) {
                    creatureMap.set(creature, number);
                } else {
                    let amount;
                    if (!isNaN(Number(number)) && !isNaN(Number(existing[1]))) {
                        amount = Number(number) + Number(existing[1]);
                    } else {
                        amount = `${number} + ${existing[1]}`;
                    }

                    creatureMap.set(existing[0], amount);
                }
            }
        }
        return creatureMap;
    }
    parseRawCreature(raw: unknown, globalRollHP: boolean, fixed = false) {
        if (!raw) return {};
        let monster: unknown;
        let number: string | number = 1;

        if (typeof raw == "string") {
            const match = raw.match(/(\d+)?:?\s?(.+)/) ?? [];
            number = isNaN(Number(match[1] ?? null))
                ? number
                : Number(match[1]);
            monster = match[2];
        } else if (Array.isArray(raw)) {
            monster = raw;
        } else if (isRecord(raw)) {
            const entry = Object.entries(raw)[0];
            if (!entry) return {};
            number = entry[0];
            monster = entry[1];
        }

        if (!monster) return {};

        if (
            typeof number == "string" &&
            !this.plugin.canUseDiceRoller &&
            /\d+d\d+/.test(number)
        ) {
            number = 1;
        }
        if (!isNaN(Number(number))) number = Number(number);
        if (number != 0 && !number) number = 1;
        if (typeof number == "number" && number < 1) number = 0;
        let name: string,
            display: string,
            hp: number,
            ac: number | string,
            mod: number | number[],
            xp: number,
            hidden: boolean = false,
            friendly: boolean = false;

        if (typeof monster == "string") {
            let description = monster;
            if (description.match(/,\s+hidden/)) {
                hidden = true;
                description = description.replace(/,\s*hidden/, "");
            }
            if (
                description.match(/,\s+friend(?:ly)?/) ||
                description.match(/,\s+ally/)
            ) {
                friendly = true;
                description = description
                    .replace(/,\s*friend(?:ly)?/, "")
                    .replace(/,\s*ally/, "");
            }
            const [rawName, rawHP, rawAC, ...remaining] = description.split(/,\s?/);
            // The fourth field can include commas inside a modifier array.
            const [, rawMod, rawXP] = remaining.join(",")
                .match(/^\s*(\[[^\]]*\][^,]*|[^,]*)(?:,([^,]*))?/) ?? [];
            name = rawName;
            hp = numeric(rawHP);
            ac = numeric(rawAC);
            mod = numeric(rawMod) ?? parseInitiativeModifier(rawMod ?? "");
            xp = numeric(rawXP);
        } else if (Array.isArray(monster)) {
            const fields: unknown[] = [];
            for (const field of monster.slice(1)) {
                if (field === "hidden") hidden = true;
                else if (field === "friend" || field === "friendly" || field === "ally") friendly = true;
                else fields.push(field);
            }
            if (typeof monster[0] === "string") {
                name = monster[0];
                // Flat aliases occupy one slot. Quoted numbers and blanks are HP fields.
                const alias = fields[0];
                if (typeof alias === "string" && alias.trim() && numeric(alias) === undefined) {
                    display = alias;
                    fields.shift();
                }
            } else if (Array.isArray(monster[0])) {
                const [label, alias] = monster[0];
                name = typeof label === "string" ? label : undefined;
                display = typeof alias === "string" ? alias : undefined;
            }
            const [rawHP, rawAC, rawMod, rawXP] = fields;
            hp = numeric(rawHP);
            ac = numeric(rawAC);
            mod = isInitiativeModifier(rawMod) ? rawMod : numeric(rawMod) ??
                (typeof rawMod === "string" ? parseInitiativeModifier(rawMod) : undefined);
            xp = numeric(rawXP);
        } else if (isRecord(monster)) {
            name = typeof monster.creature === "string" ? monster.creature : undefined;
            display = typeof monster.name === "string" ? monster.name : undefined;
            hp = numeric(monster.hp);
            ac = typeof monster.ac === "string" ? monster.ac : numeric(monster.ac);
            xp = numeric(monster.xp);
            mod = Array.isArray(monster.mod) && monster.mod.every((part: unknown) => typeof part === "number" && Number.isFinite(part))
                ? monster.mod.map(Number)
                : numeric(monster.mod);
            hidden = monster.hidden === true;
            friendly = monster.friend === true || monster.ally === true;
        }

        if (!name || typeof name != "string") return {};
        const initiative = isRecord(monster) ? numeric(monster.initiative) : undefined;
        const applyOverrides = (creature: Creature) => {
            creature.display = display;
            if (hp !== undefined) {
                creature.hpMissing = false;
                creature.hp = creature.max = creature.current_max = hp;
                creature.creature = { ...creature.creature, hp };
            }
            if (ac !== undefined) creature.current_ac = creature.ac = ac;
            creature.modifier = mod ?? creature.modifier;
            if (initiative !== undefined || fixed) {
                creature.static = true;
                creature.initiative = initiative ?? 10 + [creature.modifier].flat().reduce((sum, part) => sum + part, 0);
            }
            creature.xp = xp ?? creature.xp;
            creature.hidden = hidden ?? creature.hidden;
            creature.friendly = friendly ?? creature.friendly;
            creature.rollHP = hp === undefined ? globalRollHP : false;
            if (isRecord(monster)) {
                if (monster.baseColor === null) creature.baseColor = undefined;
                else if (typeof monster.baseColor === "string" && /^#[0-9a-f]{6}$/i.test(monster.baseColor)) {
                    creature.baseColor = monster.baseColor.toUpperCase();
                }
            }
            return creature;
        };

        const existing = this.plugin.getCreatureFromBestiary(name);
        const creature = applyOverrides(existing ? Creature.from(existing) : new Creature({ name }));
        if (!existing) {
            retryBestiaryLookup(creature, () => {
                const indexed = this.plugin.getCreatureFromBestiary(name);
                return indexed && applyOverrides(Creature.from(indexed));
            });
        }
        return { creature, number };
    }
}

class EncounterComponent {
    instance: ReturnType<typeof mount>;
    constructor(
        public params: ParsedParams,
        public encounterEl: HTMLElement,
        public plugin: InitiativeTracker
    ) {
        this.display();
    }
    display() {
        this.instance = mount(EncounterUI, {
            target: this.encounterEl,
            props: {
                plugin: this.plugin,
                name: this.params.name,
                party: this.params.party,
                players: this.params.players,
                resolvePlayers: this.params.resolvePlayers,
                playerLevels: this.params.playerLevels,
                creatures: this.params.creatures,
                hide: this.params.hide,
                rollHP: this.params.rollHP,
                useSavedRoster: this.params.useSavedRoster
            }
        });
    }
}

export class EncounterBlock extends MarkdownRenderChild {
    parser: EncounterParser;
    constructor(
        public plugin: InitiativeTracker,
        public src: string,
        public containerEl: HTMLElement,
        public table = false
    ) {
        super(containerEl);
        this.parser = new EncounterParser(this.plugin);
        this.init();
    }
    init(): void {
        const render = this.table ? this.postprocessTable() : this.postprocess();
        render.catch((error: unknown) =>
            this.plugin.reportFailure("Could not display the encounter block.", error)
        );
    }
    async postprocess() {
        const encounters = this.src.split("---") ?? [];
        const containerEl = this.containerEl.createDiv("encounter-container");
        const empty = containerEl.createSpan({
            text: "No encounters created. Please check your syntax and try again."
        });

        for (let encounter of encounters) {
            if (!encounter?.trim().length) continue;
            try {
                const params: unknown = parseYaml(encounter);
                const component = new EncounterComponent(
                    await this.parser.parse(params),
                    containerEl.createDiv("encounter-instance"),
                    this.plugin
                );
                this.register(() => { void unmount(component.instance); });
                empty.detach();
            } catch (e) {
                console.error(e);
                new Notice(
                    "Initiative Tracker could not read this encounter: \n\n" +
                        encounter
                );
            }
        }
        this.plugin.register(() => {
            this.containerEl.empty();
            this.containerEl.createEl("pre").createEl("code", {
                text: `\`\`\`encounter\n${this.src}\`\`\``
            });
        });
    }
    async postprocessTable() {
        const encounterSource = this.src.split("---") ?? [];
        const containerEl = this.containerEl.createDiv("encounter-container");
        const empty = containerEl.createSpan({
            text: "No encounters created. Please check your syntax and try again."
        });

        const encounters: ParsedParams[] = [];

        for (let encounter of encounterSource) {
            if (!encounter?.trim().length) continue;
            try {
                const params: unknown = parseYaml(encounter);
                encounters.push(await this.parser.parse(params));
            } catch (e) {
                console.error(e);
                new Notice(
                    "Initiative Tracker could not read this encounter: \n\n" +
                        encounter
                );
            }
        }
        if (encounters.length) {
            empty.detach();
            const table = mount(EncounterTable, {
                target: this.containerEl,
                props: {
                    encounters,
                    plugin: this.plugin
                }
            });
            this.register(() => { void unmount(table); });
        }
        this.plugin.register(() => {
            this.containerEl.empty();
            this.containerEl.createEl("pre").createEl("code", {
                text: `\`\`\`encounter-table\n${this.src}\`\`\``
            });
        });
    }
}
