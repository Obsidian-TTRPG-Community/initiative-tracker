import assert from 'node:assert/strict';
import path from 'node:path';
export async function runNextBuildChecks(page, url, out, check) {
    await page.goto(url);
    await page.setViewportSize({width:1200,height:900});
    const detail = await page.evaluate(async () => {
        const {tracker,Creature,plugin}=fixture;
        const lines=[];
        tracker.setLogger({enabled:true,log:(...parts)=>lines.push(parts.join(' ')),
            join:names=>names.join(', '), logRoster:rows=>lines.push(rows.map(c=>c.getName())),
            logUpdate:messages=>lines.push(messages[0].depletedHP),getLogFile:()=>null});
        const original=plugin.data;
        plugin.data={...original,clamp:true,roundSummaries:false};
        tracker.setData(plugin.data);
        const ally=new Creature({name:'Scout',hp:4},0);
        ally.initiative=0;
        tracker.addPrepared(plugin,false,ally);
        const quiet=lines.length;
        plugin.data.roundSummaries=true;
        tracker.setData(plugin.data);
        tracker.addPrepared(plugin,false,new Creature({name:'Mage',hp:5},7));
        tracker.openQuickHealth(ally,document.body);
        tracker.applyQuickHealth(5);
        tracker.openQuickHealth(ally,document.body);
        tracker.applyQuickHealth(1);
        plugin.data=original;
        await plugin.saveSettings();
        return {quiet,lines};
    });
    assert.equal(detail.quiet,0);
    assert.deepEqual(detail.lines,['Mage (initiative 7) added to the combat.',0,undefined]);
    check('detailed logs opt into reinforcement initiative and report a fall to zero only once');
    await page.goto(url);
    const groups = await page.evaluate(() => {
        const {Creature, tracker, plugin, sharesInitiative} = fixture;
        const copies = ['#FF0000','#0000FF','#00FF00','#FFFF00'].map(baseColor => new Creature({name:'Guard',hp:30,ac:14,modifier:2,baseColor}));
        const different = new Creature({name:'Guard',hp:30,ac:14,modifier:3});
        const ally = new Creature({name:'Guard',hp:30,ac:14,modifier:2,friendly:true});
        const fixed = new Creature({name:'Guard',hp:30,ac:14,modifier:2,static:true},0);
        const players = [new Creature({name:'Hero',player:true,modifier:2}),new Creature({name:'Hero',player:true,modifier:2})];
        plugin.data.condense=true; plugin.data.rollPlayerInitiatives=0;
        tracker.setData(plugin.data); tracker.set([...copies,different,ally,fixed,...players]);
        let rolls=0;plugin.getInitiativeValue=()=>++rolls+10;
        tracker.roll(plugin);
        const initial=copies.map(c=>c.initiative);
        const values=[different.initiative,ally.initiative];
        const fixedValue=fixed.initiative;
        plugin.data.condense=false;tracker.setData(plugin.data);tracker.update();
        const unchanged=copies.map(c=>c.initiative);
        const mismatch=!sharesInitiative(new Creature({name:'A',modifier:[1]}),new Creature({name:'A',modifier:[1,2]}));
        return {initial,values,fixedValue,unchanged,mismatch,playerMatch:sharesInitiative(...players),colours:copies.map(c=>c.baseColor)};
    });
    assert.equal(new Set(groups.initial).size,1);assert.notEqual(groups.values[0],groups.initial[0]);assert.notEqual(groups.values[1],groups.initial[0]);
    assert.equal(groups.fixedValue,0);assert.deepEqual(groups.unchanged,groups.initial);assert.equal(groups.mismatch,true);assert.equal(groups.playerMatch,false);assert.equal(new Set(groups.colours).size,4);
    check('four differently coloured copies share rolled initiative; modifiers, allies, players and fixed zero remain distinct; toggling does not alter combat');

    const recovery = await page.evaluate(() => {
        const {Creature,tracker,plugin}=fixture;
        const condition=plugin.data.statuses.find(s=>s.id===plugin.data.unconsciousId);
        plugin.data.autoStatus=true;plugin.data.autoRemoveUnconscious=true;tracker.setData(plugin.data);
        const auto=new Creature({name:'Auto',hp:10}),manual=new Creature({name:'Manual',hp:10});
        manual.addCondition(condition);tracker.set([auto,manual]);
        tracker.updateCreatures({creature:auto,change:{hp:-10}},{creature:manual,change:{hp:-10}});
        const stored=auto.toJSON(); const restored=Creature.fromJSON(stored,plugin);
        tracker.set([restored,manual]);tracker.updateCreatures({creature:restored,change:{temp:5}});
        const tempKept=[...restored.status].some(s=>s.name===condition.name);
        tracker.updateCreatures({creature:restored,change:{hp:3}},{creature:manual,change:{hp:3}});
        const removed=!restored.status.size,manualKept=manual.status.size===1;
        plugin.data.autoRemoveUnconscious=false;tracker.setData(plugin.data);
        tracker.updateCreatures({creature:restored,change:{hp:-20}});tracker.updateCreatures({creature:restored,change:{hp:3}});
        const offKept=restored.status.size===1;
        const deliberate=new Creature({name:'Deliberate',hp:1}); tracker.set([deliberate]);plugin.data.autoRemoveUnconscious=true;tracker.setData(plugin.data);
        tracker.updateCreatures({creature:deliberate,change:{hp:-1}});deliberate.addCondition(condition);tracker.updateCreatures({creature:deliberate,change:{hp:1}});
        return {stored:stored.autoUnconsciousName===condition.name,tempKept,removed,manualKept,offKept,deliberateKept:deliberate.status.size===1};
    });
    assert.ok(Object.values(recovery).every(Boolean));check('automatic Unconscious provenance survives save/load; healing clears only automatic conditions, respecting opt-out and temp HP');

    const damageLogs = await page.evaluate(() => {
        const { Creature, tracker, plugin, log } = fixture;
        const original = { autoStatus: plugin.data.autoStatus, unconsciousId: plugin.data.unconsciousId };
        const unconscious = plugin.data.statuses.find(status => status.id === "Unconscious");
        const configure = (autoStatus, unconsciousId = "Unconscious") => {
            Object.assign(plugin.data, { autoStatus, unconsciousId });
            tracker.setData(plugin.data);
        };
        const quick = (creature) => {
            tracker.openQuickHealth(creature, document.body);
            tracker.applyQuickHealth(2);
            return log.at(-1)[0];
        };
        const effect = (creature, statuses = [], others = []) => {
            tracker.openEffect(creature);
            for (const other of others) tracker.setUpdate(other);
            tracker.doUpdate("2", statuses, "");
            return log.at(-1);
        };
        const read = (row, message) => [
            row.hp, row.temp, [...row.status].map(status => status.name), row.autoUnconsciousName ?? null,
            message.automaticCondition ? [message.automaticCondition.name, message.automaticCondition.knockedUnconscious] : null,
            message.status
        ];
        const drop = new Creature({name:"Drop",hp:1}), shielded = new Creature({name:"Shielded",hp:1});
        const manual = new Creature({name:"Manual",hp:1}), preExisting = new Creature({name:"Existing",hp:1});
        const unknown = new Creature({name:"Unknown"}), off = new Creature({name:"Off",hp:1});
        const configured = new Creature({name:"Configured",hp:1});
        shielded.temp = 2;
        preExisting.addCondition(unconscious);
        tracker.set([drop, shielded, manual, preExisting, unknown, off, configured]);
        try {
            configure(true);
            const dropFirst = read(drop, quick(drop));
            const dropAgain = read(drop, quick(drop));
            const appliedManual = read(manual, effect(manual, [unconscious])[0]);
            const existing = read(preExisting, quick(preExisting));
            const unknownFirst = read(unknown, effect(unknown)[0]);
            const unknownAgain = read(unknown, effect(unknown)[0]);
            configure(false);
            const offFirst = read(off, quick(off));
            const offAgain = read(off, quick(off));
            configure(true);
            const reenabledFirst = read(off, quick(off));
            const reenabledAgain = read(off, quick(off));
            configure(true, "Stunned");
            const [first, second] = effect(configured, [], [shielded]);
            return {
                dropFirst, dropAgain, appliedManual, existing, unknownFirst, unknownAgain,
                offFirst, offAgain, reenabledFirst, reenabledAgain,
                configured: read(configured, first), shielded: read(shielded, second),
            };
        } finally {
            configure(original.autoStatus, original.unconsciousId);
        }
    });
    assert.deepEqual(damageLogs, {
        dropFirst:[0,0,["Unconscious"],"Unconscious",["Unconscious",true],null],
        dropAgain:[0,0,["Unconscious"],"Unconscious",null,null],
        appliedManual:[0,0,["Unconscious"],null,null,["Unconscious"]],
        existing:[0,0,["Unconscious"],null,null,null],
        unknownFirst:[0,0,["Unconscious"],"Unconscious",["Unconscious",false],null],
        unknownAgain:[0,0,["Unconscious"],"Unconscious",null,null],
        offFirst:[0,0,[],null,null,null],
        offAgain:[0,0,[],null,null,null],
        reenabledFirst:[0,0,["Unconscious"],"Unconscious",["Unconscious",false],null],
        reenabledAgain:[0,0,["Unconscious"],"Unconscious",null,null],
        configured:[0,0,["Stunned"],"Stunned",["Stunned",false],null],
        shielded:[1,0,[],null,null,null],
    });
    check("damage logs each new automatic condition once and respects manual, disabled, unknown and per-target outcomes");

    await page.evaluate(() => {
        const { Creature, plugin, tracker } = fixture;
        plugin.app.scope.register([], "Escape", event => {
            if (event.target instanceof HTMLElement && event.target.matches(".condition-control input")) event.target.blur();
        });
        tracker.set([new Creature({name:"Picker Target",hp:11}), new Creature({name:"Picker Bystander",hp:12})]);
    });
    const targetHealth = page.getByRole("button", {name:"Adjust health: Picker Target"});
    const openPicker = async () => {
        await targetHealth.click();
        await page.getByRole("dialog", {name:"Health: Picker Target"}).getByRole("button", {name:"Apply effect…"}).click();
    };
    const statusPanel = page.getByRole("dialog", {name:"Apply effect",exact:true});
    const conditionField = statusPanel.getByRole("combobox", {name:"Condition",exact:true});
    const choices = statusPanel.getByRole("listbox", {name:"Available conditions"});
    await openPicker();
    await conditionField.click();
    await choices.waitFor();
    assert.equal(await choices.getByRole("option").count(),16);
    await page.screenshot({path:path.join(out,"desktop-condition-choices.png")});
    await conditionField.fill("Bli");
    await conditionField.press("Escape");
    await choices.waitFor({state:"hidden"});
    assert.equal(await statusPanel.isVisible(),true);
    assert.equal(await conditionField.inputValue(),"Bli");
    await conditionField.press("Escape");
    await statusPanel.waitFor({state:"hidden"});

    await openPicker();
    await statusPanel.getByLabel("Damage per target").press("Tab");
    assert.equal(await conditionField.evaluate(input => document.activeElement===input),true);
    await choices.waitFor();
    await conditionField.pressSequentially("Bli");
    assert.deepEqual(await choices.getByRole("option").allTextContents(),["Blinded"]);
    await conditionField.press("ArrowDown");
    assert.equal(await choices.getByRole("option",{selected:true}).innerText(),"Blinded");
    await conditionField.press("Enter");
    assert.equal(await conditionField.inputValue(),"Blinded");
    await choices.waitFor({state:"hidden"});
    await statusPanel.getByRole("button",{name:"Add to effect",exact:true}).click();
    await conditionField.fill("Custom mark");
    await choices.waitFor({state:"hidden"});
    await conditionField.press("Enter");
    await statusPanel.getByRole("button",{name:"Apply",exact:true}).click();
    assert.deepEqual(await page.evaluate(() => fixture.tracker.getOrderedCreatures()
        .map(row => [row.name,row.hp,[...row.status].map(status=>status.name)]).sort()), [
            ["Picker Bystander",12,[]], ["Picker Target",11,["Blinded","Custom mark"]]
        ]);
    check("desktop condition choices open on first click or Tab, filter, dismiss and apply full and custom names to one target");

    await page.evaluate(()=>{
        fixture.tracker.set([fixture.first,fixture.second]);fixture.first.hp=5;fixture.second.hp=6;
        fixture.tracker.openEffect(fixture.first);fixture.tracker.setUpdate(fixture.second);
    });
    const panel=page.getByRole('dialog',{name:'Apply effect',exact:true});
    await panel.getByRole('button',{name:'Heal',exact:true}).click();
    await panel.getByLabel('Heal each target for',{exact:true}).fill('12');
    await panel.getByRole('button',{name:'Goblin 1',exact:true}).click();
    assert.equal(await page.evaluate(()=>window.openedCombatant===fixture.first.id),true);
    const secondId = await page.evaluate(() => fixture.second.id);
    await panel.getByLabel('Creature statblock').selectOption(secondId);
    await panel.getByText('Statblock for Goblin 2',{exact:true}).waitFor();
    await panel.getByRole('button',{name:'Back to effect',exact:true}).click();
    assert.equal(await panel.isVisible(),true);assert.equal(await panel.getByLabel('Heal each target for',{exact:true}).inputValue(),'12');
    await page.evaluate(()=>{for(const entry of fixture.get(fixture.tracker.updating).values()){entry.saved=true;entry.resist=true;}});
    await panel.getByLabel('Set individual healing amounts',{exact:true}).check();
    await panel.getByLabel('Healing for Goblin 2',{exact:true}).fill('4');
    await panel.getByRole('button',{name:'Apply',exact:true}).click();
    assert.deepEqual(await page.evaluate(()=>[fixture.first.hp,fixture.second.hp]),[17,10]);
    check('group heal applies per target with optional overrides; damage saves/resistance do not reduce healing; statblock clicks retain draft');

    await page.evaluate(()=>fixture.tracker.openEffect(fixture.first));
    await panel.getByRole('button',{name:'Temp HP',exact:true}).click();await panel.locator('.updating-hp input[type=text]').first().fill('8');await panel.getByRole('button',{name:'Apply',exact:true}).click();
    assert.equal(await page.evaluate(()=>fixture.first.temp),8);
    await page.evaluate(()=>fixture.tracker.openEffect(fixture.first));await panel.getByRole('button',{name:'Max HP',exact:true}).click();
    await panel.locator('.updating-hp input[type=text]').first().fill('5');await panel.getByRole('button',{name:'Apply',exact:true}).click();
    assert.equal(await page.evaluate(()=>fixture.first.current_max),35);
    await page.evaluate(()=>fixture.tracker.openEffect(fixture.first));
    await panel.getByRole('button',{name:'Temp HP',exact:true}).click();
    await panel.getByLabel('Temporary HP action',{exact:true}).selectOption('remove');
    await panel.locator('.updating-hp input[type=text]').first().fill('3');
    await panel.getByRole('button',{name:'Apply',exact:true}).click();
    assert.equal(await page.evaluate(()=>fixture.first.temp),5);
    await page.evaluate(()=>{
        fixture.first.addCondition({name:'Custom condition',id:'old-custom-id',description:''});
        fixture.tracker.openEffect(fixture.first);
    });
    await panel.getByRole('button',{name:'Conditions',exact:true}).click();
    await panel.getByLabel('Condition',{exact:true}).fill('Custom condition');
    await panel.getByRole('button',{name:'Add to effect',exact:true}).click();
    await panel.getByLabel('Conditions',{exact:true}).selectOption('remove');
    await panel.getByRole('button',{name:'Apply',exact:true}).click();
    assert.equal(await page.evaluate(()=>[...fixture.first.status].some(s=>s.name==='Custom condition')),false);
    check('temporary HP grant/removal, maximum HP and removing saved custom conditions retain expected behaviour');

    await page.getByRole('button',{name:'Save',exact:true}).click();
    const save=page.getByRole('dialog',{name:'Save encounter',exact:true});await save.getByLabel('Encounter name',{exact:true}).fill('Playtest save');await save.getByRole('button',{name:'Save encounter',exact:true}).click();
    await save.waitFor({state:'detached'});
    await page.getByRole('button',{name:'Save',exact:true}).click();await save.getByLabel('Encounter name',{exact:true}).fill('Playtest save');await save.getByRole('button',{name:'Save encounter',exact:true}).click();
    await save.getByRole('button',{name:'Overwrite encounter',exact:true}).click();
    await save.waitFor({state:'detached'});
    await page.getByRole('button',{name:'Load',exact:true}).click();
    const load=page.getByRole('dialog',{name:'Load encounter',exact:true});
    await load.getByRole('searchbox').fill('playtest');
    await load.getByRole('button',{name:/^Playtest save /}).click();
    await load.waitFor({state:'detached'});
    await page.getByRole('button',{name:'Load',exact:true}).click();
    await load.getByRole('button',{name:'Delete Playtest save',exact:true}).click();
    await load.getByRole('button',{name:'Keep',exact:true}).click();
    await load.getByRole('button',{name:'Delete Playtest save',exact:true}).click();
    await load.getByRole('button',{name:'Confirm deletion of Playtest save',exact:true}).click();
    await load.getByRole('button',{name:/^Playtest save /}).waitFor({state:'detached'});
    await load.getByRole('button',{name:'Close encounter library',exact:true}).click();
    check('tracker saves, searches the shared library and confirms overwrite or deletion');

    await page.evaluate(()=>{
        [fixture.first,fixture.second]=fixture.get(fixture.tracker);
        fixture.first.active=true;fixture.first.initiative=19;fixture.second.initiative=8;
        fixture.plugin.players=new Map([['Aria',new fixture.Creature({name:'Aria',hp:22,ac:15,level:3,player:true})]]);
    });
    for(const role of ['ally','player']){
        await page.getByRole('button',{name:'Add',exact:true}).click();const form=page.locator('.coz-add-combatant');
        await form.getByLabel('Combatant type',{exact:true}).selectOption(role);
        if(role==='player'){await form.getByLabel('Search saved players',{exact:true}).fill('Aria');await form.getByRole('button',{name:'Aria',exact:true}).click();}
        else {await form.getByLabel('Search bestiary',{exact:true}).fill('Ogre');await form.getByRole('button',{name:'Ogre',exact:true}).click();}
        if(role==='ally') await form.getByLabel('Initiative method').selectOption('manual');
        await form.getByLabel('Initiative',{exact:true}).fill('0');await form.getByRole('button',{name:'Add to encounter',exact:true}).click();
        assert.equal(await form.count(),0);
    }
    const added=await page.evaluate(()=>fixture.get(fixture.tracker).map(c=>({name:c.name,player:!!c.player,ally:c.friendly,initiative:c.initiative,active:!!c.active})));
    assert.equal(added[0].initiative,19);assert.equal(added[0].active,true);assert.equal(added[1].initiative,8);
    assert.deepEqual(added.slice(2),[{name:'Ogre',player:false,ally:true,initiative:0,active:false},{name:'Aria',player:true,ally:false,initiative:0,active:false}]);
    assert.equal(await page.locator('.name.ally').evaluate(el=>getComputedStyle(el).fontWeight),'700');
    check('bestiary allies and saved players can be added ad hoc at initiative zero without disturbing active combat; allies are bold');

    await page.getByRole('button',{name:'Test player view',exact:true}).click();
    const player=page.locator('.test-player');assert.equal(await player.locator('.mini-colour').count(),2);
    await page.evaluate(()=>{fixture.second.hidden=true;fixture.tracker.update();});assert.equal(await player.locator('.mini-colour').count(),1);
    await page.evaluate(()=>{fixture.plugin.data.showPlayerViewColours=false;fixture.tracker.setData(fixture.plugin.data);});assert.equal(await player.locator('.mini-colour').count(),0);
    check('player-view colours are read-only, respect hidden creatures and have an independent visibility setting');

    await page.evaluate(() => {
        const { first, second, plugin, tracker, Creature } = fixture;
        second.hidden = false;
        const hero = new Creature({name:'Hero', hp:21, ac:19, player:true});
        const hidden = new Creature({name:'Goblin', hp:30, ac:11, hidden:true});
        const ally = new Creature({name:'Goblin', hp:30, ac:10, friendly:true});
        tracker.set([first, second, hero, hidden, ally]);
        plugin.data.diplayPlayerHPValues = false;
        tracker.setData(plugin.data);
        tracker.setState(false);
    });
    const heroHP = player.locator('tbody tr').filter({hasText:'Hero'}).locator('td').nth(2);
    assert.equal(await heroHP.innerText(),'Healthy');
    for (const [mode, outside, full, wounded] of [
        ['outsideCombat',true,false,false], ['whenFull',false,true,false],
        ['outsideCombatOrFull',true,true,false], ['never',false,false,false]
    ]) {
        for (const [combat,hp,expected] of [[false,15,outside],[true,21,full],[true,15,wounded]]) {
            await page.evaluate(({mode,combat,hp})=>{
                const {tracker,plugin}=fixture;
                plugin.data.playerHPException=mode;
                tracker.setData(plugin.data);
                tracker.setState(combat);
                tracker.getOrderedCreatures().find(c=>c.player).hp=hp;
                tracker.update();
            },{mode,combat,hp});
            assert.equal((await heroHP.innerText()).includes('/21'), expected, mode);
        }
    }
    check('Player View honours legacy privacy and all conditional HP modes across combat transitions');
    const visibility = await page.evaluate(() => {
        const {tracker,first,second,plugin}=fixture;
        const damage=()=>tracker.updateCreatures({creature:first,change:{hp:-2}});
        damage();
        const off=first.revealedAC;
        plugin.data.playerViewAC='individual';
        tracker.setData(plugin.data);
        first.temp=3;
        damage();
        const absorbed=first.revealedAC;
        damage();
        const individual=[first.revealedAC,second.revealedAC];
        tracker.setACVisibility(first,false);
        const manual=first.revealedAC;
        plugin.data.playerViewAC='sameName';
        tracker.setData(plugin.data);
        damage();
        const shared=tracker.getEncounterState().creatures.filter(c=>c.revealedAC).map(c=>c.id);
        return {off, absorbed, individual, manual, shared:shared.sort(), expected:[first.id,second.id].sort()};
    });
    assert.deepEqual(visibility.individual,[true,false]);
    assert.deepEqual([visibility.off,visibility.absorbed,visibility.manual],[false,false,false]);
    assert.deepEqual(visibility.shared,visibility.expected);
    assert.equal(await player.locator('th').count(),5);
    assert.equal(await player.locator('tbody tr td:nth-child(4)').allInnerTexts().then(xs=>xs.filter(Boolean).length),2);
    await page.evaluate(()=>fixture.tracker.reset());
    assert.equal(await player.locator('th').count(),4);
    check('enemy AC respects opt-in, absorbed damage, visibility, friendly rows, manual hide and reset');

    await page.evaluate(()=>fixture.tracker.openEffect(fixture.first));
    const handle=panel.getByRole('button',{name:'Move effect panel',exact:true});const before=await panel.boundingBox();await handle.focus();await handle.press('ArrowLeft');
    const after=await panel.boundingBox();assert.equal(Math.round(after.x),Math.round(before.x-20));
    await page.screenshot({path:path.join(out,'effects-wide.png')});
    await page.setViewportSize({width:360,height:500});
    await page.waitForFunction(()=>{const b=document.querySelector('.effect-panel').getBoundingClientRect();return b.x>=0&&b.y>=0&&b.right<=360&&b.bottom<=500;});
    const bounds=await panel.boundingBox();
    assert.ok(bounds.x>=0&&bounds.y>=0&&bounds.x+bounds.width<=360&&bounds.y+bounds.height<=500);
    await page.screenshot({path:path.join(out,'effects-narrow.png')});
    await panel.getByRole('button',{name:'Close effect panel',exact:true}).click();
    check('effect panel can be moved and stays inside a narrow viewport');

    await page.setViewportSize({ width: 720, height: 600 });
    await page.goto(url + '?tracker-drawer');
    const setInitiative = page.getByRole('button', { name: 'Set player initiative', exact: true });
    assert.equal(await setInitiative.count(), 0);
    await page.evaluate(() => {
        const { Creature, plugin, tracker } = fixture;
        const aria = new Creature({ name: 'Aria', player: true }, 18);
        aria.active = true;
        tracker.set([aria, new Creature({ name: 'Guard' }, 14), new Creature({ name: 'Borin', player: true }, 6)]);
        const save = plugin.saveSettings.bind(plugin);
        window.initiativeSaves = 0;
        plugin.saveSettings = () => { window.initiativeSaves++; return save(); };
    });
    await setInitiative.click();
    const editor = page.getByRole('dialog', { name: 'Set player initiative', exact: true });
    const aria = editor.getByRole('spinbutton', { name: 'Initiative for Aria', exact: true });
    const borin = editor.getByRole('spinbutton', { name: 'Initiative for Borin', exact: true });
    const apply = editor.getByRole('button', { name: 'Apply initiative', exact: true });
    assert.deepEqual(await editor.locator('.initiative-row > span:first-child').allTextContents(), ['Aria', 'Borin']);
    assert.ok(await aria.evaluate(input => document.activeElement === input));
    await aria.fill('');
    assert.ok(await apply.isDisabled());
    await aria.fill('0');
    await aria.press('Tab');
    assert.ok(await borin.evaluate(input => document.activeElement === input));
    await borin.fill('21');
    assert.deepEqual(await editor.locator('.initiative-row > span:first-child').allTextContents(), ['Aria', 'Borin']);
    assert.deepEqual(await page.evaluate(() => fixture.tracker.getOrderedCreatures().map(c => c.initiative)), [18, 14, 6]);
    await apply.click();
    await editor.waitFor({ state: 'detached' });
    assert.deepEqual(await page.evaluate(() => ({
        order: fixture.tracker.getOrderedCreatures().map(c => [c.name, c.initiative, !!c.active]),
        saved: fixture.plugin.data.state.creatures.map(c => c.initiative),
        saves: window.initiativeSaves
    })), { order: [['Borin', 21, false], ['Guard', 14, false], ['Aria', 0, true]], saved: [0, 14, 21], saves: 1 });
    await setInitiative.click();
    await borin.fill('9');
    await borin.press('Escape');
    await editor.waitFor({ state: 'detached' });
    assert.ok(await setInitiative.evaluate(button => document.activeElement === button));
    assert.equal(await page.evaluate(() => window.initiativeSaves), 1);
    check('player initiative entries keep a fixed order and save together while preserving the active combatant');
}
