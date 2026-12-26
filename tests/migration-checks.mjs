import assert from "node:assert/strict";

const button = (scope, name) => scope.getByRole("button", { name, exact: true });
const label = (scope, name) => scope.getByLabel(name, { exact: true });

async function liveDisplay(page, url, check) {
    await page.goto(url);
    await page.evaluate(() => {
        const { tracker, first, second, plugin, Creature } = fixture;
        const hero = fixture.hero = new Creature({ name: "Hero", hp: 21, ac: 19, player: true });
        hero.initiative = 1;
        tracker.set([first, second, hero]);
        Object.assign(plugin.data, { diplayPlayerHPValues: false, playerHPException: "whenFull", playerViewAC: "individual" });
        tracker.setData(plugin.data);
        tracker.setState(true);
        tracker.setACVisibility(first, true);
        tracker.setACVisibility(second, true);
        // A settings refresh in the adapter could otherwise mask stale rows.
        plugin.saveSettings = async () => {};
        document.body.insertAdjacentHTML("afterbegin",
            '<table id="probe"><tr><th>a</th><th>b</th></tr><tr><td>a</td><td>b</td></tr></table><div id="legend" class="difficulty-legend"><i></i></div>');
    });
    await button(page, "Test player view").click();
    const rows = page.locator(".test-player tbody tr");
    const cells = row => rows.nth(row).locator("td").evaluateAll(list => list.map(td => td.innerText.trim()));
    const original = await rows.first().elementHandle();
    assert.equal((await cells(0))[3], "14");
    assert.equal((await cells(2))[2], "21/21");
    await page.evaluate(() => fixture.tracker.setACVisibility(fixture.first, false));
    assert.deepEqual([(await cells(0))[3], (await cells(1))[3]], ["", "14"]);
    check("Player View hides one revealed AC immediately while its sibling remains revealed");
    await page.evaluate(() => {
        const { tracker, first, hero } = fixture;
        tracker.updateCreatures({ creature: first, change: { hp: -20, initiative: 17, baseColor: "#AB1234",
            status: [{ name: "Marked", hasAmount: true, amount: 2 }] } }, { creature: hero, change: { hp: -8 } });
    });
    assert.deepEqual((await cells(0)).slice(0, 3), ["17", "Goblin 1", "Bloodied"]);
    assert.equal((await cells(0))[3], "14", "actual damage re-reveals individual AC");
    assert.match((await cells(0))[4], /Marked.*2/);
    assert.match(await rows.first().locator(".mini-colour").getAttribute("title"), /AB1234/i);
    assert.equal((await cells(2))[2], "Hurt");
    await page.evaluate(() => {
        const { tracker, first, hero } = fixture;
        tracker.changeCondition(first, [...first.status][0]);
        tracker.updateCreatures({ creature: first, change: { hp: -10, name: "Warg" } },
            { creature: hero, change: { hp: 8 } });
    });
    assert.deepEqual((await cells(0)).slice(1), ["Warg", "Defeated", "14", ""]);
    assert.equal((await cells(2))[2], "21/21");
    assert.ok(await original.evaluate(node => node.isConnected));
    await page.evaluate(() => fixture.tracker.updateCreatures({ creature: fixture.first, change: { hidden: true } }));
    assert.equal(await rows.count(), 2);
    assert.doesNotMatch(await page.locator(".test-player").innerText(), /Warg/);
    check("one mounted player display tracks HP privacy, defeat, initiative, status, colour, rename and hiding");
    await page.evaluate(() => fixture.tracker.openEffect(fixture.second));
    await page.locator(".updating-creature-table").waitFor();
    assert.deepEqual(await page.locator("#probe :is(th,td)").evaluateAll(nodes => nodes.map(node => {
        const css = getComputedStyle(node);
        return [css.padding, css.textAlign];
    })), Array(4).fill(["9px 5px", "left"]));
    assert.equal(await page.locator("#legend i").evaluate(el => getComputedStyle(el).backgroundColor), "rgba(0, 0, 0, 0)");
    check("mounted effect and difficulty styles leave unrelated tables and legends alone");
}

