import assert from "node:assert/strict";
import path from "node:path";

export async function runCombatChecks(page, base, check, out) {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto(base + "/?combat");
    const btn = name => page.getByRole("button", { name, exact: true });
    const draft = page.getByLabel("Damage per target");
    const reader = page.locator(".it-reader");
    const active = page.locator(".it-row.is-turn");
    const scroll = () => reader.evaluate(node => node.scrollTop);
    const snap = label => page.screenshot({ path: path.join(out, "combat-" + label + ".png") });
    const checkLayout = async () => {
        const box = await btn("Next turn").boundingBox();
        assert.ok(box && box.y >= 0 && box.y + box.height <= page.viewportSize().height);
        assert.ok(await page.locator(".it-roster").evaluate(el => el.clientHeight > 75 && el.scrollWidth <= el.clientWidth + 1));
        assert.ok(await page.locator(".it-combat").evaluate(el => el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1));
    };
    await btn("Pin").waitFor();
    await checkLayout();
    await reader.evaluate(node => { node.scrollTop = node.querySelectorAll("h3")[2].getBoundingClientRect().top - node.getBoundingClientRect().top; });
    const top = await scroll();
    assert.ok(top > 50);
    await btn("Pin").click();
    await btn("Target Guard Red").click();
    await btn("Target Guard Blue").click();
    await btn("Next turn").click();
    await page.keyboard.press("n");
    assert.match(await active.innerText(), /Mira/);
    assert.equal(await active.locator(".it-ac").innerText(), "0");
    await page.keyboard.press("d");
    await page.keyboard.type("6");
    assert.equal(await draft.inputValue(), "6");
    await page.keyboard.press("n");
    assert.match(await active.innerText(), /Mira/);
    await draft.fill("6");
    assert.equal(await scroll(), top);
    await snap("laptop");
    check("GM pin and reading position survive two turns, with shortcuts isolated from typing");
    await btn("Dock").click();
    await btn("Stats").click();
    await page.waitForFunction(() => {
        const reader = document.querySelector(".it-reader");
        return Math.abs(reader.querySelectorAll("h3")[2].getBoundingClientRect().top - reader.getBoundingClientRect().top) < 2;
    });
    await btn("Order").click();
    assert.equal(await draft.inputValue(), "6");
    await snap("dock");
    await btn("Full tab").click();
    await page.waitForFunction(() => {
        const reader = document.querySelector(".it-reader");
        return Math.abs(reader.querySelectorAll("h3")[2].getBoundingClientRect().top - reader.getBoundingClientRect().top) < 2;
    });
    assert.equal(await page.locator(".it-target[aria-pressed=true]").count(), 2);
    assert.equal(await page.evaluate(() => fixture.plugin.writes), 2);
    check("dock and tab remount keep targets, draft and reading position without saving");
    await btn("Follow turn").click();
    assert.match(await reader.innerText(), /Mira/);
    assert.equal(await btn("Open creature note").count(), 0);
    await draft.fill("-6");
    assert.ok(await btn("Apply (2)").isDisabled());
    await draft.fill("6");
    await btn("Apply (2)").click();
    const result = await page.evaluate(() => ({
        writes: fixture.plugin.writes, log: fixture.log,
        roster: fixture.tracker.getOrderedCreatures().slice(0,4).map(row => [row.hp, row.temp || 0])
    }));
    assert.deepEqual(result.roster, [[28,0],[22,0],[28,0],[24,0]]);
    assert.equal(result.writes, 3);
    assert.equal(result.log.length, 3);
    assert.equal(result.log[2].length, 2);
    assert.equal(await draft.count(), 0);
    check("one explicit damage action writes and logs once, honours temporary HP and clears targets");
    await btn("Combat options").click();
    await page.getByLabel("Portraits").uncheck();
    await page.getByLabel("Difficulty", {exact:true}).uncheck();
    await btn("Done").click();
    assert.equal(await page.locator(".it-budget,.it-face").count(), 0);
    await btn("Target Guard Red").click();
    await draft.fill("4");
    for (const width of [390,320]) {
        await page.setViewportSize({ width, height: 560 });
        await btn("Stats").waitFor();
        await checkLayout();
        await snap("narrow-" + width);
    }
    await btn("Inspect Guard Red").click();
    await btn("Pinned").waitFor();
    await page.evaluate(() => {
        const {tracker} = fixture;
        tracker.new(fixture.plugin, tracker.getEncounterState(), { useSavedRoster: true });
    });
    await btn("Order").click();
    assert.equal(await draft.count(), 0);
    assert.equal(await page.evaluate(() => fixture.get(fixture.plugin.combat.pinned)), null);
    assert.match(await active.innerText(), /Mira/);
    check("narrow order, display choices and safe discard on restoring a different roster with reused IDs");
    await btn("Target Mira").click();
    await draft.fill("8");
    const retained = await page.evaluate(() => {
        const {tracker, plugin} = fixture;
        const player = tracker.getOrderedCreatures().find(row => row.player);
        tracker.new(plugin, tracker.getEncounterState());
        return tracker.getOrderedCreatures().includes(player);
    });
    assert.ok(retained);
    assert.equal(await draft.count(), 0);
    check("a deliberate encounter switch clears the draft even when it reuses a player object");

    await page.setViewportSize({ width: 1280, height: 720 });
    for (const action of ["Enter", "Apply (1)", "Clear targets", "Follow turn", "Done", "Escape"]) {
        await page.goto(base + "/?combat");
        if (action === "Done" || action === "Escape") {
            await btn("Combat options").click();
            if (action === "Done") await btn("Done").click();
            else await btn("Done").press("Escape");
            assert.equal(await btn("Done").count(), 0);
        } else if (action === "Follow turn") {
            await btn("Pin").click();
            await btn(action).click();
        } else {
            await btn("Target Guard Red").click();
            await draft.fill("4");
            if (action === "Enter") await draft.press("Enter");
            else await btn(action).click();
            assert.equal(await draft.count(), 0);
        }
        assert.ok(await page.evaluate(() => !!document.activeElement.closest(".it-combat")), action);
        const writes = await page.evaluate(() => fixture.plugin.writes);
        await page.keyboard.press("n");
        assert.match(await active.innerText(), /Guard Red/, action);
        assert.equal(await page.evaluate(() => fixture.plugin.writes), writes + 1, action);
    }
    check("Enter, Apply, Clear, Follow, Done and Escape keep N local for one turn and one write");
    assert.ok(await btn("Next turn").evaluate(el => el.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })
    )));
    await reader.focus();
    await page.keyboard.press("n");
    await btn("Combat options").click();
    await page.evaluate(() => {
        const outside = document.body.appendChild(document.createElement("input"));
        outside.id = "outside";
        outside.focus();
        document.querySelector(".it-options button:last-child").click();
    });
    await page.keyboard.press("n");
    assert.equal(await page.locator("#outside").inputValue(), "n");
    assert.match(await active.innerText(), /Guard Red/);
    check("idle Escape passes through and the reader and unrelated inputs retain their keys");
}
