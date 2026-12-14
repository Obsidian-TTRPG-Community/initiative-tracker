# Initiative Tracker guide

[Install or update](README.md#install-or-update) · [First encounter](#write-an-encounter) · [Fixed initiative](#fixed-initiative) · [Players](#players-and-parties) · [Creature reference](#creature-reference) · [Tables and inline encounters](#encounter-tables) · [Builder](#build-a-fight) · [Combat](#run-combat) · [Player View](#player-view) · [Save and restore](#resume-a-game) · [Help](#troubleshoot)

This guide covers **13.2**. The manual ZIP includes a copy. For an earlier release, choose the matching [GitHub tag](https://github.com/Obsidian-TTRPG-Community/initiative-tracker/tags). You can try the first two encounters with just Initiative Tracker.

## Write an encounter

Paste the whole block into a note, including the backticks. Switch to **Reading view** and choose **Start Encounter** (crossed swords). You should see two guards with 11 HP, AC 14 and a +1 initiative modifier each.

````markdown
```encounter
name: At the gate
creatures:
  - 2: "Gate guard, 11, 14, 1"
```
````

- **Start Encounter** prepares a new roster. **Start combat** begins turn tracking and starts a log if logging is enabled.
- **Add to Encounter** (+) brings in reinforcements during a fight. A full encounter card also includes its selected players. Table and inline + buttons add just the creatures.
- If you're already playing, [save the current fight](#resume-a-game) before starting a different one. To play without writing a note, run **Open tracker** or **Open Encounter Builder** from the command palette.

## Fixed initiative

A **modifier** is the bonus to a roll. An **initiative** is the total that puts a combatant in the order. For a guard with a +2 bonus, choose the rule that fits your table.

| I want… | Use | Guard's total |
| --- | --- | --- |
| An ordinary roll | Default formula `1d20 + %mod%` | 3 to 22 |
| A predictable group in one encounter | `static: true` alongside `creatures:` | 12 |
| An exact turn for one entry | `initiative: 15` inside that entry | 15 |
| The bonus itself for every formula roll | `%mod%` alone in **Initiative Formula** | 2 |
| A result I rolled at the table | **Add → Enter manually** and keep the result fixed | The number you enter |

### Put an event at the end of the round

The guards use 10 plus their bonus. The lookout has two modifier parts, +3 and −1. The bell is a reminder for the GM to sound the alarm on initiative zero.

````markdown
```encounter
name: The midnight bell
players: false
static: true
creatures:
  - 2: "Gate guard, 11, 14, 2"
  - 1: {creature: Lookout, hp: 8, ac: 12, mod: [3, -1]}
  - 1: {creature: Bell, initiative: 0}
```
````

1. Start the encounter. The two guards and the lookout all have **12**. The bell has **0**. Zero is a valid total. With descending order, negative totals would act after it.
2. Open **More tracker actions → Re-roll Initiatives**. All four totals stay put. Fixed totals still allow ties.
3. Delete the `static: true` line in the note and **start the edited encounter again**. The guards and lookout now roll. The bell stays at zero even when you reroll.

An explicit `initiative` wins over `static`. The count before the braces matters. Use `1:` for one combatant, or `2:` to give two copies the same total. Use separate entries for different totals. The same rules work in each [encounter table](#encounter-tables) row. `static` applies to the listed creatures only. Players use their own rolling settings.

### Enter results at the table

- **One combatant** — Choose **Add**, set **Initiative method** to **Enter manually**, type the total in **Initiative**, then tick **More options → Keep initiative fixed when rerolling**. You can also tick this with **Roll initiative** to roll once and keep that result. To correct an existing total, select the number in the tracker, type the new value and press **Enter**. On a touch keypad, tap **Set**.
- **Several players** — Choose **Set player initiative**, enter each result in the list and choose **Apply initiative**. The rows stay still while you type. To keep the party's existing totals when you reroll enemies, choose **More tracker actions → Party Rolling Behavior → Never Roll**. **Always Roll** uses the formula. **Set to Zero** clears eligible player totals to zero on the next roll.
- **Equal totals** — In **Settings → Initiative Tracker → Battle → Resolve Initiative Ties**, choose **Player first**, **NPC first** or **Random**. To move a specific combatant, unlock the order, drag the row, then lock it again.

**Roll Equivalent Creatures Together** gives matching non-player creatures a shared roll while keeping their HP and conditions separate. Different modifiers, allies versus enemies and fixed entries stay separate. Mini colours don't affect the roll. You can switch between shared and individual rolls under **More tracker actions**. The change applies to future rolls.

### Change the formula for the whole vault

Go to **Settings → Initiative Tracker → Plugin Integrations → Initiative Formula**. **Leaving the field after a change rerolls eligible combatants in the current tracker.** Save your fight first. For a one-off encounter, use the note options above.

| Formula | Example with `mod: [3, -1]` | Needs Dice Roller |
| --- | --- | --- |
| `1d20 + %mod%` (default) | Roll a d20 and add 2 | No |
| `%mod%` | Always 2. A single −2 or 0 also stays exactly −2 or 0. | No |
| `%mod1%d6 + %mod2%` | Roll 3d6 and subtract 1 | Yes |

`%mod%` adds all the parts. Numbered placeholders start at 1. Use a matching list of modifiers for each creature when a formula expects multiple parts. Without Dice Roller, expressions other than `%mod%` fall back to a d20 plus the bonus. Restore `1d20 + %mod%` to go back to normal rolls. Formula results are calculated again on a reroll. Fixed entries are skipped.

## Players and parties

In **Settings → Initiative Tracker → Players**, choose **Add New Player**. Enter the character directly or use **Link to Note** to read properties from a character sheet. For example, put this at the very top of Mara's note.

```yaml
---
name: Mara
level: 4
hp: 28
ac: 15
modifier: 2
---
```

Check the imported fields and save. Without a `name` property the tracker uses the file name. Use `modifier` here and `mod` in a counted encounter entry. A numeric level lets the difficulty calculator count that player. A registered player with no usable level can still fight.

**Editing a linked player can update the note.** Saving an edit from the tracker writes AC, maximum HP, level and modifier back to the linked properties. For damage during play, use the HP control. Fantasy Statblocks entries flagged as players are also available through the player list.

Under **Parties**, choose **Add New Party**, add the registered players and choose **Save**. A player can belong to several parties. Select a **Default Party** if you usually play with the same group. To change the current group use **More tracker actions → Switch Party**.

| Who should start the encounter? | Add this at the same indentation as `creatures:` |
| --- | --- |
| The Thursday group | `party: "Thursday group"` |
| Just Mara and Finn | `players: ["Mara", "Finn"]` |
| All registered players | `players: true` |
| No players | `players: false` |

Use **party** and **players** together to include guests alongside a saved group. `players: false` (also `players: none`) clears the selection. Omit both fields to use the default party, or all registered players when there are no parties. Starting without a specified roster can carry current players forward. For a repeatable lineup, name the party or list the players explicitly. Keep those characters out of `creatures` to avoid extra NPC copies.

## Creature reference

Write one entry under `creatures:` for each group. The number before the colon is the quantity. For a single creature, a simple line like `- Scout, 8, 12, 2` also works. The compact order is **name, HP, AC, initiative modifier, XP**. XP is per creature. Use the long form when you want to skip a field.

| Example line | What it does |
| --- | --- |
| `- 2: "Guard, 11, 14, 1, 50"` | Two guards with 50 XP each |
| `- 1: Goblin` | Look up Goblin by its indexed name with Fantasy Statblocks |
| `- 1d4: Goblin` | Roll the quantity with Dice Roller and use the indexed Goblin |
| `- [Scout, 8, 12, 2, 25, ally]` | An ally who participates without adding enemy difficulty |
| `- [["Wolf, Grey", Ash], 12, 13, [2, -1], 50]` | Look up a name containing a comma, display Ash and use two modifier parts |

Here the real creature name, displayed nickname and miniature colour are independent. Copy the layout under `1:` for other named entries.

````markdown
```encounter
name: The ambush
players: false
creatures:
  - 1:
      creature: "Wolf, Grey"
      name: Ash
      hp: 12
      ac: 13
      mod: [2, -1]
      xp: 50
      ally: true
      baseColor: "#82C2E3"
  - 1: {creature: Scout, hp: 8, ac: 12, mod: 2, hidden: true}
```
````

- **Identity** — `creature` is the lookup name. `name` is the optional display name. Keep the count even for a single named entry. Quote a colour's six-digit hex code because YAML treats an unquoted `#` as a comment. Use `baseColor: null` to clear the marker.
- **Side and visibility** — `ally: true` or `friend: true` sets the creature's side. Compact entries also accept `friendly`. `hidden: true` hides a combatant from Player View. In a compact entry append `hidden`. To shorten the rendered encounter card, use `hide: [players, creatures]` alongside `creatures:` or hide just one list. Anyone with the source note can still read it.
- **HP** — An explicit `hp`, including zero, overrides the bestiary and prevents an HP roll. With Dice Roller and a creature's `hit_dice`, **Battle → Roll HP for Creatures** sets the default. Use `rollHP: true` or `rollHP: false` alongside `creatures:` for one encounter. When adding an enemy or ally with Dice Roller, **Add → More options → Roll HP from available hit dice** overrides the default for that addition. Typing HP turns the roll off. Rolling HP, quantity and initiative are separate choices.

## Encounter tables

Use `encounter-table` to put several fights in a compact list. Separate rows with `---` on its own line. Each row has its own players and options. In this example, the first group uses fixed initiative and the second rolls normally.

````markdown
```encounter-table
name: Doorway
players: false
static: true
creatures:
  - 2: "Guard, 11, 14, 1"
---
name: Courtyard
players: false
creatures:
  - 1: "Lookout, 8, 12, 2"
```
````

Choose the swords on a row to start it or **+** to add its creatures to the current battle. To show separate full cards instead, change the opening word from `encounter-table` to `encounter` and leave the separator in place.

### Inline encounters

For a quick reinforcement in a sentence, paste this line including the single backticks around the encounter. Check it in Reading view.

```markdown
If the alarm sounds, add `encounter: 2: [Scout, 8, 12, 2]` from the courtyard.
```

Use the inline **+** to bring in the scouts. For a bestiary shortcut, use `` `encounter: 2: Goblin` `` with the matching indexed entry.

## Build a fight

1. Run **Open Encounter Builder** from the command palette. Select a party and tick the characters attending. Use a planning group to estimate difficulty for unnamed players.
2. Search the bestiary, filter the results and select creatures to add. Click a column header to sort. Check the XP per creature and the totals for the group.
3. Expand a group and set a **Mini Colour Indicator** for each copy to match the physical figures. Choose **No colour** to clear a marker. Hiding the column with **Display Mini Colour Indicators** keeps saved colours.
4. Check the difficulty for the attending players. Add numeric player levels and the creature data your system needs. Only hostile creatures count towards enemy difficulty. Allies still join the fight.
5. Choose **Save** to keep a named encounter or **Start encounter** to send it to the tracker.

In **Settings → Initiative Tracker → Encounters**, you can enable **Add Sidebar Shortcut**, inspect **Saved Encounters** and choose the **Encounter difficulty system**. D&D 5e and D&D 5.5e (2024) use different budgets. Lazy GM, CR2.0 Simple, Flee, Mortals! and Pathfinder 2e are also available. The Flee, Mortals! Extreme budget is an estimate. For mixed-level PF2e groups the tracker rounds the average player level and supports creatures within four levels of it. Use **Display Encounter Difficulty** to control the readout.

### Customise the bestiary

- **Connect a bestiary.** Enable [Fantasy Statblocks](https://github.com/Obsidian-TTRPG-Community/fantasy-statblocks), then turn on **Plugin Integrations → Sync Monsters from Fantasy Statblocks**. Save or index the creatures there. The open Builder and the count in settings should refresh. Turning sync off stops automatic lookups. Handwritten encounters still work.
- **Change the columns.** In the bestiary menu choose **Edit Headers** to link a column to a creature property, set its label and sorting, then **Save headers**.
- **Create a filter.** Under **Edit Filters**, choose the properties to search. Put preferred fields first when several can supply the value. For example, make an options filter on `type` and enable **Derive Options** to use the creature types in this bestiary. You can also enter choices manually. Choose **Save filter** for the individual filter, then **Save filters** for the layout.
- **Reuse a layout.** Use **Export** to keep a copy of your Builder configuration before using **Import**. For Pathfinder 2e, select the system first and choose **Add PF2e columns and filters** from the bestiary menu. Adding those fields is optional. A layout export covers configuration. Use a named save for a fight.

## Run combat

In **Settings → Initiative Tracker → Battle → Initiative when adding enemies and allies**, choose how **Add** starts. Enemies and allies default to **Roll initiative**. Players always start with **Enter manually**. Changing the method in the form applies only to that Add. A manual total of zero is valid. **Keep initiative fixed when rerolling** controls later rerolls independently.

For an impromptu fight, use **Open tracker → Add**. Choose a combatant type, fill in the stats and select **Enter manually** or **Roll initiative**. Choose **Add to encounter**. New arrivals can roll without rerolling the existing roster. Adding a player here is just for this fight. Use [Players](#players-and-parties) to keep them for future games.

Use **Set player initiative** for results called out at the table, then **Apply initiative** and **Start combat**. Use **Next turn** to advance or **Previous turn** to step back. From the command palette, **Toggle Encounter**, **Next Combatant** and **Previous Combatant** control the fight. You can assign hotkeys to these commands in Obsidian. **More tracker actions** lets you change the sort direction, copy the initiative order or start a **New Encounter** with the current players. Turn on **Display Beginner Tips** in the plugin settings for reminders.

Select a name to open its statblock. **Ctrl-click** (Mac **Cmd-click**) opens it in another pane. To open actions, right-click the name, focus it and press **Shift+F10**, or tap the dots beside it. **Hide** keeps a creature in the turn order while concealing it from players. **Disable** skips its turns until you enable it again. **Remove** takes it out of the fight.

| Task | Action |
| --- | --- |
| Deal damage or heal | Select HP, enter the amount and choose damage or healing. |
| Affect several targets | Select HP → **Apply effect… → Add targets**. Check each name, save and resistance before applying. |
| Heal different amounts | Choose **Heal** and tick **Set individual healing amounts**. |
| Check a saving throw | Open **Statblocks** in Apply effect and return with **Back to effect**. |
| Adjust armour class | Select AC to change it. Use **Reset AC** in that creature's actions to undo the adjustment. |
| Add a condition | Choose **Add condition…**, search or select from the list, then apply. Use the controls on the tag to adjust an amount or remove it. |

### Health and conditions

In **Settings → Initiative Tracker → Battle**, **Clamp Minimum HP** stops damage at zero. **Overflow Healing** can ignore excess healing, add it to temporary HP or add it to current HP. **Additive Temporary HP** lets temporary HP accumulate. **Automatic Unconscious Status Application** and **Remove automatic Unconscious on healing** are separate choices. The latter applies to the automatically added condition.

Under **Statuses**, choose the **Unconscious Status** your game uses. To create a condition choose **Add New Status**, give it a name and description, then **Save**. Use **Cancel** to discard edits to parties or statuses. Closing those editors can save the changes.

- Turn on **Has Amount** and set **Starting Amount** for a counter. Adjust it with + and − on the tag. Reducing it to zero removes the condition.
- **Remove Each Round** clears the condition at a round change. For a condition that lasts until a particular character acts, leave that off and remove the tag yourself.

**Reset HP / Status affects the entire encounter.** It restores base maximum HP and AC, clears conditions and AC reveals, and re-enables combatants. Temporary HP remains. Use **Heal** to restore only the selected targets.

### Player View

On desktop, choose **Open player view** in the tracker and share that window. Check the view before revealing it to the table. Hidden and disabled creatures stay out of the player list. The GM's tracker, notes and combat log can contain spoilers.

- **Display Player HP in Player View** controls when the party sees exact numbers. Choose always, never, outside combat, at full HP, or either of those last two. At other times players see a health description.
- **Reveal enemy AC in Player View** defaults to off. You can reveal AC when a visible enemy loses HP, either for that enemy or for visible enemies of the same name. With either option enabled, use **Reveal AC** or **Hide AC** in a visible enemy's actions for manual control.
- **Player view Mini Colour Indicators** controls whether the markers appear in the shared window.

### Keep a combat log

Turn on **Settings → Initiative Tracker → Battle → Log Battles** and choose a folder. **Start combat** creates the log. Choose **Open log file** in the tracker to inspect it.

Enable **Include round summaries** for initiative, current and maximum HP, temporary HP and conditions at the start of a round, after expiring conditions clear. The log also records reinforcements' initiative and when a combatant drops from positive HP to zero or below. **Hidden creatures are included.** Keep this note on the GM's side. Check **Copy initiative order** before sharing too, as it copies the GM's list. To resume play, use a save.

## Resume a game

| What happened? | What to do |
| --- | --- |
| You closed Obsidian mid-fight | Reopen the tracker. It remembers the active round, turn, order and HP. Let vault sync finish before changing devices. |
| You want a reusable snapshot | Choose **Save** and give it a name. Use **Load** or find **Start** followed by that name in the command palette. The snapshot stays unchanged until you overwrite it. |
| You started another encounter by mistake | In the tracker, choose **Load**, clear the search box and look for **Previous Battle**. Check the displayed name and round before loading. |

**Previous Battle** is a single recovery slot for the running battle you leave when switching encounters. Switching away from another running battle can replace it, including when you restore the earlier fight. A stopped or unstarted roster does not create a fresh recovery copy. Make a named save for anything you need to keep.

To keep the sidebar clear, turn off **Open tracker on startup** and close the tracker tab. Obsidian restores tabs left open. **Open tracker** or the swords on a note will bring it back.

## Older guides and integrations

[Javalent's original documentation](https://github.com/javalent/Javalents-Plugins/tree/main/Initiative%20Tracker) describes earlier releases. A few details matter when bringing older campaigns forward.

- **Creature View** — For a linked note or heading, check the `statblock-link` property and enable **Embed statblock-link content in the Creature View**. Open the same section in Reading view first. Formatting that needs another plugin, such as an Admonition block, needs that renderer enabled. When you rename a linked player, check the active party and tracker. Existing named saves keep their original snapshots.
- **Inline encounters** — In Live Preview, move the cursor outside the inline code to see the controls. Inline encounters can also appear in rendered Dataview output. Test the same line in a plain note first.
- **Custom columns** — From 13.1, old sort scripts are preserved as text. Sorting uses the linked property. Choose text or numeric sorting in **Edit Headers**. Older examples of Builder filter objects describe an internal format. Use the Builder's own layout editor and export for this version.
- **Battle map** — The old Leaflet battle-map controls are absent in 13.2. Keep a map note open beside the tracker if you use one.

### For plugin authors

When Initiative Tracker is loaded, `window.InitiativeTracker` exposes `addCreatures(creatures, rollHP)` for reinforcements and `newEncounter(state)` to replace the roster. Check the API exists first. A call such as `window.InitiativeTracker.addCreatures([{ name: "Scout", hp: 8, ac: 12, modifier: 2 }], false)` adds a scout with the supplied HP. The second argument controls HP rolling. These are JavaScript calls for integrations. Use the [note syntax](#write-an-encounter) in session notes.

Save the active battle before using `newEncounter`. This direct API bypasses the normal Previous Battle recovery step.

## Troubleshoot

| Symptom | First check |
| --- | --- |
| The block looks like code | Use Reading view. Check the opening line has three backticks immediately followed by `encounter` or `encounter-table` and the closing line has three backticks. Indent creature lines with spaces. |
| Initiative changes unexpectedly | Check [which rule sets the total](#fixed-initiative). Keep `static` at the encounter level and `initiative` inside a counted entry. Check the installed version and the party rolling setting. |
| A dice expression gives an ordinary roll | Enable [Dice Roller](https://github.com/Obsidian-TTRPG-Community/dice-roller) and check the modifier parts. Without it, use numeric quantities. A count such as `1d4` falls back to one creature. |
| A creature is missing | Verify the name in Fantasy Statblocks, check sync, let indexing finish and clear active Builder filters. |
| A player appears twice | Check whether the same character is in the party and listed as a creature. |
| The budget looks wrong | Verify the difficulty system, attending players' numeric levels and enemy data. Allies are excluded. |
| No log appears | Check the folder and start combat. The log does not capture every roll from other plugins. |
| Switching from Community Edition | Follow the [backup and migration instructions](README.md#switching-from-community-edition) before copying data. |

If the issue persists, [report it](https://github.com/Obsidian-TTRPG-Community/initiative-tracker/issues) with your tracker version, Obsidian version, device and a small example. Remove private campaign details first.
