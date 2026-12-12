import { Creature, getId, parsePlayerLevel, playerIdentity } from "src/utils/creature";
import type InitiativeTracker from "../../main";
import {
    derived,
    get,
    type Updater,
    writable
} from "svelte/store";
import { sharesInitiative } from "src/utils/shared-initiative";
import { Notice, Platform, TFile, type Workspace } from "obsidian";
import type { UpdateLogMessage } from "src/logger/logger.types";
import type { Condition } from "src/types/creatures";
import type { InitiativeTrackerData } from "src/settings/settings.types";
import { validateEncounterState, type InitiativeViewState } from "../view.types";
import {
    OVERFLOW_TYPE,
    RESOLVE_TIES,
    RollPlayerInitiativeBehavior,
    getRpgSystem
} from "src/utils";
import type Logger from "../../logger/logger";
import { isValidHpMultiplier } from "src/utils/hp-multiplier";
import { formatCondition } from "src/utils/conditions";

type HPUpdate = {
    saved: boolean;
    resist: boolean;
    customMod: number | string;
    amount?: string;
};
type CreatureUpdate = {
    hp?: number;
    ac?: number | string;
    current_ac?: number | string;
    initiative?: number;
    name?: string;
    marker?: string;
    baseColor?: string | null;
    temp?: number;
    max?: number;
    status?: Condition[];
    remove_status?: Condition[];
    hidden?: boolean;
    enabled?: boolean;
    //this is so dirty
    set_hp?: number;
    set_max_hp?: number;
};
type CreatureUpdates = { creature: Creature; change: CreatureUpdate };
type LoggedCreatureUpdate = CreatureUpdates & { message: UpdateLogMessage };
const modifier = Platform.isMacOS ? "Meta" : "Control";

function reportLogFailure(error: unknown) {
    console.error("Initiative Tracker could not open the combat log.", error);
    new Notice("Could not open the combat log. The battle is available in the tracker.");
}

