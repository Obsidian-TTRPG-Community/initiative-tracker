# Initiative Tracker

Run tabletop combat from your Obsidian session notes. Prepare an encounter, enter the party’s initiative rolls, and keep hit points, armour class, conditions and turn order together as you play.

**Jeremy Valentine (Javalent)** created Initiative Tracker. **Coz** now maintains it with the **Obsidian TTRPG Community**. Version 13.1.0 brings the Community Edition improvements into the original plugin.

[Obsidian directory](https://community.obsidian.md/plugins/initiative-tracker) · [Switching from Community Edition](#switching-from-community-edition) · [Changelog](CHANGELOG.md) · [Report an issue](https://github.com/Obsidian-TTRPG-Community/initiative-tracker/issues)

## Install or update

- **New to the tracker?** In **Settings → Community plugins → Browse**, search for **Initiative Tracker**, then choose **Install** and **Enable**. Version 13.1.0 requires Obsidian 1.7.4 or newer.
- **Already using the original?** Choose **Check for updates** in **Settings → Community plugins**, then **Update** beside **Initiative Tracker**. Your party, settings and saved encounters stay in the same plugin folder. You can skip the file-copy instructions.
- **Using Community Edition?** Choose which game to carry forward before switching. [Migration instructions](#switching-from-community-edition)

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
2. Choose **Add** to include a player. Set **Combatant type** to **Player**, enter their name, HP, AC and initiative, then choose **Add to encounter**. When several players roll at the table, **Set player initiative** lets you enter their results in a fixed list. Choose **Apply initiative** when everyone has called out their number.
3. Choose **Start combat**. Select a combatant’s HP to deal damage or heal them, and use **Next turn** to advance. **Save** gives the encounter a name you can find again with **Load**.

For a fight that comes up during play, use **Open tracker** from the command palette and add combatants directly. When preparing ahead, **Open Encounter Builder** lets you select a saved party, compare encounter difficulty and send the fight to the tracker.

## At the table

- **Handle several targets at once.** Open **Apply effect…** from a creature’s actions to enter damage or healing and account for each target’s save or resistance. Right-click a creature’s name on desktop, focus it and press **Shift+F10** with a keyboard, or tap the dots beside its name on a touch screen.
- **Match creatures to physical minis.** Assign each copy its own Mini Colour Indicator in the builder or tracker. Colours follow the creature when you save, load or start the encounter. Pick **No colour** to clear a marker.
- **Plan for the players who turned up.** Include or exclude individual characters from a saved party, or add an unnamed group for planning. The builder shows per-creature XP, group totals and how close the fight is to the next difficulty band.
- **Resume a session.** The tracker remembers the active round, turn and hit points. If you use vault sync across devices, let your plugin data finish syncing before opening the encounter on the other device.

In the plugin settings, **Encounter difficulty system** offers D&D 5e, D&D 5.5e (2024), Lazy GM, CR2.0 Simple, Flee, Mortals! and Pathfinder 2e. Each uses its own budgets. For mixed-level PF2e parties, the calculator rounds the average party level and supports creatures within four levels of it. The Flee, Mortals! Extreme budget is an estimate.

## Switching from Community Edition

Wait until **Initiative Tracker** shows version **13.1.0 or newer** in your installed plugins. If you have used both editions, decide which one holds the campaign you want to continue. **Copying CE’s file replaces all of the original tracker’s saved settings and encounters.** If the original already holds the right game, leave its file in place and simply disable CE.

To carry the **CE game** across:

1. Disable both trackers and any tracker beta, let vault sync finish, then fully quit Obsidian.
2. In the vault’s configuration folder (normally `.obsidian/`), find `plugins/coz-initiative-tracker/data.json`. Back it up outside the plugin folders. If `plugins/initiative-tracker/data.json` already exists, back it up separately and label each backup by edition.
3. **Copy** CE’s `data.json` into `plugins/initiative-tracker/`. Keep the source file. Reopen Obsidian, enable only **Initiative Tracker**, and check your party, saved encounters and current turn.
4. If you see the wrong game, quit Obsidian and restore the appropriate backup before continuing. If you used **BRAT** for CE, remove the CE repository from BRAT’s tracking list once you have checked the move.

## Integrations and help

[Fantasy Statblocks](https://github.com/Obsidian-TTRPG-Community/fantasy-statblocks) supplies bestiary entries so you can add creatures by name. [Dice Roller](https://github.com/Obsidian-TTRPG-Community/dice-roller) adds dice formula support. Both are optional.

For more ways to write encounters in notes, see [Javalent’s creature and encounter reference](https://github.com/javalent/Javalents-Plugins/blob/main/Initiative%20Tracker/Creatures%20and%20Encounters.md). Older guides may show earlier controls. If you used a scripted bestiary column, 13.1.0 keeps the script text for reference and sorts by the linked property. You can select text or numeric sorting in the column editor.

For bugs and feature requests, use the [original tracker’s issue list](https://github.com/Obsidian-TTRPG-Community/initiative-tracker/issues). For a bug, include the tracker and Obsidian versions, your device, and the steps that reproduce it. A small example encounter is usually enough.

## Development

From the repository root, build with Node 20 and npm. The final command uses Python 3 to create the manual installer.

```sh
npm ci
npm run build:stable
python scripts/archive-stable.py
```

The three Obsidian runtime files are in `dist/stable/initiative-tracker/`. The manual ZIP also includes the documentation and licences.

[GNU GPL v3](LICENSE) · [Third-party notices](THIRD-PARTY-NOTICES.txt)
