import { Notice, normalizePath, TFile } from "obsidian";
import type InitiativeTracker from "../main";
import type { Creature } from "../utils/creature";
import { formatCondition } from "src/utils/conditions";

import { tracker } from "src/tracker/stores/tracker";
import type { UpdateLogMessage } from "./logger.types";

export interface LogState {
    name?: string;
    players: Creature[];
    creatures: Creature[];
    round: number;
}

export default class Logger {
    private logFile: string;
    private file: TFile;
    private generation = 0;
    private pending = Promise.resolve();
    private restoring?: Promise<void>;

    reset() {
        this.generation++;
        this.restoring = undefined;
        this.logging = false;
        this.logFile = undefined;
        this.file = undefined;
    }

    public async setLogFile(logFile: string) {
        const generation = ++this.generation;
        this.logFile = normalizePath(logFile);
        this.logging = false;
        this.file = undefined;
        const path = this.logFile;
        const file = (await this.adapter.exists(path))
            ? this.vault.getAbstractFileByPath(path)
            : await this.vault.create(path, "");
        if (!(file instanceof TFile)) throw new Error(`Combat log is not a file: ${path}`);
        if (generation !== this.generation) return;
        this.file = file;
        this.logging = true;
    }

    public getLogFile() {
        return this.logFile ?? "";
    }
    getFile(): TFile {
        return this.file;
    }
    constructor(public plugin: InitiativeTracker) {}
    get enabled() {
        return this.plugin.data.logging;
    }
    get folder() {
        return this.plugin.data.logFolder;
    }
    get vault() {
        return this.plugin.app.vault;
    }
    get adapter() {
        return this.plugin.app.vault.adapter;
    }
    logging = false;
    async new(logFile: string): Promise<void>;
    async new(state: LogState): Promise<void>;
    async new(param: string | LogState) {
        if (!this.enabled) return;

        if (typeof param == "string") {
            // A cold Add can log synchronously while the linked file opens.
            // Queue only the write, leaving the roster update synchronous.
            const opening = this.setLogFile(param);
            this.restoring = opening;
            try {
                await opening;
            } finally {
                if (this.restoring === opening) this.restoring = undefined;
            }
        } else {
            const generation = this.generation + 1;
            await this.setLogFile(
                `${this.folder}/${Date.now()} - ${param.name ?? "Combat"}.md`
            );
            if (generation !== this.generation || !this.file) return;
            const append = (...parts: string[]) => this.enqueue(generation, parts);
            await append(
                `**Combat started ${new Date().toLocaleString()}**\n\n`
            );
            await append("## Players");
            await append("| Player | Initiative | HP | Statuses |");
            await append("| --- | :-: | :-: | :-: |");
            for (const player of param.players.sort(
                (a, b) => b.initiative - a.initiative
            )) {
                await append(
                    "|",
                    player.getName().replace("|", "\\|"),
                    "|",
                    player.initiative.toString(),
                    "|",
                    player.hasHP ? `${player.hp}/${player.current_max}` : "-",
                    "|",
                    [
                        ...(player.status.size
                            ? [...player.status].map(formatCondition)
                            : ["-"])
                    ]
                        .join(", ")
                        .replace("|", "\\|"),
                    "|"
                );
            }
            await append("## Creatures");
            await append("| Creature | Initiative  | HP | Statuses |");
            await append("| --- | :-: | :-: | :-: |");
            for (const creature of param.creatures.sort(
                (a, b) => b.initiative - a.initiative
            )) {
                await append(
                    "|",
                    creature.getName().replace("|", "\\|"),
                    "|",
                    creature.initiative.toString(),
                    "|",
                    creature.hasHP ? `${creature.hp}/${creature.current_max}` : "-",
                    "|",
                    [
                        ...(creature.status.size
                            ? [...creature.status].map(formatCondition)
                            : ["-"])
                    ]
                        .join(", ")
                        .replace("|", "\\|"),
                    "|"
                );
            }

            await append("\n\n## Combat Log");
            await append(`\n### Round ${param.round}`);
            if (this.plugin.data.roundSummaries) this.logRoster(tracker.getOrderedCreatures());
            const order = tracker.getOrderedCreatures();
            const first = order.find(row => row.enabled && row.active) ?? order.find(row => row.enabled);
            if (first) await append(`\n##### ${first.getName()}'s turn`);
        }
    }
    private enqueue(generation: number, message: string[]) {
        const opening = this.restoring;
        const operation = this.pending.then(async () => {
            if (opening !== undefined) await opening;
            if (generation !== this.generation || !this.file) return;
            let file = this.file;
            const exists = await this.adapter.exists(this.logFile);
            if (generation !== this.generation) return;
            if (!exists) {
                file = await this.vault.create(this.logFile, "");
                if (generation !== this.generation) return;
                this.file = file;
            }
            await this.vault.append(file, `${message.join(" ")}\n`);
        });
        // Keep later writes available after one failed append.
        this.pending = operation.catch(() => {});
        return operation;
    }