async function effects(page, url, check) {
    await page.goto(url + "?tracker-drawer");
    await page.evaluate(() => {
        const { tracker, first, second } = fixture;
        tracker.updateCreatures({ creature: first, change: { hp: -25, status: [{ name: "Slow", hasAmount: true, amount: 2 }] } },
            { creature: second, change: { hp: -24 } });
    });
    const statuses = page.locator(".statuses").first();
    await statuses.getByText("Slow", { exact: true }).click();
    await statuses.locator(".amount span").click();
    await statuses.evaluate(el => el.click());
    await button(statuses, "Increase Slow").click();
    assert.equal(await page.evaluate(() => window.openedCombatant), undefined);
    await button(page, "Open statblock: Goblin 1").click();
    assert.equal(await page.evaluate(() => window.openedCombatant === fixture.first.id), true);
    check("condition label, count, background and actions stay separate from statblock clicks");
    await page.evaluate(() => { fixture.tracker.openEffect(fixture.first); fixture.tracker.setUpdate(fixture.second); });
    const panel = page.getByRole("dialog", { name: "Apply effect", exact: true });
    await button(panel, "Heal").click();
    await label(panel, "Heal each target for").fill("12");
    await label(panel, "Set individual healing amounts").check();
    const field = label(panel, "Healing for Goblin 2");
    const hp = () => page.evaluate(() => [fixture.first.hp, fixture.second.hp]);
    for (const invalid of ["-5", "abc"]) {
        await field.fill(invalid);
        await button(panel, "Apply").click();
        assert.ok(await panel.getByRole("alert").isVisible());
        assert.deepEqual(await hp(), [5, 6]);
    }
    await field.fill("0");
    await button(panel, "Apply").click();
    assert.deepEqual(await hp(), [17, 6]);
    check("individual healing rejects negatives and text, preserves the panel and accepts an explicit zero");
}

