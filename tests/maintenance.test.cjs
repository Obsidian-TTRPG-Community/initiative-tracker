// Run from the checkout with node --test tests/maintenance.test.cjs.
const assert = require("node:assert/strict");
const { test } = require("node:test");
const path = require("node:path");
const root = process.cwd();
const out = path.join(root, "dist", "maintenance.cjs");
require("esbuild").buildSync({
    stdin: { resolveDir: root, contents: `
        export { tracker } from "./src/tracker/stores/tracker";
        export { DEFAULT_SETTINGS } from "./src/utils/constants";
        export { validateEncounterState } from "./src/tracker/view.types";
        export { SyncedSettings } from "./src/settings/synced-settings";
        export { default as Logger } from "./src/logger/logger";
        export { EncounterParser } from "./src/encounter/index";
        export { Creature } from "./src/utils/creature";
    ` },
    alias: { obsidian: path.join(root, "tests", "obsidian-stub.ts") },
    loader: { ".svelte": "text" }, platform: "node", format: "cjs", bundle: true, outfile: out
});
global.HTMLElement = class {};
global.window = {};
global.document = { addEventListener() {} };
const { tracker, DEFAULT_SETTINGS, validateEncounterState, SyncedSettings, Logger, EncounterParser, Creature } = require(out);
const plugin = { data: structuredClone(DEFAULT_SETTINGS) };
const logger = new Logger(plugin);
const logs = [];
logger.log = (...parts) => logs.push(parts.join(" "));
tracker.setLogger(logger);
let saved;
tracker.setData(plugin.data, { trigger(name, data) {
    if (name === "initiative-tracker:save-state") saved = structuredClone(data);
}});
const unsubscribe = tracker.ordered.subscribe(() => {});
test.after(unsubscribe);

