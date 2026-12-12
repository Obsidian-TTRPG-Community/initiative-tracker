# Initiative Tracker guide

[Install or update](README.md#install-or-update) · [Write an encounter](#write-an-encounter) · [Build a fight](#build-a-fight) · [Run combat](#run-combat) · [Resume a game](#resume-a-game) · [Troubleshoot](#troubleshoot)

This guide travels with the plugin source and manual installer. For an older version, choose the matching GitHub tag. The examples work without a bestiary or dice plugin unless indicated.

## Write an encounter

Paste this block into a session note. Switch to Reading view and click the crossed swords. You should see two guards, each with 11 HP, AC 14 and a +1 initiative modifier.

````markdown
```encounter
name: At the gate
creatures:
  - 2: "Gate guard, 11, 14, 1"
```
````

The number before the quoted text is the quantity. Inside the quotes, the fields are **name, HP, AC, initiative modifier**. A modifier changes the roll. To enter a result you have already rolled, use the initiative field in the tracker.

| What you want | What to put below the encounter name |
| --- | --- |
| Your default party | Omit the players and party fields |
| A saved party | `party: "Thursday group"` |
| Two registered players | `players: ["Mara", "Finn"]` |
| All registered players | `players: true` |
| Creatures only | `players: false` |

Choose one of these options. With Fantasy Statblocks installed and synced, you can replace the creature line with `  - 2: Goblin` to use the indexed entry. An explicit HP value overrides the bestiary value for that encounter.

For a short encounter in a sentence, use inline code such as `` `encounter: 2: Goblin` `` with a matching bestiary entry. **Start Encounter** opens a new fight. **Add** brings the creatures into the current one. Save your current fight before starting another.

## Build a fight

1. Run **Open Encounter Builder** from Obsidian’s command palette.
2. Select a saved party. Tick the characters attending this session. Planning groups let you budget for unnamed players.
3. Search the bestiary and add creatures. Expand a group to set a different Mini Colour Indicator for each copy.
4. Check difficulty against the participating players. Enter numeric levels if the tracker cannot calculate a budget. Friendly creatures stay in the encounter and are excluded from enemy difficulty.
5. Choose **Save** to keep the prepared encounter, or **Start encounter** to send it to the tracker.

## Run combat

**Before the first turn**, use **Set player initiative** for rolls called out at the table. The list stays still while you type. Choose **Apply initiative**, then **Start combat**. Use **Next turn** to advance.

| Task | Action |
| --- | --- |
| Change one creature’s HP | Select its HP, enter an amount and choose damage or healing. |
| Affect several creatures | Select HP → **Apply effect…** → **Add targets**. Check the target names and choose the effect before applying. |
| Heal different amounts | Choose **Heal** and tick **Set individual healing amounts**. |
| Check a saving throw | Open **Statblocks** in Apply effect and return with **Back to effect**. |
| Change turn order | Unlock the order, drag a name, then lock it again. Check the moved creature’s initiative. |

**Reset HP / Status affects the entire encounter.** It restores base maximum HP and AC, clears conditions and re-enables combatants. Temporary HP remains. Use Heal for selected targets instead. Ordinary healing may remove an automatically applied Unconscious condition if you enabled that option.

### Keep a combat log

In **Settings → Initiative Tracker → Battle**, turn on **Log Battles** and choose a log folder. Start combat to create the log. Starting an encounter alone prepares the roster.

For a fuller record, enable **Include round summaries**. Each new round lists initiative, current and maximum HP, temporary HP and conditions after round-based expiry. Reinforcements include their initiative. **Hidden creatures are included**, so keep this note away from player-facing displays. The log is a record for the GM. Use a saved encounter to resume play.

## Resume a game

Save a named encounter before you need to switch fights. Use **Load** to return to that snapshot. The tracker also remembers the battle in progress. Changing HP during play leaves a named save alone until you explicitly overwrite it. Let vault sync complete before switching devices.

To keep the sidebar clear, turn off **Open tracker on startup** and close its tab. Obsidian restores tabs left open. Use **Open tracker** from the command palette or start an encounter from a note to bring it back.

## Troubleshoot

| Symptom | First check |
| --- | --- |
| The block looks like code | Use Reading view. Check the opening line says `encounter` immediately after three backticks and the closing line has three backticks. |
| A bestiary creature is missing | Check Fantasy Statblocks is enabled, the creature is in its bestiary and syncing is enabled in Initiative Tracker. Let indexing finish and clear active Builder filters. |
| A combatant appears twice | Check whether the same character is both in the selected party and listed under creatures. |
| No log appears | Check the log folder and start combat. A log does not include a transcript of every roll from other plugins. |
| Switching from Community Edition | Follow the [backup and migration instructions](README.md#switching-from-community-edition) before copying data. |

If the issue persists, [report it](https://github.com/Obsidian-TTRPG-Community/initiative-tracker/issues) with your plugin version, Obsidian version, device and a small example that reproduces it. Remove private campaign details first.