async function combatant(page, phone, url, check) {
    await page.goto(url + "?edit");
    await page.locator(".dice button").click();
    assert.equal(await page.locator("#add-init").inputValue(), "10");
    await button(page, "Cancel").click();
    assert.equal(await page.evaluate(() => fixture.first.initiative), 15);
    await page.reload();
    await page.locator(".dice button").click();
    await button(page, "Save").click();
    assert.equal(await page.evaluate(() => fixture.first.initiative), 10);
    check("real Edit roll is visible in the draft and only changes the combatant on Save");
    await phone.goto(url + "?edit");
    for (const [name, number] of [["HP", "17"], ["AC", "0"], ["Initiative", "8"]]) {
        const trigger = button(phone, name);
        await trigger.tap();
        for (const digit of number) await button(phone.locator(".keypad"), digit).tap();
        await button(phone, "Set").tap();
        assert.equal(await trigger.innerText(), number);
    }
    await button(phone, "Save").tap();
    assert.deepEqual(await phone.evaluate(() => [fixture.first.hp, Number(fixture.first.current_ac), fixture.first.initiative]), [17, 0, 8]);
    check("touch Edit keypad updates visible HP, AC and initiative and writes the same values");
}
async function bestiary(page, url, check) {
    await page.goto(url + "?builder&bestiary");
    const table = page.locator(".bestiary-scroll");
    for (const [column, order, first] of [["CR", "ascending", "Goblin"], ["XP", "ascending", "Zero XP"], ["XP", "descending", "Ogre"]]) {
        await table.locator(".table-header").filter({ hasText: column }).click();
        const active = table.locator("th:not([aria-sort=none])");
        assert.equal(await active.count(), 1);
        assert.equal(await active.getAttribute("aria-sort"), order);
        assert.equal(await active.locator(".table-header-content").innerText(), column);
        assert.equal(await active.locator(".has-icon").count(), 1);
        assert.match(await table.locator("tbody tr").first().innerText(), new RegExp(first));
    }
    check("real bestiary rows, sort arrow and aria-sort move between CR and XP in both directions");
    await page.evaluate(() => fixture.table.replaceCreatures(Array.from({ length: 52 }, (_, i) =>
        ({ name: "Guard " + i, hp: 9, ac: 11, xp: i, cr: "1" }))));
    await page.locator(".pagination .next button").click();
    assert.equal(await table.locator("tbody tr").count(), 2);
    await page.locator(".slicer select").selectOption("10");
    assert.equal(await table.locator("tbody tr").count(), 10);
    check("real pagination moves and resets to the first slice");
    await label(page, "Select a party").selectOption("Test party");
    const aria = page.locator(".named-player").filter({ hasText: "Aria" });
    const group = page.locator(".generic-player").first();
    for (const card of [aria, group]) {
        const box = card.getByRole("checkbox").first();
        const initial = await page.locator(".party-count").innerText();
        await box.uncheck();
        assert.ok(await card.evaluate(node => node.classList.contains("excluded")));
        assert.notEqual(await page.locator(".party-count").innerText(), initial);
        if (card === group) assert.equal(await page.getByRole("checkbox", { name: "Include in encounter difficulty" }).count(), 1);
        await box.check();
        assert.ok(!await card.evaluate(node => node.classList.contains("excluded")));
        assert.equal(await page.locator(".party-count").innerText(), initial);
        if (card === group) assert.equal(await page.getByRole("checkbox", { name: "Exclude from encounter difficulty" }).count(), 1);
    }
    check("named and planning party cards reflect inclusion, counts and group action labels");

    const settings = async title => {
        await button(page, "Bestiary settings").click();
        await page.evaluate(title => window.lastMenu.find(item => item.title === title).action(), title);
    };
    const dialog = page.getByRole("dialog").last();
    await settings("Edit Headers");
    assert.ok(await dialog.locator(".header").count() > 1);
    await button(dialog, "Cancel").click();
    await settings("Edit Filters");
    await button(dialog, "Edit Type").click();
    const editor = await dialog.elementHandle();
    const setting = name => dialog.getByText(name, { exact: true }).first().locator("..");
    const kind = setting("Filter Type").locator("select");
    await kind.selectOption({ label: "Search" });
    assert.equal(await dialog.getByText("Derive Options", { exact: true }).count(), 0);
    await kind.selectOption({ label: "Range" });
    await setting("Derive Options").getByRole("checkbox").uncheck();
    assert.equal(await dialog.getByRole("spinbutton").count(), 2);
    await kind.selectOption({ label: "Options" });
    const options = dialog.locator("span").filter({ hasText: /^Options$/ }).locator("..");
    await options.locator("input").fill("fiend");
    await options.locator("button").click();
    assert.equal(await dialog.getByText("fiend", { exact: true }).count(), 1);
    await setting("Derive Options").getByRole("checkbox").check();
    assert.ok(await dialog.getByText(/Limit choices/).isVisible());
    await setting("Display Text").locator("input").fill("Uncommitted");
    await setting("Reset").locator("button").click();
    assert.equal(await setting("Display Text").locator("input").inputValue(), "Type");
    await button(dialog, "Cancel").click();
    assert.equal(await editor.evaluate(node => node.lastElementChild.childElementCount), 0);
    await button(dialog, "Edit Type").click();
    await setting("Display Text").locator("input").fill("Species");
    await button(dialog, "Save filter").click();
    assert.equal(await button(dialog, "Edit Species").count(), 1);
    const row = dialog.locator("section.inline").last();
    const items = row.locator(".item");
    const names = () => row.locator(".name-container .text").allTextContents();
    const before = await names();
    assert.deepEqual(before, ["Size", "Species", "Alignment"]);
    await items.first().press("Space");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Space");
    assert.deepEqual(await names(), ["Species", "Size", "Alignment"]);
    await button(dialog, "Save filters").click();
    await settings("Edit Filters");
    assert.deepEqual(await names(), ["Species", "Size", "Alignment"]);
    await button(dialog, "Cancel").click();
    check("header and filter modals mount, edit, reset, discard, unmount and persist keyboard reordering");
}

