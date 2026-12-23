import type { Condition } from "src/types/creatures";
import type { HomebrewCreature } from "src/types/creatures";
import type { SRDMonster } from "src/types/creatures";
import type { CreatureState } from "src/types/creatures";
import { Conditions, conditionAmount } from "./conditions";
import { DEFAULT_UNDEFINED } from "./constants";
import type InitiativeTracker from "src/main";

export function getId() {
    return "ID_xyxyxyxyxyxy".replace(/[xy]/g, function (c) {
        const r = (Math.random() * 16) | 0,
            v = c == "x" ? r : (r & 0x3) | 0x8;
        return v.toString(16);
    });
}

export function playerIdentity(player: HomebrewCreature): string {
    return player.builderPlaceholder || !player.name?.trim()
        ? `id:${player.id}`
        : `name:${player.name.trim().toLowerCase()}`;
}

export function parsePlayerLevel(level: unknown): number | undefined {
    if (typeof level === "string" && /^\d+$/.test(level.trim())) {
        level = Number(level);
    }
    return typeof level === "number" && Number.isSafeInteger(level) && level > 0
        ? level
        : undefined;
}

export function isInitiativeModifier(value: unknown): value is number | number[] {
    return Number.isFinite(value) ||
        (Array.isArray(value) && value.length > 0 && value.every(Number.isFinite));
}

export function parseInitiativeModifier(text: string): number | number[] | undefined {
    try {
        const value: unknown = JSON.parse(text);
        if (isInitiativeModifier(value)) return value;
    } catch { /* The field can contain incomplete input. */ }
}

function readCreatureModifier(value: unknown): number | number[] | undefined {
    if (Array.isArray(value) &&
        value.every((part: unknown): part is number => typeof part === "number")) {
        return value;
    }
    if (typeof value === "number") return value;
    if (typeof value === "string" && !isNaN(Number(value))) return Number(value);
}

