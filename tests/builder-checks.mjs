import assert from "node:assert/strict";
import path from "node:path";

export async function runBuilderChecks(page, url, out, check) {
    await page.setViewportSize({width: 920, height: 850});
    await page.goto(`${url}?builder`);
    await page.addStyleTag({content: 'main { width:min(820px, 100%); } h5 { font-size:14px; }'});
    const colours = () => page.evaluate(() => [...fixture.get(fixture.encounter)].flatMap(([row]) => row.miniColours));
    const colourButton = index => page.getByRole('button', {name:`Mini Colour Indicator: Goblin ${index}`, exact:true});
    const setColour = async (index, value) => {
        await colourButton(index).click();
        await page.getByLabel('Hex colour', {exact:true}).fill(value);
        await page.getByRole('button', {name:'Apply colour',exact:true}).click();
    };
    const partyPanel = page.locator('.party-panel');
    assert.equal(await partyPanel.getAttribute('open'),'');
    assert.equal(await page.evaluate(() => fixture.plugin.data.builder.showParty),true);
    await page.reload();
    assert.equal(await partyPanel.getAttribute('open'),'');
    await partyPanel.locator('summary').click();
    await page.waitForFunction(() => fixture.plugin.data.builder.showParty === false);
    await page.reload();
    assert.equal(await partyPanel.getAttribute('open'),null);
    await partyPanel.locator('summary').click();
    await page.waitForFunction(() => fixture.plugin.data.builder.showParty === true);
    await page.reload();
    assert.equal(await partyPanel.getAttribute('open'),'');
    await page.addStyleTag({content: 'main { width:min(820px, 100%); } h5 { font-size:14px; }'});
    check('party initialisation does not invert its setting; explicit collapse and expand survive reopening');

    await page.getByLabel('Select a party',{exact:true}).selectOption('Test party');
    assert.equal(await page.locator('.named-player').count(),2);
    assert.match(await page.locator('.party-count').innerText(),/6 in tracker/);
    await page.locator('.named-player').filter({hasText:'Aria'}).getByRole('checkbox').uncheck();
    assert.match(await page.locator('.party-count').innerText(),/5 in tracker/);
    await page.getByLabel('Select a party',{exact:true}).selectOption('');
    assert.equal(await page.locator('.named-player').count(),0);
    assert.match(await page.locator('.party-count').innerText(),/4 in tracker/);
    check('saved party selection and individual inclusion controls retain unnamed player groups');

    const bestiary = page.locator('.bestiary-test-table');
    const xpCells = () => bestiary.locator('.creature-xp').allTextContents().then(values => values.map(value => value.trim()));
    assert.equal(await bestiary.getByRole('button',{name:'XP',exact:true}).count(),1);
    assert.deepEqual(await xpCells(),['50','0','450']);
    await bestiary.getByRole('button',{name:'XP',exact:true}).click();
    assert.deepEqual(await xpCells(),['0','50','450']);
    await bestiary.getByRole('button',{name:'XP',exact:true}).click();
    assert.deepEqual(await xpCells(),['450','50','0']);
    assert.equal(await page.evaluate(() => {
        const data = structuredClone(fixture.plugin.data);
        data.builder.headers = [{text:'Custom',field:'type',type:0},{text:'CR',field:'cr',type:1}];
        delete data.builder.xpColumnAdded;
        const plugin = {...fixture.plugin,data,saveSettings() {}};
        const first = fixture.createTable(plugin,[]);
        if (fixture.get(first).map(h => h.text).join() !== 'Custom,CR,XP') return false;
        first.setHeadersFromState(data.builder.headers.filter(h => h.field !== 'xp'));
        return fixture.get(fixture.createTable(plugin,[])).every(h => h.field !== 'xp');
    }),true);
    check('bestiary XP uses explicit values, preserves zero, falls back to CR, sorts numerically and preserves custom headers');
    const upgradedColumns = await page.evaluate(() => {
        const { createTable, get, plugin: host } = fixture;
        const legacy = { text: 'Legacy rank', field: 'rank', type: 2, func: 'Legacy comparator retained for reference.' };
        const data = structuredClone(host.data);
        data.builder.headers = [legacy];
        data.builder.xpColumnAdded = true;
        const plugin = { ...host, data, saveSettings() {} };
        const table = createTable(plugin, [
            { name: 'Second', rank: 2 },
            { name: 'Tenth', rank: 10 },
            { name: 'Fraction', rank: '1/4' }
        ]);
        const names = () => get(table.creatures).map(row => row.name);
        const original = get(table)[0].toState();
        table.sort(get(table)[0]);
        const fallback = names();
        table.setHeadersFromState([{ ...original, type: 1 }]);
        const reopened = createTable(plugin, get(table.creatures));
        reopened.sort(get(reopened)[0]);
        return { original, fallback, numeric: get(reopened.creatures).map(row => row.name),
            saved: get(reopened)[0].toState() };
    });
    assert.deepEqual(upgradedColumns, {
        original: { text: 'Legacy rank', field: 'rank', type: 2, func: 'Legacy comparator retained for reference.' },
        fallback: ['Fraction', 'Tenth', 'Second'],
        numeric: ['Fraction', 'Second', 'Tenth'],
        saved: { text: 'Legacy rank', field: 'rank', type: 1, func: 'Legacy comparator retained for reference.' }
    });
    check('legacy bestiary columns sort as text and retain their saved script after choosing a numeric sort');
    const refresh = await page.evaluate(() => {
        const { createTable, createFilterStore, get, plugin: host } = fixture;
        const plugin = { ...host, data: structuredClone(host.data), saveSettingsWithNotice() {} };
        const incumbent = { name: "Fen Scout", cr: 1, type: "beast" };
        const oldEnemy = { name: "Fen Drake", cr: 2, type: "dragon" };
        const newEnemy = { name: "Fen Beetle", cr: 0, type: "beast" };
        const newest = { name: "Fen Warden", cr: 5, type: "elemental" };
        const table = createTable(plugin, [incumbent, oldEnemy]);
        const filters = createFilterStore(table.creatures, plugin);
        const type = get(filters.filters).get("ID_DEFAULT_TYPE_FILTER");
        const range = get(filters.filters).get("ID_DEFAULT_CR_FILTER");
        const name = get(table.allHeaders)[0];
        table.sort(name);
        table.sort(name);
        filters.name.set("Fen");
        type.set(["beast"]);
        range.set([0, 1]);
        for (const catalogue of [[], [incumbent, oldEnemy, newEnemy, newest]]) {
            filters.refreshOptions(catalogue);
            table.replaceCreatures(catalogue);
        }
        return {
            active: get(filters.active), search: get(filters.name), types: get(type),
            range: get(range), options: type.options, descending: !get(table.sortDir),
            results: get(filters.filtered).map(row => row.name)
        };
    });
    assert.deepEqual(refresh, {
        active: 3, search: "Fen", types: ["beast"], range: [0, 1], options: ["beast", "dragon", "elemental"],
        descending: true, results: ["Fen Scout", "Fen Beetle"]
    });
    check('bestiary refresh preserves active search, type and range filters and keeps the chosen sort');
    const facets = await page.evaluate(() => {
        const {createTable,createFilterStore,get,plugin:host}=fixture;
        const plugin={...host,data:structuredClone(host.data),saveSettingsWithNotice(){}};
        const rows=[
            {name:'Tower',level:'Hazard 12',trait_01:'Trap',trait_02:'Metal'},
            {name:'Elf',level:'Creature −1',traits:['Sylvan','Elf 10']},
            {name:'Scout',level:2,trait_01:'Elf 2',trait_02:'sylvan'},
            {name:'Missing'}
        ];
        const table=createTable(plugin,rows);
        const filters=createFilterStore(table.creatures,plugin);
        const option=(id,field)=>({id,type:2,text:id,fields:[field],derive:true,options:[]});
        filters.appendGroup([option('type','pf2.type'),{...option('traits','pf2.traits'),contextual:true},
            {id:'manual',type:2,text:'Manual',fields:['name'],derive:false,options:['z','a']}]);
        const map=get(filters.filters), traits=map.get('traits'), type=map.get('type');
        const read=()=>[get(filters.filtered).map(r=>r.name),[...traits.options]];
        const initial=read();
        type.set(['creature']);
        const limited=read();
        traits.set(['elf 2']);
        const matching=read();
        type.set(['hazard']);
        const retained=read();
        filters.reset();
        const restored=read();
        filters.appendGroup([{...option('legacy','trait_01'),fields:['trait_01','trait_02']}]);
        get(filters.filters).get('legacy').set(['metal']);
        const legacy=read()[0];
        filters.reset();
        table.setHeadersFromState([{field:'pf2.level',text:'Level',type:1}]);
        table.sort(get(table)[0]);
        return {initial,limited,matching,retained,restored,legacy,manual:map.get('manual').options,
            sorted:get(table.creatures).map(row=>row.name),untouched:!rows.some(row=>'pf2.type' in row)};
    });
    assert.deepEqual(facets.initial[1],['elf 2','elf 10','metal','sylvan','trap']);
    assert.deepEqual(facets.limited,[['Elf','Scout'],['elf 2','elf 10','sylvan']]);
    assert.deepEqual(facets.matching[0],['Scout']);
    assert.deepEqual(facets.retained,[[],['elf 2','metal','trap']]);
    assert.deepEqual(facets.restored,facets.initial);
    assert.deepEqual(facets.legacy,['Elf','Missing']);
    check('legacy filters keep first-field priority and allow unrelated statblock layouts');
    assert.deepEqual(facets.manual,['z','a']);
    assert.deepEqual(facets.sorted.filter(n=>n!=='Missing'),['Elf','Scout','Tower']);
    assert.ok(facets.untouched);
    check('derived choices sort naturally, optional dependencies preserve selections, manual choices retain order');
    check('PF2e fields use numeric levels, categories and both trait formats without changing the source');
    await page.getByRole('button',{name:'Add Goblin from bestiary',exact:true}).click();
    await page.getByRole('button',{name:'Add another Goblin',exact:true}).click();
    assert.equal(await page.locator('.encounter-creature-card').count(),1);
    assert.equal(await page.locator('.creature-copy').count(),3);
    assert.equal(await page.getByLabel('Number of Goblin',{exact:true}).inputValue(),'3');
    assert.match(await page.locator('.party-context').innerText(),/4 enabled players/);
    assert.match(await page.locator('.difficulty-band[data-tier=Low]').getAttribute('aria-description'),/200 to below 300 XP/);
    assert.match(await page.locator('.difficulty-caption').innerText(),/Trivial\s+150 XP/);
    assert.match(await page.locator('.stats').innerText(),/50 XP each\s+·\s+150 XP total/);
    check('builder adds nested copies and counts all four unnamed players in party budgets');

    await colourButton(1).click();
    await page.getByRole('button',{name:'Use recent colour #123ABC',exact:true}).waitFor();
    await page.getByRole('button',{name:'Cancel',exact:true}).click();
    for (const [index,colour] of [[1,'#FF0000'],[2,'#0000FF'],[3,'#00FF00']]) await setColour(index,colour);
    assert.deepEqual(await colours(),['#FF0000','#0000FF','#00FF00']);
    await page.getByRole('button',{name:'Remove Goblin 2',exact:true}).click();
    assert.deepEqual(await colours(),['#FF0000','#00FF00']);
    assert.equal((await page.locator('.group-total').innerText()).trim(),'100 XP total');
    await page.getByRole('button',{name:'Add Goblin from bestiary',exact:true}).click();
    assert.deepEqual(await colours(),['#FF0000','#00FF00',null]);
    assert.equal(await page.locator('.encounter-creature-card').count(),1);
    check('individual colour pickers share recent history; removing a middle copy preserves its neighbours');

    await colourButton(2).click(); await page.getByRole('button',{name:'No colour',exact:true}).click();
    assert.deepEqual(await colours(),['#FF0000',null,null]);
    await setColour(2,'#0000FF');
    await page.getByRole('button',{name:'Hide Goblin from player view',exact:true}).click();
    assert.match(await page.locator('.difficulty-caption').innerText(),/150 XP/);
    await page.getByRole('button',{name:'Make Goblin an ally',exact:true}).click();
    assert.match(await page.locator('.difficulty-caption').innerText(),/0 XP/);
    assert.equal((await page.locator('.group-total').innerText()).trim(),'150 XP total');
    assert.match(await page.locator('.group-total').getAttribute('aria-description'),/Allies are excluded/);
    assert.match(await page.locator('.party-context').innerText(),/3 allied creatures excluded/);
    assert.deepEqual(await page.evaluate(() => fixture.catalogueGoblin),{name:'Goblin',hp:30,ac:14,cr:'1/4',xp:50});
    await page.getByRole('button',{name:'Make Goblin an enemy',exact:true}).click();
    check('clearing colours works; hidden enemies count, allies do not, and bestiary data stays unchanged');

    await page.getByRole('button',{name:'Save this encounter and its Mini Colour Indicators',exact:true}).click();
    const saveDialog = page.getByRole('dialog',{name:'Save encounter',exact:true});
    const saveBounds = await saveDialog.boundingBox();
    const viewport = page.viewportSize();
    assert.ok(Math.abs(saveBounds.x + saveBounds.width / 2 - viewport.width / 2) < 2);
    assert.ok(Math.abs(saveBounds.y + saveBounds.height / 2 - viewport.height / 2) < 2);
    await page.getByRole('dialog').locator('input').fill('Colour test');
    await page.getByRole('dialog',{name:'Save encounter'}).getByRole('button',{name:'Save encounter',exact:true}).click();
    await page.getByRole('dialog',{name:'Save encounter'}).waitFor({state:'detached'});
    const saved = await page.evaluate(() => fixture.plugin.data.encounters['Colour test'].creatures);
    assert.deepEqual(saved.filter(c => !c.player).map(c => c.baseColor ?? null),['#FF0000','#0000FF',null]);
    assert.equal(saved.filter(c => c.player).length,4);
    assert.equal(new Set(saved.map(c => c.id)).size,7);
    await page.getByRole('button',{name:'Clear the encounter creatures; keep the selected party',exact:true}).click();
    await page.getByRole('button',{name:'Load a saved encounter, replacing the current builder contents',exact:true}).click();
    await page.getByRole('dialog',{name:'Load encounter'}).getByRole('button',{name:/^Colour test /}).click();
    assert.equal(await page.locator('.encounter-creature-card').count(),1);
    assert.equal(await page.locator('.creature-copy').count(),3);
    assert.deepEqual(await colours(),['#FF0000','#0000FF',null]);
    assert.match(await page.locator('.party-context').innerText(),/4 enabled players/);
    check('saving and loading restores nested groups, individual colours, unique IDs and all players');

    await page.evaluate(() => { navigator.clipboard.writeText = async value => { window.copiedEncounter = value; }; });
    await page.getByRole('button',{name:'Copy an encounter block, including Mini Colour Indicators, to paste into a note',exact:true}).click();
    const parsed = await page.evaluate(async () => {
        const raw = JSON.parse(window.copiedEncounter.replace(/^```encounter\n|```$/g,''));
        return [...await fixture.parser.parseRawCreatures(raw.creatures,false)]
            .map(([creature,count]) => ({colour:creature.baseColor ?? null,count,hidden:creature.hidden}));
    });
    assert.deepEqual(parsed,[{colour:'#FF0000',count:1,hidden:true},{colour:'#0000FF',count:1,hidden:true},{colour:null,count:1,hidden:true}]);
    check('copied encounter blocks round-trip through the parser without merging different colours');

    await page.getByRole('button',{name:'Start this encounter in the initiative tracker',exact:true}).click();
    const started = await page.evaluate(() => fixture.get(fixture.tracker).map(c => ({colour:c.baseColor ?? null,player:c.player,hidden:c.hidden})));
    assert.deepEqual(started.filter(c => !c.player).map(c => c.colour),['#FF0000','#0000FF',null]);
    assert.equal(started.filter(c => c.player).length,4);
    check('starting the actual tracker preserves each copy and its Mini Colour Indicator');

    await page.evaluate(() => {
        const state = JSON.parse(JSON.stringify([...fixture.get(fixture.encounter)]));
        fixture.encounter.empty(); fixture.encounter.setMultiple(state);
    });
    assert.deepEqual(await colours(),['#FF0000','#0000FF',null]);
    const quantity = page.getByLabel('Number of Goblin',{exact:true});
    await quantity.fill('2'); await quantity.press('Tab');
    assert.deepEqual(await colours(),['#FF0000','#0000FF']);
    await quantity.fill('3'); await quantity.press('Tab');
    assert.deepEqual(await colours(),['#FF0000','#0000FF',null]);
    for (const invalid of ['', '0', '-1', '1.5']) {
        await quantity.fill(invalid); await quantity.press('Tab');
        assert.equal(await quantity.inputValue(),'3');
        assert.deepEqual(await colours(),['#FF0000','#0000FF',null]);
    }
    check('workspace restoration and quantity changes retain the appropriate individual colours');

    await page.evaluate(() => { fixture.builderPlayers.empty(); fixture.builderPlayers.add({isPlayer:false,enabled:true,count:4,level:1}); });
    await page.getByLabel('Number of players in group 1',{exact:true}).fill('2');
    assert.match(await page.locator('.difficulty-band[data-tier=Low]').getAttribute('aria-description'),/100 to below 150 XP/);
    assert.equal(await page.locator('.difficulty-caption strong').innerText(),'Moderate');
    await page.getByLabel('Level of player group 1',{exact:true}).fill('');
    assert.equal(await page.locator('.difficulty-caption strong').innerText(),'Add party levels');
    await page.getByLabel('Level of player group 1',{exact:true}).fill('1');
    await page.getByLabel('Number of players in group 1',{exact:true}).fill('4');
    await page.getByLabel('Exclude from encounter difficulty',{exact:true}).click();
    assert.equal(await page.locator('.difficulty-caption strong').innerText(),'Add party levels');
    await page.getByLabel('Include in encounter difficulty',{exact:true}).click();
    assert.equal(await page.locator('.difficulty-caption strong').innerText(),'Trivial');
    await page.getByRole('button',{name:'Calculation details',exact:true}).click();
    assert.equal(await page.locator('.difficulty-bands').isVisible(),true);
    assert.equal(await page.locator('.difficulty-distance').isVisible(),true);
    assert.equal(await page.locator('.next-bracket').innerText(),'50 XP to Low');
    await page.getByRole('button',{name:'Calculation details',exact:true}).click();
    check('budgets react to quantities, level edits and disabled players; collapsing details keeps the gauge visible');

    await page.getByLabel('Select a party',{exact:true}).selectOption('Test party');
    const addCopy = page.getByRole('button',{name:'Add another Goblin',exact:true});
    for (const selector of ['.builder-party','.builder-difficulty','.creature-copies']) {
        const region = page.locator(selector);
        assert.equal(await region.getAttribute('aria-label'),null);
        assert.ok(await region.getAttribute('aria-labelledby'));
        const bounds = await region.boundingBox();
        await region.hover({position:{x:5,y:bounds.height-6}});
        await page.waitForTimeout(400);
        assert.equal(await page.getByRole('tooltip').count(),0);
    }
    assert.equal(await page.getByRole('region',{name:'Encounter party',exact:true}).count(),1);
    assert.equal(await page.getByRole('region',{name:'Encounter difficulty summary',exact:true}).count(),1);
    assert.equal(await page.getByRole('group',{name:'Goblin copies',exact:true}).count(),1);
    await page.addStyleTag({content: '.markdown-rendered h3, .markdown-rendered h5 {font-size:9px;color:red;font-family:serif;font-variant:small-caps;letter-spacing:3px;text-transform:uppercase;}'});
    for (const name of ['Party','Encounter difficulty','Colour test']) {
        const style = await page.getByRole('heading',{name,exact:true}).evaluate(el => ({
            size:getComputedStyle(el).fontSize,variant:getComputedStyle(el).fontVariant,
            transform:getComputedStyle(el).textTransform,color:getComputedStyle(el).color
        }));
        assert.deepEqual(style,{size:'16px',variant:'normal',transform:'none',color:'rgb(229, 230, 236)'});
    }
    check('general section space has no tooltips, regions retain accessible names, and headings override tiny theme formatting');
    await addCopy.hover();
    const tooltip = page.getByRole('tooltip');
    await tooltip.waitFor();
    assert.match(await tooltip.getAttribute('class'),/coz-initiative-tooltip/);
    assert.match(await tooltip.innerText(),/Mini Colour Indicator/);
    assert.equal(await addCopy.getAttribute('title'),null);
    assert.equal(await page.locator('.builder-fixture [title]').count(),0);
    assert.equal(await page.getByRole('button',{name:'Start this encounter in the initiative tracker',exact:true}).getAttribute('data-tooltip-classes'),'coz-initiative-tooltip');
    const styled = await tooltip.evaluate(el => ({background:getComputedStyle(el).backgroundColor,text:getComputedStyle(el).color}));
    assert.deepEqual(styled,{background:'rgb(41, 43, 50)',text:'rgb(229, 230, 236)'});
    await page.screenshot({path:path.join(out,'builder-tooltip-dark.png')});
    await page.mouse.move(0,0);
    check('builder tooltips share the native host styling without browser titles or losing accessible action names');
    await page.locator('.builder-fixture').screenshot({path:path.join(out,'builder-nested.png')});
    await page.addStyleTag({content: ':root { --background-primary:#ece4d3; --background-secondary:#e4dbc8; --text-normal:#372e28; --text-muted:#675b4d; --text-faint:#aaa294; --background-modifier-border:#c4bba7; } body {background:#ece4d3;color:#372e28} button,input {color:inherit;background:var(--background-secondary)}'});
    await page.setViewportSize({width:390,height:800});
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true);
    await colourButton(3).click();
    const bounds = await page.getByRole('dialog',{name:'Mini Colour Indicator picker'}).boundingBox();
    assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= 390 && bounds.y >= 0 && bounds.y + bounds.height <= 800);
    await page.screenshot({path:path.join(out,'builder-narrow-picker.png')});
    await page.getByLabel('Hex colour',{exact:true}).press('Escape');
    await addCopy.hover();
    await tooltip.waitFor();
    assert.deepEqual(await tooltip.evaluate(el => ({background:getComputedStyle(el).backgroundColor,text:getComputedStyle(el).color})),
        {background:'rgb(228, 219, 200)',text:'rgb(55, 46, 40)'});
    await page.screenshot({path:path.join(out,'builder-tooltip-light.png')});
    check('nested builder and its colour picker fit a narrow pane in the light theme');

    await page.evaluate(() => {
        fixture.builderPlayers.empty();
        fixture.builderPlayers.add({isPlayer:false,enabled:true,count:4,level:5});
    });
    for (const [xp,next,previous] of [[0,'2,000 XP to Low','Lowest bracket'],
        [2000,'1,000 XP to Moderate','Remove 1 XP for Trivial'],
        [2999,'1 XP to Moderate','Remove 1,000 XP for Trivial'],
        [3000,'1,400 XP to High','Remove 1 XP for Low'],
        [3700,'700 XP to High','Remove 701 XP for Low'],
        [4400,'Highest bracket','Remove 1 XP for Moderate']]) {
        await page.evaluate(xp => {
            fixture.encounter.empty();
            fixture.encounter.add({name:'Boundary test',xp});
        },xp);
        assert.equal(await page.locator('.next-bracket').innerText(),next);
        assert.equal(await page.locator('.previous-bracket').innerText(),previous);
    }
    assert.match(await page.locator('.difficulty-legend').innerText(),/2,000–<3,000 XP/);
    assert.equal(await page.locator('.difficulty-legend small').count(),4);
    await page.evaluate(() => fixture.builderPlayers.empty());
    assert.equal(await page.locator('.difficulty-distance').count(),0);
    check('builder retains visible bracket ranges and exact XP distances in both directions, clearing them without party levels');
}
