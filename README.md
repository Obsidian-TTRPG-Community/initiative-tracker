# Initiative Tracker

Run tabletop combat from your Obsidian session notes. Prepare an encounter, enter the party’s initiative rolls, and keep hit points, armour class, conditions and turn order together as you play.

**Jeremy Valentine (Javalent)** created Initiative Tracker. The **Obsidian TTRPG Community** now maintains it. A massive thank you to him for his incredible work.

[Obsidian directory](https://community.obsidian.md/plugins/initiative-tracker) · [Switching from Community Edition](#switching-from-community-edition) · [Changelog](CHANGELOG.md) · [Report an issue](https://github.com/Obsidian-TTRPG-Community/initiative-tracker/issues)

**[Read the Initiative Tracker guide](GUIDE.md)** · [Write encounters](GUIDE.md#write-an-encounter) · [Fixed initiative](GUIDE.md#fixed-initiative) · [Encounter tables](GUIDE.md#encounter-tables) · [Run combat](GUIDE.md#run-combat) · [Troubleshoot](GUIDE.md#troubleshoot)

## Install or update

- **New to the tracker?** In **Settings → Community plugins → Browse**, search for **Initiative Tracker**, then choose **Install** and **Enable**. You need Obsidian 1.7.4 or newer.
- **Already using Initiative Tracker?** Choose **Check for updates** in **Settings → Community plugins**, then **Update** beside **Initiative Tracker**. Your party, settings and saved encounters stay in the same plugin folder.

For a manual install, close Obsidian and extract the versioned installer ZIP from [GitHub Releases](https://github.com/Obsidian-TTRPG-Community/initiative-tracker/releases/latest) into your vault’s `.obsidian/plugins/` folder. The resulting `initiative-tracker/` folder should directly contain `main.js`, `manifest.json` and `styles.css`. For a manual update, back up `data.json` and replace only those three runtime files. Reopen Obsidian and enable the plugin.

## Run your first encounter

Paste this entire block into a note. It creates two guards with 11 HP, AC 14 and a +1 initiative modifier each. You can try it with Initiative Tracker alone.

````markdown
```encounter
name: At the gate
creatures:
  - 2: "Gate guard, 11, 14, 1"
```
````

1. Open the note in **Reading view** and select **Start Encounter** (the crossed swords beside the encounter name). The guards appear in the tracker.
2. Choose **Add** to include a player. Set **Combatant type** to **Player**, enter their name, level, HP, AC and initiative, then choose **Add to encounter**. When several players roll at the table, **Set player initiative** keeps the list still while you type. Choose **Apply initiative** when everyone has called out their number.
3. Choose **Start combat**. Select a combatant’s HP to deal damage or heal them, and use **Next turn** to advance. **Save** gives the encounter a name you can find again with **Load**.

For a fight that comes up during play, use **Open tracker** from the command palette and add combatants directly. When preparing ahead, **Open Encounter Builder** lets you select a saved party, compare encounter difficulty and send the fight to the tracker.

### Fixed initiative

In 13.2, you can give a whole group predictable turns and put a single event at an exact point in the order. Paste this into a note to try it.

````markdown
```encounter
name: Sound the alarm
static: true
creatures:
  - 2: "Guard, 12, 14, 2"
  - 1: {creature: Bell, initiative: 0}
```
````

Both guards act at **12** (10 + 2). The bell acts at **0**. **Re-roll Initiatives** leaves all three totals alone. Remove `static: true` to roll for the guards and keep the bell fixed. Players follow the party’s rolling settings.

See [Fixed initiative](GUIDE.md#fixed-initiative) to lock a result in **Add**, use the modifier alone with `%mod%`, or mix rolled and fixed turns in the same fight.

## At the table

- **Handle several targets at once.** Open **Apply effect…** from a creature’s actions to enter damage or healing and account for each target’s save or resistance. Right-click a creature’s name on desktop, focus it and press **Shift+F10** with a keyboard, or tap the dots beside its name on a touch screen.
- **Match creatures to physical minis.** Assign each copy its own Mini Colour Indicator in the builder or tracker. Colours follow the creature when you save, load or start the encounter. Pick **No colour** to clear a marker.
- **[Plan for the players who turned up](GUIDE.md#build-a-fight).** Include or exclude individual characters from a saved party, or add an unnamed group for planning. The builder shows per-creature XP, group totals and how close the fight is to the next difficulty band.
- **[Resume a session](GUIDE.md#resume-a-game).** The tracker remembers the active round, turn and hit points. If you use vault sync across devices, let your plugin data finish syncing before opening the encounter on the other device.

In the plugin settings, **Encounter difficulty system** offers D&D 5e, D&D 5.5e (2024), Lazy GM, CR2.0 Simple, Flee, Mortals! and Pathfinder 2e. Each uses its own budgets. For mixed-level PF2e parties, the calculator rounds the average party level and supports creatures within four levels of it. The Flee, Mortals! Extreme budget is an estimate.

## Integrations and help

[Fantasy Statblocks](https://github.com/Obsidian-TTRPG-Community/fantasy-statblocks) supplies bestiary entries so you can add creatures by name. [Dice Roller](https://github.com/Obsidian-TTRPG-Community/dice-roller) adds dice formula support. Both are optional.

The [guide for this version](GUIDE.md) covers [encounter syntax](GUIDE.md#creature-reference), [player notes](GUIDE.md#players-and-parties), [combat logs](GUIDE.md#keep-a-combat-log) and [changes from older versions](GUIDE.md#older-guides-and-integrations). The manual ZIP includes an offline copy. If the controls look different in your vault, check the [release tag](https://github.com/Obsidian-TTRPG-Community/initiative-tracker/tags) that matches your installed version.

For bugs and feature requests, use the [Initiative Tracker issue list](https://github.com/Obsidian-TTRPG-Community/initiative-tracker/issues). For a bug, include the tracker and Obsidian versions, your device, and the steps that reproduce it. A small example encounter is usually enough.

## Switching from Community Edition

If your campaign is in the Community Edition, install Initiative Tracker 13.1.0 or later, disable both trackers and quit Obsidian. In your vault’s configuration folder (usually `.obsidian/`), back up each edition’s existing `data.json` separately. Copy `plugins/coz-initiative-tracker/data.json` into `plugins/initiative-tracker/` only if you want to replace the destination’s saved game. Reopen Obsidian, enable only Initiative Tracker and check your party and encounters.

## Development

From the repository root, build with Node 20 and npm. The final command uses Python 3 to create the manual installer.

```sh
npm ci
npm run build:stable
python scripts/archive-stable.py
```

The three Obsidian runtime files are in `dist/stable/initiative-tracker/`. The manual ZIP also includes the documentation and licences.

[GNU GPL v3](LICENSE) · [Third-party notices](THIRD-PARTY-NOTICES.txt)