function readCreatureHP(value: unknown): number | undefined {
    if (typeof value === "string") {
        const text = value.trim();
        if (!text) return;
        // Fantasy Statblocks also accepts an average followed by its hit dice in parentheses.
        const average = /^(\d+(?:\.\d+)?)\s*\(\s*\d*d\d+(?:\s*[+-]\s*(?:\d*d\d+|\d+))*\s*\)$/i.exec(text)?.[1];
        value = Number(average ?? text);
    }
    return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

export class Creature {
    active: boolean;
    name: string;
    modifier: number | number[];
    hp: number;
    hit_dice?: string;
    rollHP?: boolean;
    temp: number;
    ac: number | string;
    current_ac: number | string;
    dirty_ac: boolean;
    note: string;
    enabled: boolean = true;
    hidden: boolean = false;
    revealedAC = false;
    max: number;
    current_max: number;
    level: number | string;
    player: boolean;
    builderPlaceholder?: boolean;
    status: Set<Condition> = new Set();
    autoUnconsciousName?: string;
    marker: string;
    baseColor?: string;
    initiative: number;
    manualOrder: number;
    static: boolean = false;
    source: string | string[];
    id: string;
    xp: number;
    viewing: boolean = false;
    number?: number;
    display: string;
    friendly: boolean = false;
    "statblock-link": string;
    cr: string | number;
    path: string;
    setModifier(modifier: number[] | number) {
        if (Array.isArray(modifier)) {
            this.modifier = [...modifier];
        } else if ((modifier || modifier === 0) && !isNaN(Number(modifier))) {
            this.modifier = Number(modifier);
        }
        this.modifier = this.modifier ?? 0;
    }
    syncUnconscious(previousHP: number, apply: boolean, remove: boolean, condition?: Condition) {
        if (remove && previousHP <= 0 && this.hp > 0 && this.autoUnconsciousName) {
            this.status = new Set([...this.status].filter(s => s.name !== this.autoUnconsciousName));
            this.autoUnconsciousName = undefined;
        }
        if (apply && this.hp <= 0 && condition && ![...this.status].some(s => s.name === condition.name)) {
            this.addCondition(condition);
            this.autoUnconsciousName = condition.name;
        }
    }
    addCondition(condition: Condition) {
        if (this.autoUnconsciousName === condition.name) this.autoUnconsciousName = undefined;
        const applied = { ...condition, amount: conditionAmount(condition) };
        const existing = [...this.status].find(status => status.name === applied.name);
        if (existing) Object.assign(existing, applied);
        else this.status.add(applied);
    }
    removeCondition(condition: Condition) {
        if (this.autoUnconsciousName === condition.name) this.autoUnconsciousName = undefined;
        this.status = new Set(
            [...this.status].filter((s) => s.id != condition.id)
        );
    }
    constructor(public creature: HomebrewCreature, initiative: number = 0) {
        this.name = creature.name;
        this.display = creature.display;
        this.initiative =
            "initiative" in creature
                ? (creature as Creature).initiative
                : Number(initiative ?? 0);
        this.static = creature.static ?? false;
        this.setModifier(creature.modifier);
        this.current_ac = this.ac = creature.ac ?? undefined;
        this.dirty_ac = false;
        const hp = readCreatureHP(creature.hp);
        this.hpMissing = hp === undefined || ("hpMissing" in creature && creature.hpMissing === true);
        this.max = this.current_max = hp ?? 0;
        this.note = creature.note;
        this.level = creature.level;
        this.player = creature.player;
        this.builderPlaceholder = creature.builderPlaceholder;

        this.rollHP = creature.rollHP;

        this.marker = creature.marker;
        this.baseColor = creature.baseColor;

        this.hp = this.max;
        this.temp = 0;
        this.source = creature.source;

        this.friendly = creature.friendly ?? this.friendly;

        this.active = creature.active;

        this.hidden = creature.hidden ?? false;

        this.note = creature.note;
        this.path = creature.path;

        this.xp = creature.xp;

        this.cr = creature.cr;
        this.id = creature.id ?? getId();
        if (typeof creature["statblock-link"] === "string") {
            this["statblock-link"] = creature["statblock-link"];
        }
        if ("hit_dice" in creature && typeof creature.hit_dice == "string") {
            this.hit_dice = creature.hit_dice;
        }
    }
    hpMissing = false;
    get hasHP() {
        return this.current_max !== 0 || !this.hpMissing;
    }
    get hpDisplay() {
        if (this.hasHP) {
            const tempMods =
                this.temp > 0
                    ? `aria-label="Temp HP: ${this.temp}" style="font-weight:bold"`
                    : "";
            return `
                <span ${tempMods}>${this.hp + this.temp}</span><span>/${
                this.current_max
            }</span>
            `;
        }
        return DEFAULT_UNDEFINED;
    }

    getBaseName() {
        return typeof this.display === "string" && this.display.trim() ? this.display : this.name ?? "";
    }

    getName() {
        const name = this.getBaseName();
        return this.number > 0 ? `${name} ${this.number}` : name;
    }
    getStatblockLink(): string {
        const value = this["statblock-link"];
        if (typeof value === "string") {
            return value.startsWith("#")
                ? `[${this.name}](${this.note}${value})`
                : value;
        }
    }

    *[Symbol.iterator]() {
        yield this.name;
        yield this.initiative;
        yield this.static;
        yield this.modifier;
        yield this.max;
        yield this.ac;
        yield this.note;
        yield this.path;
        yield this.id;
        yield this.marker;
        yield this.xp;
        yield this.hidden;
        yield this.hit_dice;
        yield this.current_ac;
        yield this.rollHP;
    }

    static new(creature: Creature) {
        return new Creature(
            {
                ...creature,
                id: getId()
            },
            creature.initiative
        );
    }

    static from(creature: HomebrewCreature | SRDMonster) {
        const dexterity = creature.stats?.[1];
        const modifier = "modifier" in creature
            ? readCreatureModifier(creature.modifier)
            : Math.floor(((dexterity ?? 10) - 10) / 2);
        return new Creature({
            ...creature,
            modifier
        });
    }

    update(creature: HomebrewCreature) {
        this.name = creature.name;

        this.setModifier(creature.modifier);

        const hp = readCreatureHP(creature.hp);
        this.hpMissing = hp === undefined;
        this.current_max = this.max = hp ?? 0;

        if (this.hp > this.max) this.hp = this.max;

        this.current_ac = this.ac = creature.ac ?? undefined;
        this.note = creature.note;
        this.level = creature.level;
        this.player = creature.player;
        this.path = creature.path;
        this["statblock-link"] = creature["statblock-link"];

        this.marker = creature.marker;
        this.source = creature.source;
    }

    toProperties() {
        return { ...this };
    }

    toJSON(): CreatureState {
        const statusAmounts = Object.fromEntries([...this.status].flatMap(condition => {
            const amount = conditionAmount(condition);
            return amount === undefined ? [] : [[condition.name, amount]];
        }));
        return {
            name: this.name,
            display: this.display,
            initiative: this.initiative,
            manualOrder: this.manualOrder,
            static: this.static,
            modifier: this.modifier,
            hp: this.max,
            ...(this.hasHP ? {} : { hpMissing: true }),
            currentMaxHP: this.current_max,
            cr: this.cr,
            ac: this.ac,
            currentAC: this.current_ac,
            revealedAC: this.revealedAC || undefined,
            note: this.note,
            path: this.path,
            id: this.id,
            marker: this.marker,
            baseColor: this.baseColor,
            currentHP: this.hp,
            tempHP: this.temp,
            status: Array.from(this.status).map((c) => c.name),
            ...(Object.keys(statusAmounts).length ? { statusAmounts } : {}),
            autoUnconsciousName: this.autoUnconsciousName,
            enabled: this.enabled,
            level: this.level,
            player: this.player,
            builderPlaceholder: this.builderPlaceholder,
            xp: this.xp,
            active: this.active,
            hidden: this.hidden,
            friendly: this.friendly,
            "statblock-link": this["statblock-link"],
            hit_dice: this.hit_dice,
            rollHP: this.rollHP
        };
    }

    static fromJSON(state: CreatureState, plugin: InitiativeTracker) {
        const source = state.player && !state.builderPlaceholder
            ? plugin.getPlayerByName(state.name)
            : undefined;
        const { number, ...properties } = state;
        const creature = new Creature({ ...source?.creature, ...properties }, state.initiative);
        if (!creature.player && Number.isSafeInteger(number) && number >= 0) {
            creature.number = number;
        }
        creature.enabled = state.enabled ?? true;

        creature.temp = state.tempHP ? state.tempHP : 0;
        creature.current_max = state.currentMaxHP ?? creature.max;
        creature.hp = state.currentHP ?? creature.current_max;
        creature.current_ac = state.currentAC ?? creature.ac;
        creature.revealedAC = state.revealedAC === true;
        creature.manualOrder = state.manualOrder;
        for (const name of state.status ?? []) {
            const existing: Condition = plugin.data?.statuses?.find(condition => condition.name === name) ??
                Conditions.find(condition => condition.name === name) ??
                { name, description: null, id: getId() };
            const amount = state.statusAmounts?.[name];
            creature.addCondition(typeof amount === "number"
                ? { ...existing, hasAmount: true, amount }
                : { ...existing, amount: existing.startingAmount ?? existing.amount });
        }
        creature.autoUnconsciousName = [...creature.status].some(s => s.name === state.autoUnconsciousName)
            ? state.autoUnconsciousName : undefined;
        creature.active = state.active;
        creature.baseColor = state.baseColor;
        return creature;
    }
}
