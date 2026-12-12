import assert from "node:assert/strict";

export async function runEncounterPersistenceChecks(page, url, check) {
    await page.goto(`${url}?builder`);
    await page.addStyleTag({ content: 'main { width:min(820px, 100%); }' });
    await page.evaluate(() => {
        const {tracker, Creature, builderPlayers, plugin} = fixture;
        builderPlayers.empty();
        tracker.setParty('Test party', plugin);
        tracker.addPrepared(plugin, false, new Creature({ name:'Another active player', player:true }));
    });
    await page.getByLabel('Select a party',{exact:true}).selectOption('Test party');
    await page.locator('.named-player').filter({hasText:'Borin'}).getByRole('checkbox').uncheck();
    await page.getByRole('button',{name:'Save this encounter and its Mini Colour Indicators',exact:true}).click();
    await page.getByRole('dialog').locator('input').fill('Party exclusions');
    await page.getByRole('dialog',{name:'Save encounter'}).getByRole('button',{name:'Save encounter',exact:true}).click();
    await page.getByRole('dialog').waitFor({state:'detached'});
    await page.getByLabel('Select a party',{exact:true}).selectOption('');
    await page.getByRole('button',{name:'Load a saved encounter, replacing the current builder contents',exact:true}).click();
    const library = page.getByRole('dialog',{name:'Load encounter'});
    await library.getByRole('searchbox').fill('party excl');
    await library.getByRole('button',{name:/^Party exclusions /}).click();
    assert.equal(await page.getByLabel('Select a party',{exact:true}).inputValue(),'Test party');
    assert.equal(await page.locator('.named-player').filter({hasText:'Borin'}).getByRole('checkbox').isChecked(),false);
    await page.getByRole('button',{name:'Start this encounter in the initiative tracker',exact:true}).click();
    assert.deepEqual(await page.evaluate(() => fixture.get(fixture.tracker).map(c => [c.name,!!c.player])), [['Aria',true],['Goblin',false]]);
    check('builder restores saved party exclusions and starts with just the selected roster, despite a previously active party');

    await page.evaluate(() => {
        const {plugin, Creature, tracker} = fixture;
        plugin.players.set('Edda', new Creature({name:'Edda',player:true,hp:18,level:3}));
        const lookup = plugin.getPlayerByName;
        plugin.getPlayerByName = (name) => plugin.players.get(name) ?? lookup(name);
        tracker.setData(plugin.data);
    });
    await page.getByLabel('Add a saved player').selectOption('Edda');
    await page.getByRole('button',{name:'Add planning group',exact:true}).click();
    assert.match(await page.locator('.party-count').innerText(),/2 in tracker · 3 for difficulty/);
    await page.getByRole('button',{name:'Start this encounter in the initiative tracker',exact:true}).click();
    assert.deepEqual(await page.evaluate(() => fixture.get(fixture.tracker).filter(c => c.player).map(c => c.name)),['Aria','Edda']);
    await page.getByLabel('Add temporary players to tracker').check();
    await page.getByRole('button',{name:'Start this encounter in the initiative tracker',exact:true}).click();
    assert.deepEqual(await page.evaluate(() => fixture.get(fixture.tracker).filter(c => c.player).map(c => c.name)),['Aria','Edda','Player 1']);
    check('saved players can join a custom roster and planning groups create tracker rows only when opted in');

    const switched = await page.evaluate(() => {
        const {tracker, Creature, plugin, get} = fixture;
        const aria = new Creature({name:'Aria',player:true,hp:21,baseColor:'#AA7733'}, 15);
        aria.hp = 9;
        const outgoing = new Creature({name:'Outgoing',player:true,active:true}, 18);
        tracker.set([outgoing,aria]);
        tracker.state.set(true);
        tracker.setParty('Test party', plugin);
        return get(tracker).map((creature) => [creature.name,creature.hp,creature.initiative,creature.baseColor ?? null,!!creature.active]);
    });
    assert.deepEqual(switched,[['Aria',9,15,'#AA7733',true],['Borin',0,0,null,false]]);
    check('changing the active tracker party preserves returning players’ combat state and hands off its active turn');

    const roster = await page.evaluate(() => {
        const {Creature, tracker, get, plugin} = fixture;
        plugin.getPlayerByName = name => new Creature({name, player:true, id:'laptop-registry-id', baseColor:'#333333'});
        const saved = new Creature({name:'Aria',id:'desktop-roster-id',player:true,hp:20,baseColor:'#FF0000'}).toJSON();
        const duplicate = {...saved,id:'old-random-id'};
        const enemy = new Creature({name:'Aria',id:'same-name-enemy',hp:10,baseColor:'#FFFF00'}).toJSON();
        tracker.new(plugin, {creatures:[saved,duplicate,enemy]}, {useSavedRoster:true,persist:false});
        return get(tracker).map(c => [c.id,c.baseColor,!!c.player]);
    });
    assert.deepEqual(roster,[['desktop-roster-id','#FF0000',true],['same-name-enemy','#FFFF00',false]]);
    const explicit = await page.evaluate(async () => {
        const {plugin, parser, Creature} = fixture;
        plugin.defaultParty = plugin.data.parties[0];
        const empty = await parser.parse({players:[]});
        const unknown = await parser.parse({players:['Aria','Guest']});
        plugin.getCreatureFromBestiary = (name) => new Creature({name,baseColor:'#333333'});
        const [clear] = (await parser.parseRawCreatures([{2:{creature:'Goblin',baseColor:null}}],false)).entries();
        return [empty.players,empty.useSavedRoster,unknown.players,clear[0].baseColor ?? null,clear[1]];
    });
    assert.deepEqual(explicit,[[],true,['Aria','Guest'],null,2]);
    check('saved players retain colour and identity across registries, and encounter blocks preserve explicit empty rosters and cleared colours');

    const selection = await page.evaluate(async () => {
        const {parser, plugin} = fixture;
        const old = {parties:plugin.data.parties, party:plugin.defaultParty, players:plugin.players};
        try {
            plugin.players = new Map(["Ada","Bram"].map(name => [name,{name}]));
            plugin.data.parties = [];
            plugin.defaultParty = undefined;
            const note = await parser.parse({});
            const none = parser.parsePlayers({players:false});
            plugin.data.parties = [{name:"Road",players:["Bram"]}];
            const unselected = note.resolvePlayers();
            plugin.defaultParty = plugin.data.parties[0];
            return [note.players,none,unselected,note.resolvePlayers(),parser.parsePlayers({players:true}),
                parser.parsePlayers({players:[]}),parser.parsePlayers({party:"missing"})];
        } finally {
            plugin.data.parties = old.parties;
            plugin.defaultParty = old.party;
            plugin.players = old.players;
        }
    });
    assert.deepEqual(selection,[["Ada","Bram"],[],[],["Bram"],["Ada","Bram"],[],[]]);
    check("implicit rosters follow party changes without overriding explicit or unselected parties");

    const group = await page.evaluate(() => {
        const {Creature, get, groupEncounterCreatures, encounter, tracker, plugin} = fixture;
        const ogres = ['#FF0000','#0000FF',undefined].map((baseColor,i) => {
            const ogre = new Creature({name:'Ogre',hp:50,ac:11,modifier:1,baseColor},8+i);
            ogre.hp -= i * 7;
            ogre.current_ac += i;
            return ogre;
        });
        const rows = groupEncounterCreatures(ogres);
        encounter.empty();
        encounter.setMultiple(rows);
        encounter.add({name:'Ogre',hp:50,ac:11,modifier:1});
        const contents = [...get(encounter)].map(([row,count]) => [count, row.hp, row.miniColours]);
        plugin.data.condense = true;
        let roll = 10;
        plugin.getInitiativeValue = () => ++roll;
        ogres[0].hidden = true;
        const differentMod = new Creature({name:'Ogre',hp:50,modifier:2});
        const ally = new Creature({name:'Ogre',hp:50,modifier:1,friendly:true});
        tracker.set([...ogres,differentMod,ally]);
        tracker.roll(plugin);
        return {contents, initiative:get(tracker).map(c => c.initiative), colours:ogres.map(c=>c.baseColor ?? null)};
    });
    assert.deepEqual(group,{contents:[[4,50,['#FF0000','#0000FF',null,null]]],initiative:[11,11,11,12,13],colours:['#FF0000','#0000FF',null]});
    check('differently coloured and damaged copies regroup in the builder and share initiative in combat, while other modifiers and allies stay separate');

    await page.goto(`${url}?builder`);
    await page.evaluate(() => {
        const { Creature, builderPlayers, plugin, tracker } = fixture;
        const members = [6, "6", 6, " 6 ", 6, "06"].map((level, index) =>
            new Creature({ name: `Difficulty player ${index + 1}`, level, player: true })
        );
        plugin.data.parties = [{ name: "Mixed level formats", players: members.map(player => player.name) }];
        plugin.getPlayersForParty = () => members;
        builderPlayers.empty();
        tracker.setData(plugin.data);
    });
    await page.getByLabel("Select a party", { exact: true }).selectOption("Mixed level formats");
    assert.equal(await page.locator(".party-count").innerText(), "6 in tracker");
    assert.match(await page.locator(".party-context").innerText(), /6 enabled players/);
    assert.deepEqual(await page.evaluate(() => fixture.get(fixture.builderPlayers.levels)), [6, 6, 6, 6, 6, 6]);
    const budgets = await page.evaluate(() => {
        const { Creature, builderPlayers, get, plugin, tracker } = fixture;
        const roster = get(builderPlayers).map(player => Creature.from({ ...player, player: true }));
        roster.push(
            new Creature({ name: "Player awaiting a level", player: true, xp: 9000 }),
            new Creature({ name: "Enemy", level: 8, xp: 450 })
        );
        tracker.set(roster);
        plugin.data.rpgSystem = "dnd5e-55";
        tracker.setData(plugin.data);
        const dnd = get(tracker.difficulty(plugin));
        plugin.data.rpgSystem = "pathfinder2e";
        tracker.setData(plugin.data);
        const pathfinder = get(tracker.difficulty(plugin));
        return { dndXp: dnd.difficulty.value, dndHigh: dnd.thresholds.at(-1).minValue, pfXp: pathfinder.difficulty.value };
    });
    assert.deepEqual(budgets, { dndXp: 450, dndHigh: 8400, pfXp: 80 });
    await page.locator(".named-player").filter({ hasText: "Difficulty player 2" }).getByRole("checkbox").uncheck();
    assert.match(await page.locator(".party-context").innerText(), /5 enabled players/);
    check("saved parties count text and numeric levels in the builder and tracker, while unlevelled players contribute no enemy XP");

    const sync = await page.evaluate(async () => {
        const {Creature, plugin, SyncedSettings, tracker, get} = fixture;
        const encounter = (name, baseColor) => ({name, creatures:[new Creature({name:'Goblin',baseColor}).toJSON()]});
        let disk = structuredClone({ ...plugin.data, encounters:{Keep:encounter('Keep','#999999'),Clear:encounter('Clear','#111111')} });
        let local = structuredClone(disk);
        const session = new SyncedSettings(local, {
            current: () => local, read: async () => structuredClone(disk),
            apply: next => { local = next; }, write: async next => { disk = structuredClone(next); }
        });
        // The desktop arrives on disk while the laptop still holds its old settings in memory.
        disk.encounters.Desktop = encounter('Desktop','#123456');
        disk.encounters.Clear.creatures[0].baseColor = undefined;
        local.encounters.Laptop = encounter('Laptop','#ABCDEF');
        local.showBaseColorColumn = false;
        await session.reconcile(true);
        disk.encounters.Desktop.creatures[0].baseColor = '#654321';
        delete disk.encounters.Keep;
        await session.reconcile(false);
        tracker.new(plugin, local.encounters.Desktop, {useSavedRoster:true,persist:false});
        return {setting:disk.showBaseColorColumn,names:Object.keys(local.encounters).sort(),
            desktop:get(tracker)[0].baseColor,laptop:local.encounters.Laptop.creatures[0].baseColor,
            cleared:local.encounters.Clear.creatures[0].baseColor ?? null};
    });
    assert.deepEqual(sync,{setting:false,names:['Clear','Desktop','Laptop'],desktop:'#654321',laptop:'#ABCDEF',cleared:null});
    check('external saves refresh an open session and survive unrelated writes, including colour changes, clears and encounter deletions');

    const rejected = await page.evaluate(async () => {
        const { SyncedSettings, plugin } = fixture;
        const before = structuredClone({ ...plugin.data, encounters: { Existing: { name: "Existing" } } });
        let disk = structuredClone(before);
        let local = structuredClone(before);
        let fail = true;
        const sync = new SyncedSettings(local, {
            current: () => local, read: async () => structuredClone(disk),
            apply: next => { local = next; },
            write: async next => {
                if (fail) throw new Error("Fixture write failure");
                disk = structuredClone(next);
            }
        });
        const replacement = ({ encounters }) => ({ encounters: { ...encounters, Existing: { name: "Overwrite" } } });
        const failed = await sync.reconcile(true, replacement).then(() => false, () => true);
        const liveAfterFailure = local.encounters.Existing.name;
        fail = false;
        local.showBaseColorColumn = false;
        await sync.reconcile(true);
        const diskAfterUnrelatedSave = disk.encounters.Existing.name;
        await sync.reconcile(true, replacement);
        return { failed, liveAfterFailure, diskAfterUnrelatedSave, retry: disk.encounters.Existing.name, count: Object.keys(disk.encounters).length };
    });
    assert.deepEqual(rejected, { failed: true, liveAfterFailure: "Existing", diskAfterUnrelatedSave: "Existing", retry: "Overwrite", count: 1 });
    check("a failed staged overwrite does not leak into unrelated saves, and a retry writes one encounter");

    const recovery = await page.evaluate(async () => {
        const { SyncedSettings } = fixture;
        const live = { name: "Bridge", state: true, round: 2, creatures: [{ name: "Guard", currentHP: 6 }] };
        let disk = { encounters: { Bridge: { name: "Bridge", creatures: [] } }, previousBattle: null };
        let local = structuredClone(disk);
        let fail = true, advance = false;
        const sync = new SyncedSettings(local, {
            current: () => local, read: async () => structuredClone(disk),
            apply: next => { local = next; },
            write: async next => {
                if (fail) throw new Error("Disk unavailable");
                if (advance) live.round++;
                disk = structuredClone(next);
            }
        });
        const checkpoint = () => sync.checkpointBattle(live, () => live).then(() => true, () => false);
        const failed = await checkpoint();
        fail = false;
        await sync.reconcile(true);
        const afterFailure = disk.previousBattle;
        const retry = await checkpoint();
        live.creatures[0].currentHP = 1;
        const frozen = local.previousBattle.creatures[0].currentHP;
        advance = true;
        const raced = await checkpoint();
        live.state = false;
        await checkpoint();
        return { failed, afterFailure, retry, frozen, raced, round: disk.previousBattle.round, saves: disk.encounters };
    });
    assert.deepEqual(recovery, { failed:false, afterFailure:null, retry:true, frozen:6, raced:false, round:2,
        saves:{ Bridge:{ name:"Bridge", creatures:[] } } });
    check("Previous Battle isolates named saves, rejects failed or racing switches and skips inactive encounters");

    const suggestions = await page.evaluate(() => {
        const { EncounterSuggester, plugin } = fixture;
        const suggester = new EncounterSuggester(plugin);
        const keys = (mapping) => {
            const lines = ["```encounter", ...(mapping ? [JSON.stringify(mapping)] : []), "", "```"];
            const cursor = { line: lines.length - 2, ch: 0 };
            const editor = {
                getRange: () => lines.slice(0, cursor.line + 1).join("\n"),
                getValue: () => lines.join("\n"),
                getLine: (line) => lines[line]
            };
            const trigger = suggester.onTrigger(cursor, editor, null);
            return trigger && suggester.getSuggestions(trigger);
        };
        return {
            initial: keys(),
            partial: keys({ name: "Bridge", creatures: ["Goblin"], party: "Party", rollHP: false }),
            explicitPlayers: keys({ players: false }),
            cleared: keys()
        };
    });
    const allKeys = ["players", "creatures", "party", "rollHP", "static", "name"];
    assert.deepEqual(suggestions, {
        initial: allKeys,
        partial: ["players", "static"],
        explicitPlayers: ["creatures", "party", "rollHP", "static", "name"],
        cleared: allKeys
    });
    check("encounter suggestions offer every key in an empty block and only missing keys in populated YAML");

    const labels = await page.evaluate(async () => {
        const { Creature, plugin, parser, tracker, get } = fixture;
        plugin.getCreatureFromBestiary = () => null;
        const parsed = await parser.parse({ creatures: [
            [["Wolf", "Shadowfang"]], [["Wolf", "Ironclaw"]], [["Wolf", "Duskrider"]],
            "Wolf", "Wolf", [["Dire Wolf", "Wolf 1"]],
        ] });
        const rows = [...parsed.creatures].flatMap(([creature, count]) =>
            Array.from({ length: count }, () => Creature.new(creature).toJSON()));
        tracker.new(plugin, { creatures: rows }, { useSavedRoster: true, persist: false });
        return get(tracker).map((creature) => creature.getName());
    });
    assert.deepEqual(labels, ["Shadowfang", "Ironclaw", "Duskrider", "Wolf 2", "Wolf 3", "Wolf 1"]);
    check("new encounters use unsuffixed unique aliases and reserve explicit aliases that look like numbered names");

    const reinforcements = await page.evaluate(async () => {
        const { Creature, plugin, tracker, get } = fixture;
        const wolf = (id, display) => new Creature({ id, name: "Wolf", display, hp: 11 }, 10);
        const getLabels = () => Object.fromEntries(get(tracker).map((creature) => [creature.id, creature.getName()]));
        const original = [wolf("shadowfang", "Shadowfang"), wolf("wolf-1"), wolf("wolf-2")];
        tracker.new(plugin, { state: true, round: 2, creatures: original.map((creature, index) => ({
            ...creature.toJSON(), active: index === 0,
        })) }, { useSavedRoster: true });
        const initial = getLabels();
        await tracker.add(plugin, false, wolf("shadowfang-1", "Shadowfang"), wolf("shadowfang-2", "Shadowfang"));
        const withAliases = getLabels();
        tracker.remove(...get(tracker).filter(({ id }) => ["shadowfang-1", "wolf-1"].includes(id)));
        tracker.addPrepared(plugin, false, wolf("shadowfang-3", "Shadowfang"), wolf("wolf-3"));
        const afterChanges = getLabels();
        const snapshot = JSON.parse(JSON.stringify(tracker.getEncounterState()));
        const assigned = Object.fromEntries(snapshot.creatures.map(({ id, number }) => [id, number]));
        tracker.new(plugin, snapshot, { useSavedRoster: true });
        const afterReload = getLabels();
        const loaded = tracker.getEncounterState();
        return { initial, withAliases, afterChanges, assigned, afterReload, activePreserved:
            loaded.creatures.find(({ active }) => active)?.id === snapshot.creatures.find(({ active }) => active)?.id && loaded.state };
    });
    const stableLabels = { shadowfang: "Shadowfang", "wolf-2": "Wolf 2", "shadowfang-2": "Shadowfang 2", "shadowfang-3": "Shadowfang 3", "wolf-3": "Wolf 3" };
    assert.deepEqual(reinforcements, {
        initial: { shadowfang: "Shadowfang", "wolf-1": "Wolf 1", "wolf-2": "Wolf 2" },
        withAliases: { shadowfang: "Shadowfang", "wolf-1": "Wolf 1", "wolf-2": "Wolf 2", "shadowfang-1": "Shadowfang 1", "shadowfang-2": "Shadowfang 2" },
        afterChanges: stableLabels,
        assigned: { shadowfang: 0, "wolf-2": 2, "shadowfang-2": 2, "shadowfang-3": 3, "wolf-3": 3 },
        afterReload: stableLabels,
        activePreserved: true,
    });
    check("multi-add and removal keep existing numbered and unsuffixed labels through a saved battle round trip");

    const oldSave = await page.evaluate(async () => {
        const { Creature, log, plugin, tracker, get } = fixture;
        const wolf = (id, name, display) => new Creature({ id, name, display, hp: 11 }, 10);
        tracker.new(plugin, { creatures: [
            { ...wolf("recorded", "Wolf", "Rook").toJSON(), number: 7 },
            wolf("old-first", "Wolf").toJSON(), { ...wolf("old-second", "Wolf").toJSON(), display: 123 },
        ] }, { useSavedRoster: true });
        const recorded = get(tracker).find(({ id }) => id === "recorded");
        tracker.openEffect(recorded);
        tracker.doUpdate("2", [], "");
        const lastLog = log.at(-1)[0].name;
        await tracker.add(plugin, false, wolf("incoming", "Dire Wolf", "Rook"));
        return {
            labels: get(tracker).map((creature) => creature.getName()), hp: recorded.hp, lastLog,
            added: log.at(-1), snapshot: tracker.getEncounterState().creatures.map(({ id, number }) => [id, number]),
        };
    });
    assert.deepEqual(oldSave, { labels: ["Rook 7", "Wolf 1", "Wolf 2", "Rook 8"], hp: 9, lastLog: "Rook 7", added: "Rook 8",
        snapshot: [["recorded", 7], ["old-first", 1], ["old-second", 2], ["incoming", 8]] });
    check("old snapshots preserve supplied numbers, generate missing suffixes, and log the resolved combatant label");

    const cold = await page.evaluate(async () => {
        const { Creature, plugin, tracker } = fixture;
        const player = new Creature({name:"Keeper",player:true,hp:25,id:"keeper"},17);
        player.hp=7;
        player.active=true;
        const saved={state:true,round:4,creatures:[player.toJSON()]};
        const source={...plugin,prepareTrackerAdd:()=>{
            tracker.new(plugin,saved,{useSavedRoster:true,persist:false});
            return true;
        }};
        await tracker.add(source,false,new Creature({player:true,name:"keeper",hp:25}),new Creature({name:"Late guard",hp:11}));
        const after=tracker.getEncounterState();
        await tracker.add({...plugin,prepareTrackerAdd:()=>false},false,new Creature({name:"Rejected",hp:9}));
        return {after,failed:tracker.getEncounterState()};
    });
    assert.deepEqual(cold.failed,cold.after);
    assert.equal(cold.after.round,4);
    assert.equal(cold.after.state,true);
    assert.equal(cold.after.creatures.length,2);
    const keeper=cold.after.creatures.find(c=>c.id==="keeper");
    assert.deepEqual([keeper.active,keeper.currentHP,keeper.initiative],[true,7,17]);
    check("Add waits for the restored roster, skips duplicate players and stops if restoration fails");

    const edited = await page.evaluate(() => {
        const { Creature, plugin, tracker, get } = fixture;
        const wolves = [new Creature({ id: "untouched", name: "Wolf", hp: 11 }), new Creature({ id: "edited", name: "Wolf", hp: 11 })];
        tracker.new(plugin, { creatures: wolves.map((creature) => creature.toJSON()) }, { useSavedRoster: true });
        const [peer, target] = get(tracker);
        target.hp = 9;
        tracker.replace(target, target);
        const afterHpEdit = target.getName();
        const beforeAlias = target.getBaseName();
        target.display = "Shadowfang";
        tracker.replace(target, target, beforeAlias);
        const afterAlias = target.getName();
        const beforeClear = target.getBaseName();
        target.display = "   ";
        tracker.replace(target, target, beforeClear);
        return { afterHpEdit, afterAlias, afterClear: target.getName(), peer: peer.getName(), hp: target.hp };
    });
    assert.deepEqual(edited, { afterHpEdit: "Wolf 2", afterAlias: "Shadowfang", afterClear: "Wolf 2", peer: "Wolf 1", hp: 9 });
    check("HP-only edits keep the suffix, renaming starts from the new alias, and a cleared alias falls back to the creature name");

    const conditions = await page.evaluate(() => {
        const { Creature, plugin, tracker } = fixture;
        const initial = plugin.data.statuses;
        const template = { name: "Sickened", id: "sickened", description: "", hasAmount: true, startingAmount: 4 };
        plugin.data.statuses = [...initial, template];
        const rows = ["Rat A","Rat B"].map(name => new Creature({ name }));
        for(const row of rows) row.addCondition(template);
        tracker.set(rows);
        tracker.changeCondition(rows[0], [...rows[0].status][0], 3);
        const state = tracker.getEncounterState();
        const old = rows[0].toJSON();
        delete old.statusAmounts;
        old.status.push("Grappled");
        const restored = state.creatures.map(row => Creature.fromJSON(row, plugin));
        const amounts = restored.map(row => [...row.status][0].amount);
        const templateAfterEdit = template.amount ?? null;
        // Earlier builds could save a changed amount in the template.
        Object.assign(template, { amount: 2 });
        const first = Creature.fromJSON(old, plugin);
        const second = Creature.fromJSON(old, plugin);
        [...first.status][0].amount = 1;
        tracker.changeCondition(rows[0], [...rows[0].status][0], 0);
        plugin.data.statuses = initial;
        return {
            saved: state.creatures.map(row => row.statusAmounts),
            amounts,
            old: [...second.status].map(({name,amount})=>[name,amount ?? null]),
            removed: rows[0].status.size,
            other: [...rows[1].status][0].amount,
            template: templateAfterEdit
        };
    });
    assert.deepEqual(conditions, {
        saved:[{Sickened:3},{Sickened:4}], amounts:[3,4], old:[["Sickened",4],["Grappled",null]],
        removed:0, other:4, template:null
    });
    check("condition amounts are independent and persist, and name-only saves keep ordinary conditions");

    const hitPoints = await page.evaluate(() => {
        const { Creature, parser, plugin } = fixture;
        const source = { name: "Myla", hp: "20 (4d6 + 4)", hit_dice: "4d6+4" };
        const originals = plugin.getCreatureFromBestiary;
        plugin.getCreatureFromBestiary = name => name === source.name ? Creature.from(source) : undefined;
        try {
            const rows = parser.parseRawCreatures([
                { 1: "Myla" },
                { 1: { creature: "Myla", hp: 0 } },
                { 1: "Myla, 7" },
                { 1: { creature: "Myla", hp: "invalid" } },
            ], true);
            return {
                base: ["20 (4d6 + 4)", "48 (4d12 + 16)", "65 (12d8 + 12)", 0, "12", undefined, "20 (invalid)", Infinity]
                    .map(hp => new Creature({ name: "Unit", hp }).hp),
                rows: [...rows].map(([row, quantity]) =>
                    [quantity, Creature.new(row).toJSON().hp, row.rollHP, row.hit_dice]),
            };
        } finally {
            plugin.getCreatureFromBestiary = originals;
        }
    });
    assert.deepEqual(hitPoints, { base: [20, 48, 65, 0, 12, 0, 0, 0],
        rows: [[1, 20, true, "4d6+4"], [1, 0, false, "4d6+4"], [1, 7, false, "4d6+4"], [1, 20, true, "4d6+4"]] });
    check("statblock averages become fixed HP and explicit HP overrides retain their own copy and maximum");

    const lateBestiary = await page.evaluate(() => {
        const { Creature, expandEncounterCreatures, parser, plugin } = fixture;
        const original = plugin.getCreatureFromBestiary;
        let available = false;
        plugin.getCreatureFromBestiary = name => available && name === "Myla"
            ? new Creature({ name, hp: 20, hit_dice: "4d6+4" })
            : undefined;
        try {
            const preview = parser.parseRawCreature({ 1: { creature: "Myla", ally: true } }, false).creature;
            const override = parser.parseRawCreature({ 1: { creature: "Myla", hp: 0, baseColor: "#abc123" } }, true).creature;
            const quantities = new Map([[preview, 3], [override, 2]]);
            const definitions = [
                { 2: "Myla" },
                { 1: { creature: "Myla", hp: 0 } },
                { 1: { creature: "Myla", hp: 7 } },
            ];
            const forward = parser.parseRawCreatures(definitions, false);
            const reverse = parser.parseRawCreatures([...definitions].reverse(), false);
            available = true;
            const result = expandEncounterCreatures(quantities);
            return {
                matched: [forward, reverse].map(map => expandEncounterCreatures(map).map(row => row.hp).sort((a, b) => a - b)),
                quantity: [...quantities.values()],
                previewHP: preview.hp,
                unique: new Set(result.map(row => row.id)).size,
                rows: result.map(row => [row.hp, row.friendly, row.rollHP, row.hit_dice, row.baseColor ?? null]),
            };
        } finally {
            plugin.getCreatureFromBestiary = original;
        }
    });
    assert.deepEqual(lateBestiary, { matched: [[0, 7, 20, 20], [0, 7, 20, 20]], quantity: [3, 2], previewHP: 0, unique: 5,
        rows: [[20, true, false, "4d6+4", null], [20, true, false, "4d6+4", null], [20, true, false, "4d6+4", null],
            [0, false, false, "4d6+4", "#ABC123"], [0, false, false, "4d6+4", "#ABC123"]] });
    check("encounter launch refreshes only missing bestiary rows and uses the existing quantities and overrides");

    const rolledHP = await page.evaluate(() => {
        const { Creature, plugin, tracker } = fixture;
        const original = [plugin.canUseDiceRoller, plugin.getRoller, plugin.data.rollHP];
        const expressions = [];
        plugin.canUseDiceRoller = true;
        plugin.getRoller = expression => ({
            rollSync() {
                expressions.push(expression);
                return expression === "invalid" ? NaN : 17;
            },
        });
        plugin.data.rollHP = true;
        try {
            const creatures = [
                {name: "Roll", hp: 20, hit_dice: "4d6+4"},
                {name: "Fixed", hp: 0, hit_dice: "4d6+4", rollHP: false},
                {name: "No dice", hp: 5},
                {name: "Bad roll", hp: 8, hit_dice: "invalid"},
            ].map(definition => new Creature(definition).toJSON());
            tracker.new(plugin, { creatures, rollHP: true }, { useSavedRoster: true });
            const rolled = tracker.getEncounterState().creatures;
            const values = rolled.map(({ currentHP, currentMaxHP }) => [currentHP, currentMaxHP]);
            rolled[0].currentHP = 2;
            rolled[0].rollHP = true;
            tracker.new(plugin, { creatures: rolled }, { useSavedRoster: true, persist: false });
            return { values, expressions, restored: tracker.getEncounterState().creatures[0].currentHP };
        } finally {
            [plugin.canUseDiceRoller, plugin.getRoller, plugin.data.rollHP] = original;
        }
    });
    assert.deepEqual(rolledHP, {
        values: [[17, 17], [0, 0], [5, 5], [8, 8]], expressions: ["4d6+4", "invalid"], restored: 2,
    });
    check("global HP rolls affect eligible creatures once and legacy battle restores keep damage");

    const restoredModifiers = await page.evaluate(() => {
        const { Creature, plugin, tracker } = fixture;
        const modifiers = [[4], [4, -1], 0];
        const creatures = modifiers.map((modifier, index) =>
            new Creature({ name: "Modifier " + index, modifier }).toJSON());
        tracker.new(plugin, { creatures }, { useSavedRoster: true, persist: false });
        return tracker.getEncounterState().creatures.map(creature => creature.modifier);
    });
    assert.deepEqual(restoredModifiers, [[4], [4, -1], 0]);
    check("battle restore preserves one-part and multi-part modifier arrays and scalar zero");

    const indexed = await page.evaluate(() => {
        const {Creature, equivalent, parser} = fixture;
        const {creature: short} = parser.parseRawCreature("Rat, 10, 15, [2, 5] , 50, ally", false);
        const {creature: yaml} = parser.parseRawCreature([["Rat", "Scout"], 10, 15, [4, -1], 50], false);
        const {creature: legacy} = parser.parseRawCreature("Rat,,, +3, 50", false);
        const rat = modifier => new Creature({name:"Rat", modifier});
        return {
            short: [short.modifier, short.xp, short.friendly],
            yaml: [yaml.display, yaml.modifier, yaml.xp],
            legacy: [legacy.modifier, legacy.xp],
            malformed: parser.parseRawCreature("Rat, 10, 15, [2,5]oops, 50", false).creature.modifier,
            matches: [equivalent(rat([2, 5]), rat([2])), equivalent(rat([2]), rat([2, 5])), equivalent(rat([2, 5]), rat([2, 5]))]
        };
    });
    assert.deepEqual(indexed, {short:[[2,5],50,true], yaml:["Scout",[4,-1],50], legacy:[3,50], malformed:0, matches:[false,false,true]});
    check("encounter rows preserve indexed modifiers and compare complete modifier arrays");

    const fixed = await page.evaluate(async () => {
        const { parser, expandEncounterCreatures, plugin, Creature } = fixture;
        const lookup = plugin.getCreatureFromBestiary;
        try {
            plugin.getCreatureFromBestiary = () => undefined;
            const block = await parser.parse({static:true, creatures:[
                {"2":"Rat"}, {"1":{creature:"Rat", initiative:0}},
                {"1":{creature:"Rat", initiative:-3}}, "Scout, 10, 12, [2,-1]"
            ]});
            plugin.getCreatureFromBestiary = name => name === "Rat" ? {name, modifier:2} : undefined;
            const rows = expandEncounterCreatures(block.creatures);
            const mixed = parser.parseRawCreatures(["Rat", {1:{creature:"Rat", initiative:4}}], false);
            return {
                restored: rows.map(row => Creature.fromJSON(row.toJSON(), plugin)).map(c=>[c.static,c.initiative]),
                unique: new Set(rows.map(row=>row.id)).size,
                mixed: [...mixed.keys()].map(c=>c.static)
            };
        } finally { plugin.getCreatureFromBestiary = lookup; }
    });
    assert.deepEqual(fixed, {restored:[[true,12],[true,12],[true,0],[true,-3],[true,11]],unique:5,mixed:[false,true]});
    check("fixed initiatives survive delayed indexing, copies and restore without freezing ordinary rows");
}