    private get canLog() {
        return this.enabled && (this.file !== undefined || this.restoring !== undefined);
    }

    log(...message: string[]) {
        if (!this.canLog) return;
        this.enqueue(this.generation, message).catch((error: unknown) => {
            console.error("Initiative Tracker could not write to the combat log.", error);
            new Notice("Could not write to the combat log.");
        });
    }
    public join(strings: string[], joiner: string = "and") {
        if (strings.length == 1) {
            return strings[0];
        }
        return `${strings.slice(0, -1).join(", ")} ${joiner} ${strings.slice(
            -1
        )}`;
    }
    logRoster(roster: Creature[]) {
        if (!this.canLog || !roster.length) return;
        this.log(roster.map(c => {
            const conditions = [...c.status].map(formatCondition).join(", ") || "no conditions";
            const temp = c.temp ? ` (+${c.temp} temporary)` : "";
            const hp = c.hasHP ? `${c.hp}/${c.current_max}` : "-";
            return `- ${c.getName()} · initiative ${c.initiative} · ${hp} HP${temp} · ${conditions}`.replace(/[\r\n]+/g, " ");
        }).join("\n"));
    }

    logUpdate(messages: UpdateLogMessage[]) {
        const toLog: string[] = [];
        for (const message of messages) {
            const perCreature: string[] = [];
            if (message.hp) {
                if (message.temp) {
                    perCreature.push(
                        `${message.name} ${message.hp > 0 ? "gained" : "lost"} ${Math.abs(message.hp)} temporary HP`
                    );
                } else if (message.hp < 0) {
                    const damage = message.max ? "max HP damage" : "damage";
                    perCreature.push(`${message.name} took ${-message.hp} ${damage}`);
                    if (message.depletedHP !== undefined) perCreature.push(`and dropped to ${message.depletedHP} HP`);
                    if (message.automaticCondition) {
                        perCreature.push(message.automaticCondition.knockedUnconscious
                            ? "and was knocked unconscious"
                            : `and took ${message.automaticCondition.name} status`);
                    }
                } else if (message.max) {
                    perCreature.push(`${message.name} gained ${message.hp} max HP`);
                } else if (message.hp > 0) {
                    perCreature.push(
                        `${
                            message.name
                        } was healed for ${message.hp.toString()} HP`
                    );
                }
            }
            if (message.ac) {
                if (perCreature.length && !message.status) {
                    perCreature.push("and");
                } else if (perCreature.length) {
                    perCreature.push(",");
                }

                if (message.ac_add) {
                    perCreature.push(
                        `${message.name} added ${message.ac} to AC`
                    );
                } else {
                    perCreature.push(
                        `${message.name} AC set to ${
                            message.ac ? message.ac : "be blank"
                        }`
                    );
                }
            }
            if (message.status) {
                if (perCreature.length) {
                    perCreature.push("and");
                } else {
                    perCreature.push(message.name);
                }
                let status;
                if (message.status.length > 1) {
                    status = [
                        message.status
                            .slice(0, message.status.length - 1)
                            .join(", ")
                    ];
                    status.push(message.status[message.status.length - 1]);
                } else {
                    status = [message.status[0]];
                }
                if (message.saved) {
                    perCreature.push(`saved against ${status.join(" and ")}`);
                } else {
                    perCreature.push(`took ${status.join(" and ")} status`);
                }
            }
            if (message.remove_status) {
                if (perCreature.length) {
                    perCreature.push("and");
                } else {
                    perCreature.push(message.name);
                }
                let status;
                if (message.remove_status.length > 1) {
                    status = [
                        message.remove_status
                            .slice(0, message.remove_status.length - 1)
                            .join(", ")
                    ];
                    status.push(message.remove_status[message.remove_status.length - 1]);
                } else {
                    status = [message.remove_status[0]];
                }
                perCreature.push(`relieved of ${status.join(" and ")} status`);
            }
            if (perCreature.length) toLog.push(perCreature.join(" "));
        }
        if (toLog.length) this.log(`${toLog.join(". ")}.`);
    }
}