async function controls(page, phone, url, check) {
    await page.goto(url + "?filter-control");
    await page.evaluate(() => fixture.refreshOptions([{ name: "A", cr: "5" }, { name: "B", cr: "30" }]));
    const low = page.getByRole("spinbutton").first();
    const high = page.getByRole("spinbutton").last();
    const bounds = () => page.getByRole("slider").evaluateAll(nodes => nodes.map(node => node.value));
    assert.deepEqual(await bounds(), ["5", "30"]);
    await low.fill("");
    assert.equal(await low.inputValue(), "");
    await low.press("1");
    assert.equal(await low.inputValue(), "1");
    assert.deepEqual(await bounds(), ["5", "30"]);
    await low.press("5");
    await low.press("Tab");
    assert.deepEqual(await bounds(), ["15", "30"]);
    await high.fill("10");
    await high.press("Enter");
    assert.deepEqual(await bounds(), ["15", "15"]);
    assert.equal(await high.inputValue(), "15");
    await low.fill("25");
    await low.press("Tab");
    assert.equal(await low.inputValue(), "15");
    check("range fields allow blank and partial input and clamp crossing endpoints on commit");
    const input = page.getByRole("combobox");
    await page.reload();
    await input.focus();
    await input.press("ArrowDown");
    await input.press("Enter");
    await input.press("Backspace");
    assert.equal(await page.locator("output").innerText(), "[]");
    assert.ok(await input.evaluate(node => document.activeElement === node));
    await phone.goto(url + "?filter-control");
    const touch = phone.getByRole("combobox");
    await touch.tap();
    await phone.getByRole("option", { name: "dragon" }).tap();
    await touch.press("Escape");
    await touch.evaluate(el => el.blur());
    await phone.evaluate(() => {
        window.focusCalls = 0;
        document.querySelector('[role=combobox]').addEventListener("focus", () => window.focusCalls++);
    });
    await button(phone, "Remove dragon").tap();
    assert.equal(await touch.getAttribute("aria-expanded"), "false");
    assert.equal(await phone.evaluate(() => window.focusCalls), 0);
    check("Backspace keeps keyboard focus and tapping a chip does not refocus or reopen search");
    await page.goto(url + "?notes");
    for (const view of [".note", ".note-table", ".note-line"]) {
        assert.match(await page.locator(view).innerText(), /Goblin/);
        assert.equal(await button(page.locator(view), "Add to Encounter").count(), 1);
    }
    await button(page.locator(".note"), "Start Encounter").click();
    assert.deepEqual(await page.evaluate(() => fixture.tracker.getOrderedCreatures().map(c => c.name)), ["Goblin", "Goblin"]);
    check("block, table and inline note components render and the note starts both copies");
    await page.evaluate(() => {
        const {plugin} = fixture;
        plugin.view = undefined;
        plugin.combatLeaf = {};
        plugin.classicOpens = 0;
        plugin.addTrackerView = () => plugin.classicOpens++;
    });
    for (const view of [".note", ".note-table", ".note-line"]) {
        await button(page.locator(view), "Add to Encounter").click();
    }
    assert.deepEqual(await page.evaluate(() => [fixture.plugin.classicOpens, fixture.tracker.getOrderedCreatures().length]), [0, 8]);
    await page.evaluate(() => fixture.plugin.combatLeaf = undefined);
    await button(page.locator(".note"), "Add to Encounter").click();
    assert.equal(await page.evaluate(() => fixture.plugin.classicOpens), 1);
    check("all three note Add controls reuse a GM destination and retain the classic fallback");
    const players = await page.evaluate(() => {
        const {plugin, tracker, Creature} = fixture;
        plugin.getPlayersForParty = () => [new Creature({name:"Default", player:true})];
        function run(ready, saved, explicit) {
            tracker.set([]);
            plugin.data.state = saved;
            plugin.trackerInitialised = ready;
            plugin.api.newEncounter({name:"API", state:false, round:1, logFile:null,
                creatures: explicit ? [{name:"Explicit", player:true}] : []});
            return tracker.getOrderedCreatures().map(row => row.name);
        }
        return [run(false, null), run(false, {creatures: [{name:"Saved",player:true,id:"pc",initiative:7,status:[]}]}),
            run(true, null), run(true, null, true)];
    });
    assert.deepEqual(players, [["Default"], ["Saved"], [], ["Explicit"]]);
    check("API distinguishes cold default and saved parties from an initialised empty GM roster");
}