function createTracker() {
    let ownerWorkspace: Workspace;
    const creatures = writable<Creature[]>([]);
    const updating = writable<Map<Creature, HPUpdate>>(new Map());
    const updateTarget = writable<"ac" | "hp">();
    const quickHealth = writable<{ creature: Creature; anchor: HTMLElement } | null>(null);
    const updateSession = writable<{ focusConditions: boolean } | null>(null);
    const dragEnabled = writable<boolean>(false);
    const { subscribe, set, update } = creatures;

    const $logFile = writable<TFile | null>();

    let _logger: Logger;

    const $round = writable<number>(1);
    const $state = writable<boolean>(false);
    const setState = (state: boolean) => {
        $state.set(state);
        if (state) {
            if (!_logger?.logging) {
                _logger
                    ?.new({
                        name: get($name),
                        players: current_order.filter((c) => c.player),
                        creatures: current_order.filter((c) => !c.player),
                        round: get($round)
                    })
                    .then(() => {
                        $logFile.set(_logger.getFile());
                    })
                    .catch(reportLogFailure);
            } else {
                _logger?.log(`Combat re-started`);
            }
        } else {
            _logger?.log("Combat stopped");
        }
        updateAndSave((creatures) => {
            if (creatures.length && !creatures.find((c) => c.active)) {
                current_order[0].active = true;
            }
            return creatures;
        });
    };
    const $name = writable<string | null>();
    const $party = writable<string | null>();

    const data = writable<InitiativeTrackerData>();
    const descending = derived(data, (data) => {
        return data.descending;
    });
    let _settings: InitiativeTrackerData | null;
    
    let current_order: Creature[] = [];
    const tieBreakers = new WeakMap<Creature, number>();
    const tieBreaker = (creature: Creature) => {
        const prior = tieBreakers.get(creature);
        if (prior !== undefined) return prior;
        const value = Math.random();
        tieBreakers.set(creature, value);
        return value;
    };
    const ordered = derived([creatures, data], ([values, data]) => {
        const sort = [...values];
        sort.sort((a, b) => {
            /* Order creatures in this order:
               1. By initiative
               2. By manual order (drag & drop)
               3. According to the resolveTies setting */
            if (a.initiative != b.initiative) {
                return data.descending
                ? b.initiative - a.initiative
                : a.initiative - b.initiative;
            }
            
            if (
                a.manualOrder !== null && a.manualOrder !== undefined && 
                b.manualOrder !== null && b.manualOrder !== undefined && 
                a.manualOrder !== b.manualOrder
            ) {
                const aOrder = a.manualOrder || 0;
                const bOrder = b.manualOrder || 0;
                return aOrder - bOrder;
            }
            
            switch (_settings.resolveTies) {
                case RESOLVE_TIES.random:
                    return tieBreaker(a) - tieBreaker(b);
                case RESOLVE_TIES.playerFirst:
                    return Number(Boolean(b.player)) - Number(Boolean(a.player));
                case RESOLVE_TIES.npcFirst:
                    return Number(Boolean(a.player)) - Number(Boolean(b.player));
                default:
                    return 0;
            }
            
        });
        current_order = sort;
        return sort;
    });

    const logReinforcements = (items: Creature[]) => {
        if (!_settings.roundSummaries || !_logger?.enabled || !items.length) return;
        _logger.log(_logger.join(items.map(c => `${c.getName()} (initiative ${c.initiative})`)), "added to the combat.");
    };

    const logNewInitiative = (creature: Creature) => {
        _logger?.log(
            `${creature.getName()} initiative changed to ${creature.initiative}`
        );
    };

    function shareAC(rows: Creature[], target: Creature, visible: boolean) {
        const mode = _settings.playerViewAC;
        if (mode !== "individual" && mode !== "sameName") return;
        if (target.player || target.friendly || target.hidden || !target.enabled) return;
        for (const row of rows) {
            if (row.player || row.friendly || row.hidden || !row.enabled) continue;
            if (row === target || (mode === "sameName" && row.name === target.name)) {
                row.revealedAC = visible;
            }
        }
    }

    const performCreatureUpdate = (
        creatures: Creature[],
        ...updates: CreatureUpdates[]
    ) => {
        let assignNumbers = false;
        for (const { creature, change } of updates) {
            if (Number.isFinite(change.initiative)) {
                creature.initiative = Number(change.initiative);
                logNewInitiative(creature);
            }
            if (change.name && change.name !== creature.name) {
                const previousName = creature.getBaseName();
                creature.name = change.name;
                if (!creature.player && creature.getBaseName() !== previousName) {
                    creature.number = undefined;
                    assignNumbers = true;
                }
            }
            if (change.hp) {
                // Reduce temp HP first
                change.hp = Number(change.hp);
                if (change.hp < 0 && creature.temp > 0) {
                    const remaining = creature.temp + change.hp;
                    creature.temp = Math.max(0, remaining);
                    change.hp = Math.min(0, remaining);
                }
                // Clamp HP at 0 if clamp is enabled in settings
                if (_settings.clamp && creature.hp + change.hp < 0) {
                    change.hp = -creature.hp;
                }
                // Handle overflow healing according to settings
                if (
                    change.hp > 0 &&
                    change.hp + creature.hp > creature.current_max
                ) {
                    switch (_settings.hpOverflow) {
                        case OVERFLOW_TYPE.ignore:
                            change.hp = Math.max(
                                creature.current_max - creature.hp,
                                0
                            );
                            break;
                        case OVERFLOW_TYPE.temp:
                            // Gives temp a value, such that it will be set later
                            change.temp =
                                change.hp -
                                Math.min(creature.current_max - creature.hp, 0);
                            change.hp -= change.temp;
                            break;
                        case OVERFLOW_TYPE.current:
                            break;
                    }
                }
                const previousHP = creature.hp;
                creature.hp += change.hp;
                if (creature.hp < previousHP) shareAC(creatures, creature, true);
                creature.syncUnconscious(previousHP, _settings.autoStatus, _settings.autoRemoveUnconscious,
                    _settings.statuses.find(s => s.id === _settings.unconsciousId));
            }
            if (change.max) {
                creature.current_max = Math.max(
                    0,
                    creature.current_max + change.max
                );
                if (
                    creature.hp >= creature.current_max &&
                    _settings.hpOverflow !== OVERFLOW_TYPE.current
                ) {
                    creature.hp = creature.current_max;
                }
            }
            if (change.set_hp) {
                creature.hp = change.set_hp;
            }
            if (change.set_max_hp) {
                creature.current_max = creature.max = change.set_max_hp;
            }
            if (change.ac) {
                creature.current_ac = creature.ac = change.ac;
            }
            if (change.temp) {
                let baseline = 0;
                if (_settings.additiveTemp) {
                    baseline = creature.temp;
                }
                if (change.temp > 0) {
                    creature.temp = Math.max(
                        creature.temp,
                        baseline + change.temp
                    );
                } else {
                    creature.temp = Math.max(0, creature.temp + change.temp);
                }
            }
            if (change.marker) {
                creature.marker = change.marker;
            }
            if ("baseColor" in change) {
                creature.baseColor = change.baseColor ?? undefined;
            }
            if (change.status?.length) {
                for (const status of change.status) {
                    creature.addCondition(status);
                }
            }
            if (change.remove_status?.length) {
                for (const status of change.remove_status) {
                    creature.removeCondition(status);
                }
            }
            if ("hidden" in change) {
                creature.hidden = change.hidden!;
                _logger.log(
                    `${creature.getName()} ${
                        creature.hidden ? "hidden" : "revealed"
                    }`
                );
            }
            if ("enabled" in change) {
                creature.enabled = change.enabled!;
                _logger.log(
                    `${creature.getName()} ${
                        creature.enabled ? "enabled" : "disabled"
                    }`
                );
            }
            if (!creatures.includes(creature)) {
                creatures.push(creature);
                assignNumbers = true;
            }
        }
        if (assignNumbers) setNumbers(creatures);
        return creatures;
    };
    const updateCreatures = (...updates: CreatureUpdates[]) =>
        updateAndSave((creatures) => {
            return performCreatureUpdate(creatures, ...updates);
        });

    const applyLoggedUpdates = (...updates: LoggedCreatureUpdate[]) => {
        const before = updates.map(({ creature }) => ({
            hp: creature.hp, automaticCondition: creature.autoUnconsciousName
        }));
        updateCreatures(...updates);
        const messages = updates.map(({ creature, message }, index) => {
            const applied = creature.autoUnconsciousName;
            if (message.hp < 0 && !message.temp && creature.hp <= 0 &&
                applied && applied !== before[index].automaticCondition) {
                const condition = [...creature.status].find(status => status.name === applied);
                if (condition) {
                    message.automaticCondition = {
                        name: formatCondition(condition),
                        knockedUnconscious: before[index].hp > 0 && condition.name === "Unconscious"
                    };
                }
            }
            if (_settings.roundSummaries && before[index].hp > 0 && creature.hp <= 0) {
                message.depletedHP = creature.hp;
            }
            return message;
        });
        _logger?.logUpdate(messages);
    };

    const getEncounterState = (): InitiativeViewState => {
        const active = get($state);
        return {
            creatures: (active ? get(ordered) : get(creatures)).map((creature, index) => {
                const row = creature.toJSON();
                if (active) row.manualOrder = index;
                if (!creature.player && creature.number != null) row.number = creature.number;
                return row;
            }),
            state: active,
            name: get($name),
            round: get($round),
            logFile: _logger?.getLogFile() ?? null,
            rollHP: false
        };
    };

    const trySave = () => {
        ownerWorkspace?.trigger(
            "initiative-tracker:save-state",
            getEncounterState()
        );
    };

    function updateAndSave(updater: Updater<Creature[]>): void {
        update(updater);
        trySave();
    }

    const setNumbers = (list: Creature[]) => {
        const groups = new Map<string, Creature[]>();
        const usedNames = new Set<string>();
        for (const creature of list) {
            if (creature.player || creature.number != null) usedNames.add(creature.getName());
            if (creature.player) continue;
            const name = creature.getBaseName();
            const group = groups.get(name) ?? [];
            group.push(creature);
            groups.set(name, group);
        }

        // Reserve unique names before generating suffixes, including explicit aliases such as “Wolf 1”.
        for (const [name, group] of groups) {
            if (group.length === 1 && group[0].number == null && !usedNames.has(name)) {
                group[0].number = 0;
                usedNames.add(name);
            }
        }

        const nextNumber = (number: number) => number < Number.MAX_SAFE_INTEGER ? number + 1 : 1;
        for (const [name, group] of groups) {
            const highest = group.reduce((number, creature) => Math.max(number, creature.number ?? 0), 0);
            let number = nextNumber(highest);
            for (const creature of group) {
                if (creature.number != null) continue;
                while (usedNames.has(`${name} ${number}`)) number = nextNumber(number);
                creature.number = number;
                usedNames.add(creature.getName());
                number = nextNumber(number);
            }
        }
    };

    function rollIntiative(
        plugin: InitiativeTracker,
        creatures: Creature[]
    ): Creature[] {
        const rolled: Creature[] = [];
        for (let creature of creatures) {
            tieBreakers.delete(creature);
            if (creature.static && Number.isFinite(creature.initiative)) continue;
            creature.active = false;
            if (
                creature.player &&
                plugin.data.rollPlayerInitiatives ==
                    RollPlayerInitiativeBehavior.Never
            )
                continue;
            if (
                creature.player &&
                plugin.data.rollPlayerInitiatives ==
                    RollPlayerInitiativeBehavior.SetToZero
            ) {
                creature.initiative = 0;
            } else {
                const shared = plugin.data.condense && rolled.find(other => sharesInitiative(other, creature));
                creature.initiative = shared ? shared.initiative : plugin.getInitiativeValue(creature.modifier);
                rolled.push(creature);
            }
            creature.manualOrder = null;
        }
        return creatures;
    }

    return {
        subscribe,
        set,

        data,
        setData: (settings: InitiativeTrackerData, workspace?: Workspace) => {
            if (workspace) ownerWorkspace = workspace;
            _settings = settings;
            data.set(settings);
            dragEnabled.set(settings.dragEnabled ?? false);
        },

        getLogger: () => _logger,

        setLogger: (logger: Logger) => {
            _logger = logger;
        },

        updating,
        updateTarget,
        quickHealth,
        updateSession,
        openQuickHealth: (creature: Creature, anchor: HTMLElement) => {
            updating.set(new Map());
            updateTarget.set(null);
            updateSession.set(null);
            quickHealth.set({ creature, anchor });
        },
        openEffect: (creature: Creature, focusConditions = false, target: "hp" | "ac" = "hp") => {
            quickHealth.set(null);
            updating.set(new Map([[creature, { saved: false, resist: false, customMod: "1" }]]));
            updateTarget.set(target);
            updateSession.set({ focusConditions });
        },
        applyQuickHealth: (amount: number, heal = false) => {
            const session = get(quickHealth);
            if (!session || !get(creatures).includes(session.creature) ||
                !Number.isSafeInteger(amount) || amount <= 0) return false;
            const { creature } = session;
            const hp = heal ? amount : -amount;
            quickHealth.set(null);
            applyLoggedUpdates({ creature, change: { hp }, message: {
                name: creature.getName(), hp, temp: false, max: false,
                status: null, remove_status: null, saved: false, ac: null, ac_add: false
            } });
            return true;
        },
        dragEnabled,
        updateCreatures,
        setACVisibility: (target: Creature, visible: boolean) =>
            updateAndSave(rows => {
                shareAC(rows, target, visible);
                return rows;
            }),
        updateCreatureByName: (name: string, change: CreatureUpdate) =>
            updateAndSave((creatures) => {
                const creature = creatures.find((c) => c.name == name);
                if (creature) {
                    if (!isNaN(Number(change.hp))) {
                        creature.hp = change.hp;
                    }
                    if (change.max) {
                        creature.current_max = Math.max(
                            0,
                            creature.current_max + change.max
                        );
                        if (
                            creature.hp >= creature.current_max &&
                            _settings.hpOverflow !== OVERFLOW_TYPE.current
                        ) {
                            creature.hp = creature.current_max;
                        }
                    }
                    if (change.temp) {
                        let baseline = 0;
                        if (_settings.additiveTemp) {
                            baseline = creature.temp;
                        }
                        if (change.temp > 0) {
                            creature.temp = Math.max(
                                creature.temp,
                                baseline + change.temp
                            );
                        } else {
                            creature.temp = Math.max(
                                0,
                                creature.temp + change.temp
                            );
                        }
                    }
                    if (change.marker) {
                        creature.marker = change.marker;
                    }
                    if (
                        typeof change.ac == "string" ||
                        !isNaN(Number(change.ac))
                    ) {
                        creature.ac = creature.current_ac = change.ac;
                    }
                    if (
                        typeof change.current_ac == "string" ||
                        !isNaN(Number(change.current_ac))
                    ) {
                        creature.current_ac = change.ac;
                    }
                    if (!isNaN(Number(change.initiative))) {
                        creature.initiative = change.initiative;
                    }
                    if (typeof change.name === "string" && change.name !== creature.name) {
                        const previousName = creature.getBaseName();
                        creature.name = change.name;
                        if (!creature.player && creature.getBaseName() !== previousName) {
                            creature.number = undefined;
                            setNumbers(creatures);
                        }
                    }
                    if ("hidden" in change) {
                        creature.hidden = change.hidden;
                    }
                    if ("enabled" in change) {
                        creature.enabled = change.enabled;
                    }
                    if (Array.isArray(change.status) && change.status?.length) {
                        for (const status of change.status) {
                            if (typeof status == "string") {
                                let cond = _settings.statuses.find(
                                    (c) => c.name == status
                                ) ?? {
                                    name: status,
                                    description: "",
                                    id: getId()
                                };
                                creature.addCondition(cond);
                            } else if (
                                typeof status == "object" &&
                                status.name?.length
                            ) {
                                creature.addCondition(status);
                            }
                        }
                    }
                }

                return creatures;
            }),

        players: derived(ordered, (creatures) =>
            creatures.filter((c) => c.player)
        ),

        setUpdate: (creature: Creature, evt?: MouseEvent) =>
            updating.update((creatures) => {
                if (creatures.has(creature)) {
                    creatures.delete(creature);
                } else {
                    creatures.set(creature, {
                        saved: evt?.getModifierState("Shift") ?? false,
                        resist: evt?.getModifierState(modifier) ?? false,
                        customMod: evt?.getModifierState("Alt") ? "2" : "1"
                    });
                }
                return creatures;
            }),
        doUpdate: (
            toAddString: string,
            statuses: Condition[],
            ac: string,
            removeStatuses: Condition[] = [],
            healing = false
        ) =>
            updating.update((updatingCreatures) => {
                if ([...updatingCreatures.values()].some((entry) => !isValidHpMultiplier(entry.customMod))) {
                    return updatingCreatures;
                }
                const updates: LoggedCreatureUpdate[] = [];

                updatingCreatures.forEach((entry, creature) => {
                    const targetAmount = healing && entry.amount?.trim() ? `-${entry.amount}` : toAddString;
                    const roundHalf = !targetAmount.includes(".");
                    const change: CreatureUpdate = {};
                    const modifier =
                        (entry.saved && !healing ? 0.5 : 1) *
                        (entry.resist && !healing ? 0.5 : 1) *
                        Number(entry.customMod);
                    const message: UpdateLogMessage = {
                        name: creature.getName(),
                        hp: null,
                        temp: false,
                        max: false,
                        status: null,
                        remove_status: null,
                        saved: false,
                        ac: null,
                        ac_add: false
                    };

                    if (targetAmount.charAt(0) == "t") {
                        let toAdd = Number(targetAmount.slice(1));
                        message.hp = toAdd;
                        message.temp = true;
                        change.temp = toAdd;
                    } else {
                        const maxHpDamage = targetAmount.charAt(0) === "m";
                        let toAdd = Number(targetAmount.slice(+maxHpDamage));
                        toAdd =
                            -1 *
                            Math.sign(toAdd) *
                            (modifier === 0 ? 0 : Math.max(Math.abs(toAdd) * modifier, 1));
                        toAdd = roundHalf ? Math.trunc(toAdd) : toAdd;
                        message.hp = toAdd;
                        if (maxHpDamage) {
                            message.max = true;
                            change.max = toAdd;
                        }
                        change.hp = toAdd;
                    }
                    if (statuses.length) {
                        message.status = statuses.map(formatCondition);
                        if (!entry.saved || healing) {
                            change.status = statuses;
                        } else {
                            message.saved = true;
                        }
                    }
                    if (removeStatuses.length) {
                        message.remove_status = removeStatuses.map(s => s.name);
                        change.remove_status = [...creature.status].filter(s =>
                            removeStatuses.some(selected => selected.name === s.name));
                    }
                    if (ac) {
                        if (ac.charAt(0) == "+" || ac.charAt(0) == "-") {
                            const current_ac = parseInt(
                                String(creature.current_ac)
                            );
                            if (isNaN(current_ac)) {
                                creature.current_ac = creature.current_ac + ac;
                            } else {
                                creature.current_ac = current_ac + parseInt(ac);
                            }
                            message.ac_add = true;
                        } else {
                            creature.current_ac = ac.slice(
                                Number(ac.charAt(0) == "\\")
                            );
                        }
                        message.ac = ac.slice(Number(ac.charAt(0) == "\\"));
                    }
                    updates.push({ creature, change, message });
                });
                applyLoggedUpdates(...updates);
                updatingCreatures.clear();
                return updatingCreatures;
            }),
        clearUpdate: () =>
            updating.update((updates) => {
                updates.clear();
                return updates;
            }),

        round: $round,

        name: $name,

        sort: descending,

        party: $party,
        setParty: (party: string, plugin: InitiativeTracker) =>
            updateAndSave((creatures) => {
                const currentPlayers = new Map(creatures.filter((creature) => creature.player)
                    .map((creature) => [playerIdentity(creature), creature]));
                const players = plugin.getPlayersForParty(party).map((creature) => currentPlayers.get(playerIdentity(creature)) ?? creature);
                const next = [...creatures.filter((creature) => !creature.player), ...players];
                if (get($state) && next.length && !next.some((creature) => creature.active)) {
                    const activeIndex = current_order.findIndex((creature) => creature.active);
                    const remainingTurns = [...current_order.slice(activeIndex + 1), ...current_order.slice(0, Math.max(0, activeIndex))];
                    const successor = remainingTurns.find((creature) => next.includes(creature) && creature.enabled) ?? next.find((creature) => creature.enabled);
                    if (successor) successor.active = true;
                }
                $party.set(party);
                return next;
            }),

        state: $state,
        getState: () => get($state),
        toggleState: () => {
            setState(!get($state));
        },
        setState,

        goToNext: () =>
            updateAndSave((creatures) => {
                const current = current_order.findIndex((c) => {
                    return c.active;
                });
                if (current == -1) {
                    current_order[0].active = true;
                } else {
                    let next;
                    let nextIndex = current;
                    do {
                        nextIndex =
                            (((nextIndex + 1) % current_order.length) +
                                current_order.length) %
                            current_order.length;
                        next = current_order[nextIndex];
                        if (nextIndex == current) {
                            break;
                        }
                    } while (!next.enabled);

                    if (next) {
                        current_order[current].active = false;
                        if (nextIndex < current) {
                            const round = get($round) + 1;
                            $round.set(round);

                            for (const creature of creatures) {
                                creature.status = new Set(
                                    [...creature.status].filter(
                                        (s) => !s.resetOnRound
                                    )
                                );
                            }

                            _logger?.log("###", `Round ${round}`);
                            if (_settings.roundSummaries) _logger?.logRoster(current_order);
                        }
                        _logger?.log("#####", `${next.getName()}'s turn`);
                        next.active = true;
                    }
                }
                return creatures;
            }),
        goToPrevious: () =>
            updateAndSave((creatures) => {
                const current = current_order.findIndex((c) => {
                    return c.active;
                });
                if (current == 0 && get($round) == 1) return creatures;

                if (current == -1) {
                    current_order[0].active = true;
                } else {
                    let prev;
                    let prevIndex = current;
                    do {
                        prevIndex =
                            (((prevIndex - 1) % current_order.length) +
                                current_order.length) %
                            current_order.length;
                        prev = current_order[prevIndex];
                        if (prevIndex == current) {
                            break;
                        }
                    } while (!prev.enabled);

                    if (prev) {
                        current_order[current].active = false;
                        if (prevIndex > current) {
                            const round = get($round) - 1;
                            $round.set(round);
                            for (const creature of creatures) {
                                creature.status = new Set(
                                    [...creature.status].filter(
                                        (s) => !s.resetOnRound
                                    )
                                );
                            }
                            _logger?.log("###", `Round ${round}`);
                        }
                        _logger?.log("#####", `${prev.getName()}'s turn`);
                        prev.active = true;
                    }
                }
                return creatures;
            }),

        ordered,

        reorder: (order: Creature[], droppedId: string) => {
            const current = get(ordered);
            const index = order.findIndex((creature) => creature.id === droppedId);
            const members = new Set(order);
            // A drag started on a different roster cannot overwrite the current battle.
            if (index < 0 || order.length !== current.length || members.size !== current.length ||
                current.some((creature) => !members.has(creature)) ||
                current.every((creature, position) => creature === order[position])) return;

            updateAndSave(() => {
                const dropped = order[index];
                dropped.initiative = (order[index + 1] ?? order[index - 1]).initiative;
                logNewInitiative(dropped);
                order.forEach((creature, position) => { creature.manualOrder = position; });
                return order;
            });
        },

        add: async (
            plugin: InitiativeTracker,
            roll: boolean = plugin.data.rollHP,
            ...items: Creature[]
        ) => {
            if (!plugin.prepareTrackerAdd()) return;
            const players = new Set(get(creatures).filter(c => c.player).map(playerIdentity));
            items = items.filter(c => {
                if (!c.player) return true;
                const key = playerIdentity(c);
                if (players.has(key)) return false;
                players.add(key);
                return true;
            });
            if (!items.length) return;
            updateAndSave((creatures) => {
                if (plugin.canUseDiceRoller && roll) {
                    setCreatureHP(items, plugin);
                }

                creatures.push(...items);
                const toRoll: Creature[] = [];
                if (!_settings.condense) {
                    toRoll.push(...items);
                } else {
                    for (const creature of items) {
                        const existing = current_order.find((c) =>
                            c !== creature && sharesInitiative(c, creature)
                        );
                        if (existing) {
                            creature.initiative = existing.initiative;
                        } else {
                            toRoll.push(creature);
                        }
                    }
                }
                rollIntiative(plugin, toRoll);
                setNumbers(creatures);
                if (_settings.roundSummaries) logReinforcements(items);
                else _logger?.log(
                    _logger?.join(items.map((c) => c.getName())),
                    "added to the combat."
                );
                return creatures;
            });
        },
        addPrepared: (plugin: InitiativeTracker, rollHP: boolean, ...items: Creature[]) => updateAndSave((creatures) => {
            if (plugin.canUseDiceRoller && rollHP) setCreatureHP(items, plugin);
            items.forEach(c => { c.active = false; });
            creatures.push(...items);
            setNumbers(creatures);
            logReinforcements(items);
            return creatures;
        }),
        remove: (...items: Creature[]) =>
            updateAndSave((creatures) => {
                creatures = creatures.filter((m) => !items.includes(m));

                _logger?.log(
                    _logger?.join(items.map((c) => c.getName())),
                    "removed from the combat."
                );
                return creatures;
            }),
        replace: (old: Creature, replacer: Creature, previousName = old.getBaseName()) => {
            updateAndSave((creatures) => {
                if (!replacer.player) {
                    replacer.number = replacer.getBaseName() === previousName ? old.number : undefined;
                }
                creatures.splice(creatures.indexOf(old), 1, replacer);
                setNumbers(creatures);
                return creatures;
            });
        },
        changeCondition(creature: Creature, condition: Condition, amount?: number) {
            if (!get(creatures).includes(creature) || !creature.status.has(condition)) return;
            if (amount !== undefined && (!condition.hasAmount || !Number.isFinite(amount))) return;
            if (amount === undefined || amount <= 0) {
                creature.removeCondition(condition);
                _logger?.log(creature.getName(), "relieved of", condition.name, "status.");
            } else {
                condition.amount = amount;
                _logger?.log(creature.getName(), "changed", condition.name, "to", formatCondition(condition) + ".");
            }
            updateAndSave(rows => rows);
        },
        update: () => update((c) => c),
        updateAndSave: () => updateAndSave((c) => c),
        roll: (plugin: InitiativeTracker) =>
            updateAndSave((creatures) => {
                rollIntiative(plugin, creatures);
                return creatures;
            }),
        new: (plugin: InitiativeTracker, state?: InitiativeViewState, { useSavedRoster = false, persist = true } = {}) => {
            if (state !== undefined) validateEncounterState(state);

            const existingPlayers = get(creatures).filter((creature) => creature.player);
            let next = existingPlayers;
            let party = get($party);
            if (state) {
                const roster = new Map<string, Creature>();
                next = state.creatures.flatMap((saved) => {
                    if (!saved.player) return [Creature.fromJSON(saved, plugin)];
                    const key = playerIdentity(saved);
                    if (roster.has(key)) return [];
                    const existing = useSavedRoster ? undefined : existingPlayers.find((player) => playerIdentity(player) === key);
                    const restored = existing ?? Creature.fromJSON(saved, plugin);
                    roster.set(key, restored);
                    return [restored];
                });
                if (useSavedRoster) {
                    const matchingParty = plugin.data.parties.find((entry) =>
                        entry.players.length === roster.size && entry.players.every((name) => roster.has(playerIdentity({ name })))
                    );
                    party = matchingParty?.name ?? null;
                } else {
                    for (const player of [...existingPlayers, ...(party ? plugin.getPlayersForParty(party) : [])]) {
                        const key = playerIdentity(player);
                        if (roster.has(key)) continue;
                        roster.set(key, player);
                        next.push(player);
                    }
                }
            }
            if (!state || (!state.state && state.roll)) rollIntiative(plugin, next);
            const rollHP = state?.rollHP ?? (state?.roll ? plugin.data.rollHP : false);
            if (plugin.canUseDiceRoller && !state?.state && rollHP) {
                setCreatureHP(next.filter(creature => !creature.player || creature.rollHP === true), plugin);
            }
            setNumbers(next);

            quickHealth.set(null);
            updating.set(new Map());
            updateTarget.set(null);
            updateSession.set(null);
            $round.set(state?.round ?? 1);
            $state.set(state?.state ?? false);
            $name.set(state?.name ?? null);
            $party.set(party);
            set(next);

            if (_logger) {
                const logger = _logger;
                $logFile.set(null);
                logger.reset();
                if (state?.logFile && !state.newLog) {
                    logger.new(state.logFile)
                        .then(() => $logFile.set(logger.getFile()))
                        .catch(reportLogFailure);
                }
            }
            if (persist) trySave();
        },
        reset: () =>
            updateAndSave((creatures) => {
                for (let creature of creatures) {
                    creature.current_ac = creature.ac;
                    creature.hp = creature.current_max = creature.max;
                    creature.revealedAC = false;
                    creature.enabled = true;
                    creature.status.clear();
                    creature.autoUnconsciousName = undefined;
                }
                _logger?.log("Encounter HP & Statuses reset");
                return creatures;
            }),

        getOrderedCreatures: () => get(ordered),
        logUpdate: (messages: UpdateLogMessage[]) => _logger?.logUpdate(messages),
        logNewInitiative,
        logFile: $logFile,

        getEncounterState,

        updateState: () => update((c) => c),

        difficulty: (plugin: InitiativeTracker) =>
            derived([creatures, data], ([values]) => {
                const players: number[] = [];
                const creatureMap = new Map<Creature, number>();
                const rpgSystem = getRpgSystem(plugin);

                for (const creature of values) {
                    if (!creature.enabled) continue;
                    if (creature.friendly) continue;
                    if (creature.player) {
                        const level = parsePlayerLevel(creature.level);
                        if (level !== undefined) players.push(level);
                        continue;
                    }
                    // Group by inputs used by the difficulty calculators, not combat presentation.
                    const existing = [...creatureMap].find(([c]) =>
                        c.name === creature.name && c.xp === creature.xp
                        && c.cr === creature.cr && c.level === creature.level
                        && JSON.stringify(c.creature?.traits) === JSON.stringify(creature.creature?.traits)
                    );
                    if (!existing) {
                        creatureMap.set(creature, 1);
                        continue;
                    }
                    creatureMap.set(existing[0], existing[1] + 1);
                }
                return {
                    difficulty: rpgSystem.getEncounterDifficulty(
                        creatureMap,
                        players
                    ),
                    thresholds: rpgSystem.getDifficultyThresholds(players),
                    labels: rpgSystem.systemDifficulties
                };
            })
    };
}

export const tracker = createTracker();

function setCreatureHP(
    creatures: Creature[],
    plugin: InitiativeTracker
) {
    for (const creature of creatures) {
        if (creature.rollHP === false || !creature.hit_dice?.trim()) continue;
        const hp = plugin.getRoller(creature.hit_dice)?.rollSync();
        if (Number.isFinite(hp)) creature.hp = creature.max = creature.current_max = hp;
    }
}
