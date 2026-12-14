import assert from "node:assert/strict";

export async function runAddHpChecks(page, url, check) {
    await page.goto(url);
    for (const [name, preference, override, expected, rolls, count = 1] of [
        ["Default",true,null,47,1], ["Override off",true,false,59,0],
        ["Reopened",true,null,47,1], ["Off",false,null,59,0],
        ["Override on",false,true,47,1], ["Off reopened",false,null,59,0],
        ["Fixed",true,true,59,0], ["Missing dice",true,true,59,0],
        ["Absent provider",true,null,59,0], ["Manual",true,null,0,0],
        ["Player",true,null,59,0], ["Copies",true,null,47,3,3],
    ]) {
        await page.evaluate(({name,preference}) => {
            const {plugin,tracker} = fixture;
            tracker.set([]);
            plugin.data.rollHP=preference;
            const source={name:"Ogre",hp:59,ac:11,level:1,modifier:1,hit_dice:"7d10+21"};
            if(name==="Fixed") source.rollHP=false;
            if(name==="Missing dice") delete source.hit_dice;
            plugin.bestiary=[source];
            plugin.players=new Map([["Ogre",source]]);
            plugin.canUseDiceRoller=name!=="Absent provider";
            window.hpCalls=[];
            plugin.getRoller=expr=>({rollSync:()=>{window.hpCalls.push(expr);return 47;}});
        },{name,preference});
        await page.getByRole("button",{name:"Add",exact:true}).click();
        const form=page.locator(".coz-add-combatant");
        if(name==="Player") await form.getByLabel("Combatant type").selectOption("player");
        await form.locator("input[type=search]").fill("Ogr");
        await form.getByRole("button",{name:"Ogre",exact:true}).click();
        await form.getByLabel("Initiative method").selectOption("manual");
        await form.getByLabel("Initiative",{exact:true}).fill("12");
        if(count>1) await form.getByLabel("Quantity",{exact:true}).fill(String(count));
        await form.locator("summary").click();
        const box=form.getByRole("checkbox",{name:"Roll HP from available hit dice"});
        if(["Player","Absent provider"].includes(name)) assert.equal(await box.count(),0);
        else {
            assert.equal(await box.isChecked(),preference,name);
            if(override!==null) await box.setChecked(override);
            if(name==="Manual") {
                await form.locator('input[aria-label="HP"]').fill("0");
                assert.equal(await box.isChecked(),false);
            }
        }
        await form.getByRole("button",{name:"Add to encounter"}).click();
        await form.waitFor({state:"detached"});
        const result=await page.evaluate(()=>({
            pref:fixture.plugin.data.rollHP, rolls:window.hpCalls,
            rows:fixture.tracker.getOrderedCreatures().map(c=>[c.hp,c.current_max,c.max,c.player===true])
        }));
        assert.deepEqual(result,{pref:preference,rolls:Array(rolls).fill("7d10+21"),
            rows:Array(count).fill([expected,expected,expected,name==="Player"])},name);
    }
    check("Add honours the saved HP preference on reopen, local overrides, manual HP, players, fixed sources, missing dice and individual rolls");
}