async function pointerDrag(page, url, check) {
    await page.evaluate(() => localStorage.removeItem("beta-fixture"));
    await page.goto(url + "?builder&bestiary");
    await button(page, "Bestiary settings").click();
    await page.evaluate(() => window.lastMenu.find(item => item.title === "Edit Filters").action());
    const group = page.getByRole("dialog").locator("section.inline").last();
    const items = group.locator(".item");
    await group.scrollIntoViewIfNeeded();
    const [first, second] = await Promise.all([items.first().boundingBox(), items.nth(1).boundingBox()]);
    await page.mouse.move(first.x + 6, first.y + 8);
    await page.mouse.down();
    await page.mouse.move(second.x + second.width / 2, second.y + 8, { steps: 16 });
    await group.locator(".item:nth-child(2)[data-is-dnd-shadow-item-internal]").waitFor({ state: "attached" });
    await group.evaluate(el => el.addEventListener("finalize", () => el.dataset.dropped = "yes", { once: true }));
    await page.mouse.up();
    await page.locator("section[data-dropped=yes]").waitFor();
    await group.locator("[data-is-dnd-shadow-item-internal]").waitFor({ state: "detached" });
    assert.deepEqual(await group.locator(".name-container .text").allTextContents(), ["Type", "Size", "Alignment"]);
    await button(page.getByRole("dialog"), "Cancel").click();
    check("pointer drag previews the filter placeholder, completes the reorder and permits cancellation");
}

async function reorderTracker(page, url, check) {
    await page.goto(url + "?tracker-drawer");
    const rows = page.locator(".initiative-tracker-creature");
    const order = () => rows.locator(".name").allTextContents();
    assert.deepEqual(await order(), ["Goblin 1", "Goblin 2"]);
    await button(page, "Unlock creature order").click();
    await rows.first().press("Space");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Space");
    await button(page, "Lock creature order").click();
    assert.deepEqual(await order(), ["Goblin 2", "Goblin 1"]);
    assert.deepEqual(await page.evaluate(() => fixture.tracker.getOrderedCreatures().map(c => c.initiative)), [10, 10]);
    check("tracker unlock, keyboard reorder and relock preserve the established neighbour initiative rule");
}

async function touchHeal(phone, url, check) {
    await phone.goto(url + "?tracker-drawer");
    await phone.evaluate(() => {
        const { first, tracker } = fixture;
        tracker.updateCreatures({ creature: first, change: { hp: -12 } });
        tracker.openEffect(first);
    });
    const panel = phone.getByRole("dialog", { name: "Apply effect", exact: true });
    await button(panel, "Heal").tap();
    await label(panel, "Set individual healing amounts").check();
    const amount = button(panel, "Healing for Goblin 1");
    await amount.tap();
    await button(phone.locator(".keypad"), "6").tap();
    await button(phone, "Set").tap();
    assert.equal(await amount.innerText(), "6");
    await button(panel, "Apply").tap();
    assert.equal(await phone.evaluate(() => fixture.first.hp), 24);
    check("touch healing override displays and applies the selected amount exactly once");
}

export async function runMigrationChecks(page, browser, url, check) {
    await page.evaluate(() => localStorage.removeItem("beta-fixture"));
    const phone = await browser.newPage({ hasTouch: true, viewport: { width: 390, height: 740 } });
    const errors = [];
    phone.on("pageerror", error => errors.push(error.message));
    phone.setDefaultTimeout(4000);
    try {
        await liveDisplay(page, url, check);
        await effects(page, url, check);
        await combatant(page, phone, url, check);
        await bestiary(page, url, check);
        await controls(page, phone, url, check);
        await pointerDrag(page, url, check);
        await touchHeal(phone, url, check);
        await reorderTracker(page, url, check);
        assert.deepEqual(errors, []);
    } finally {
        await phone.close();
    }
}