function start(enabled, active, round = 1) {
    const creatures = enabled.map((on, i) => ({
        id: String(i), name: ["Rook", "Owl", "Crow"][i], initiative: 20 - i * 5,
        enabled: on, active: i === active, hp: 10, ac: 14, status: []
    }));
    tracker.new(plugin, { creatures, state: true, name: "Woods", round }, { useSavedRoster: true });
    return tracker.getOrderedCreatures();
}
function turn(round, ...names) {
    validateEncounterState(saved);
    assert.equal(saved.round, round);
    assert.deepEqual(saved.creatures.filter(row => row.active).map(row => row.name), names);
}
test("Previous stops at first enabled row and the saved turn reloads", () => {
    const [rook] = start([true,true,true], 0);
    tracker.goToNext();
    tracker.updateCreatures({creature: rook, change: {enabled: false}});
    tracker.goToPrevious();
    turn(1, "Owl");
    tracker.new(plugin, saved, {useSavedRoster: true});
    turn(1, "Owl");
});
test("only forward wraps expire conditions, even for one eligible turn", () => {
    for (const flags of [[true], [false,true,false], [true,true,true]]) {
        const i = flags.lastIndexOf(true);
        const row = start(flags, i)[i];
        row.status.add({name: "First", resetOnRound: true});
        tracker.goToNext();
        turn(2, flags[0] ? "Rook" : "Owl");
        assert.equal(row.status.size, 0);
        row.status.add({name: "Second", resetOnRound: true});
        tracker.goToPrevious();
        turn(1, row.name);
        assert.equal(row.status.size, 1);
    }
});
test("removal advances only the departing turn and wraps past disabled rows", () => {
    const [rook,owl,crow] = start([true,true,true], 1);
    tracker.remove(owl);
    turn(1, "Crow");
    tracker.remove(crow);
    turn(2, "Rook");
    tracker.remove(rook);
    turn(2);
    tracker.goToPrevious();
    tracker.goToNext();
    turn(2);
    tracker.addPrepared(plugin, false, rook);
    tracker.goToNext();
    turn(2, "Rook");
});
test("empty and disabled rosters cannot spend a turn", () => {
    for (const flags of [[], [false,false]]) {
        start(flags, -1);
        tracker.goToNext();
        tracker.goToPrevious();
        turn(1);
        tracker.setState(false);
        tracker.setState(true);
        assert.equal(tracker.getState(), false);
    }
});
test("round zero is repaired on a copy for restore and recovery, validation stays strict", async () => {
    start([false,true,true], 2);
    const old = { ...saved, round: 0 };
    assert.throws(() => validateEncounterState(old));
    tracker.new(plugin, {...old, state:false}, {useSavedRoster: true});
    turn(1, "Crow");
    tracker.new(plugin, old, {useSavedRoster: true});
    turn(1, "Crow");
    let written;
    const sync = new SyncedSettings(plugin.data, {
        current: () => plugin.data, read: async () => plugin.data, apply() {}, write: async data => { written = data; }
    });
    await sync.checkpointBattle(old, () => old);
    assert.deepEqual(written.previousBattle, {...old, round: 1});
    assert.equal(old.round, 0);
    for (const bad of [{...old, round: -1}, {...old, creatures: [null]}, {...old, round: "0"}]) {
        assert.throws(() => tracker.new(plugin, bad, {useSavedRoster: true}));
        turn(1, "Crow");
    }
});
test("temp HP logs distinguish real grants, non-stacking, stacking and clamped losses", () => {
    const [row] = start([true], 0);
    logs.length = 0;
    plugin.data.additiveTemp = false;
    for (const amount of [10,5,12,-5,-12,-1,4,2]) {
        if (amount === 2) plugin.data.additiveTemp = true;
        tracker.clearUpdate();
        tracker.setUpdate(row);
        tracker.doUpdate("t"+amount, [], "");
    }
    assert.equal(row.temp, 6);
    assert.deepEqual(logs, ["gained 10","gained 2","lost 5","lost 7","gained 4","gained 2"]
        .map(delta => "Rook "+delta+" temporary HP."));
});
test("zero assignments survive save, missing HP stays unknown and current AC changes independently", () => {
    const [row] = start([true], 0);
    tracker.updateCreatures({creature:row, change:{set_hp:0,set_max_hp:0,ac:0}});
    tracker.updateCreatures({creature:row, change:{set_hp:undefined,set_max_hp:undefined,ac:undefined}});
    assert.deepEqual([row.hp,row.current_max,row.max,row.ac,row.current_ac],[0,0,0,0,0]);
    tracker.new(plugin, saved, {useSavedRoster:true});
    const [restored] = tracker.getOrderedCreatures();
    assert.match(restored.hpDisplay,/0<.*>\/0/s);
    tracker.updateCreatureByName("Rook",{current_ac:18});
    assert.deepEqual([restored.ac,restored.current_ac],[0,18]);
    const missing = new Creature({name:"Unknown"});
    assert.doesNotMatch(Creature.fromJSON(missing.toJSON(),plugin).hpDisplay,/0</);
});
test("array flags, flat and nested aliases, numeric strings and multi-part modifiers", () => {
    const parser = new EncounterParser({ getCreatureFromBestiary: name => ({name,hp:9,ac:11,modifier:1}) });
    const parse = raw => parser.parseRawCreature(raw,false).creature;
    for (const flag of ["hidden","ally","friendly","friend"]) {
        const c = parse(["Scout",flag]);
        assert.deepEqual([c.getName(),c.hidden,c.friendly],[ "Scout",flag==="hidden",flag!=="hidden" ]);
    }
    for (const raw of [["Scout","Ash",15,18],[["Scout","Ash"],15,18]]) {
        const c = parse(raw);
        assert.deepEqual([c.getName(),c.hp,c.ac,c.modifier],["Ash",15,18,1]);
    }
    const c = parse(["Scout","0","0",[2,-1],"25","ally","hidden"]);
    assert.deepEqual([c.getName(),c.hp,c.current_ac,c.modifier,c.xp,c.hidden,c.friendly],["Scout",0,0,[2,-1],25,true,true]);
    const nested = parse([["Wolf, Grey","hidden"],12,13,"[2,-1]",50]);
    assert.deepEqual([nested.name,nested.display,nested.hidden,nested.modifier],["Wolf, Grey","hidden",false,[2,-1]]);
});
test("starting log distinguishes depleted, explicit zero and unknown, and skips disabled turns", async () => {
    const [rook, owl, crow] = start([false,true,true], 1);
    owl.hp = 0;
    crow.hp = crow.max = crow.current_max = 0;
    const lines = [];
    const sink = new Logger({data:{logging:true, logFolder:"logs"}});
    sink.setLogFile = async () => { sink.generation++; sink.file = {}; };
    sink.enqueue = async (_, parts) => lines.push(parts.join(" "));
    await sink.new({name:"Fixture",round:1,players:[owl],creatures:[rook,crow,new Creature({name:"Unknown"})]});
    assert.ok(lines.some(line => line.includes("Owl | 15 | 0/10")));
    assert.ok(lines.some(line => line.includes("Crow | 10 | 0/0")));
    assert.ok(lines.some(line => line.includes("Unknown | 0 | -")));
    assert.match(lines.at(-1), /Owl's turn/);
});
test("an isolated current AC update does not change the base AC", () => {
    const [row] = start([true],0);
    tracker.updateCreatureByName(row.name,{current_ac:18});
    assert.deepEqual([row.ac,row.current_ac],[14,18]);
    tracker.updateCreatureByName(row.name,{current_ac:0});
    assert.deepEqual([row.ac,row.current_ac],[14,0]);
});
test("removing the last active turn skips disabled survivors on wrap", () => {
    const [rook,owl,crow] = start([false,true,true],2);
    owl.status.add({name:"Until next round",resetOnRound:true});
    tracker.remove(crow);
    turn(2,"Owl");
    assert.equal(owl.status.size,0);
    tracker.remove(owl);
    tracker.goToNext();
    turn(2);
    tracker.updateCreatures({creature:rook,change:{enabled:true}});
    tracker.goToNext();
    turn(2,"Rook");
});
