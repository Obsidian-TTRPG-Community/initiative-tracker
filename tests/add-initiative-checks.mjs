import assert from "node:assert/strict";

export async function runAddInitiativeChecks(page, url, check) {
    await page.goto(url);
    await page.evaluate(() => {
        fixture.tracker.set([]);
        delete fixture.plugin.data.addInitiativeMode; // Existing vault
        window.addRolls = 0;
        fixture.plugin.getInitiativeValue = () => { window.addRolls++; return 17; };
    });
    const form = page.locator(".coz-add-combatant");
    const role = form.getByLabel("Combatant type");
    const method = form.getByLabel("Initiative method");
    const total = form.getByLabel("Initiative", { exact: true });
    async function open(expected) {
        await page.getByRole("button", { name: "Add", exact: true }).click();
        assert.equal(await method.inputValue(), expected);
    }
    async function submit(name) {
        await form.getByLabel("Name", { exact: true }).fill(name);
        await form.getByRole("button", { name: "Add to encounter" }).click();
        await form.waitFor({ state: "detached" });
    }
    await open("roll");
    await method.selectOption("manual");
    await total.fill("0");
    await role.selectOption("ally");
    assert.equal(await total.inputValue(), "0");
    await submit("Zero ally");
    await open("roll");
    await role.selectOption("player");
    assert.equal(await method.inputValue(), "manual");
    assert.equal(await total.inputValue(), "");
    await method.selectOption("roll");
    await submit("Rolling player");
    assert.equal(await page.evaluate(() => fixture.plugin.data.addInitiativeMode), undefined);

    await page.evaluate(() => { fixture.plugin.data.addInitiativeMode = "manual"; });
    await open("manual");
    await method.selectOption("roll");
    await role.selectOption("ally");
    assert.equal(await method.inputValue(), "roll");
    await role.selectOption("player");
    assert.equal(await method.inputValue(), "manual");
    await method.selectOption("roll");
    await role.selectOption("enemy");
    assert.equal(await method.inputValue(), "manual");
    await method.selectOption("roll");
    await form.locator("summary").click();
    await form.getByLabel("Keep initiative fixed when rerolling").check();
    await submit("Fixed enemy");
    await open("manual");
    await total.fill("0");
    await submit("Zero enemy");
    assert.deepEqual(await page.evaluate(() => ({
        preference: fixture.plugin.data.addInitiativeMode, rolls: window.addRolls,
        rows: Object.fromEntries(fixture.get(fixture.tracker).map(c => [c.name, [c.initiative, c.static]]))
    })), {
        preference: "manual", rolls: 2,
        rows: { "Zero ally": [0, false], "Rolling player": [17, false],
            "Fixed enemy": [17, true], "Zero enemy": [0, false] }
    });
    check("Add honours role defaults, one-off choices, explicit zero and independent reroll locks");
}
