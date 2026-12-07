# Initiative Tracker

Track turn order and run tabletop combat in [Obsidian](https://obsidian.md). Initiative Tracker was created by **Jeremy Valentine (Javalent)** and developed by the **Obsidian TTRPG Community contributors**. **Coz** developed the Community Edition updates now carried in this plugin.

[Latest release](https://github.com/Obsidian-TTRPG-Community/initiative-tracker/releases/latest) · [Changelog](CHANGELOG.md) · [Documentation](https://plugins.javalent.com/it) · [Report an issue](https://github.com/Obsidian-TTRPG-Community/initiative-tracker/issues)

## Combat and encounter planning

### During combat

* **Quick Damage/Heal:** select a creature's HP and enter an amount. Desktop supports Enter and Escape. Touch screens have an in-app number pad for HP, initiative, AC, and other tracker numbers. Selecting another creature's HP switches the target.
* **Apply Effect:** handle group damage and healing, saving throws, resistance, conditions, temporary or maximum HP, and multipliers. Check statblocks inside the panel and return to your draft.
* **Mini Colour Indicators:** identify individual creatures using bases, rings, tokens or other coloured markers. The picker remembers your last eight colours and includes **No colour**.
* **Compact tracker layout:** a drag-order lock, flexible name column and compact difficulty display keep useful information close at hand. Right-click a creature on desktop, or focus its name and press Shift+F10. Tap the dots beside the name on a touch screen.
* **Saved encounters:** use the same searchable Save and Load library in the tracker and builder. Wait for your vault sync to finish before resuming an encounter on another device.

### Clearer encounter planning

* **Difficulty bands:** the builder shows ranges and the amount needed to reach a neighbouring bracket. The tracker keeps a compact view. Each calculator uses its own budgets and units.
* **Individual copies within groups:** multiple creatures appear as nested copies, each with its own colour and remove control. Colours survive saving, loading, copying encounter blocks and starting the tracker.
* **Visible XP:** a sortable bestiary XP column, XP per creature and group totals make encounters easier to compare.
* **Refreshed party controls:** choose a saved party, include or exclude named characters, and add groups for planning. Choose whether an unnamed group should also create temporary players in the tracker.
* **Consistent headings and tooltips:** explanatory help stays on relevant controls, with styling that follows the active theme.

Bestiary columns can sort by text or number, including fractions. Older scripted columns sort by their linked property's text. Their saved scripts remain visible in the column editor for reference.

## Encounter calculators

In the plugin settings, choose **Encounter difficulty system**. The builder and tracker support D&D 5e, D&D 5.5e (2024), Lazy GM, CR2.0 Simple, Flee, Mortals! and Pathfinder 2e. Combat rules are adjudicated at the table.

Automated tests cover switching between all six calculators, reference encounter totals, unit labels and bracket boundaries. The Pathfinder 2e fixtures also cover party-size adjustments and a saved 120 XP encounter.

* PF2e uses the rounded average for mixed-level parties and supports creature XP within four levels of that party level. Hazards and variant rules remain outside the verified cases for this release.
* Flee, Mortals! retains the existing minion-group rounding and estimated Extreme budget. Partial minion groups and custom statblock persistence need more coverage.
* CR2.0 decimal CR values now match their fractional equivalents. Testing covers selected table values and boundaries.

## Installation and updates

1. Use **Settings → Community plugins → Browse** and choose **Initiative Tracker**. This version requires Obsidian 1.7.4 or newer.
2. If you install manually, close Obsidian and extract the `initiative-tracker-<version>.zip` from [GitHub Releases](https://github.com/Obsidian-TTRPG-Community/initiative-tracker/releases/latest) into the vault’s `.obsidian/plugins/` folder. The runtime files belong in `.obsidian/plugins/initiative-tracker/`. You can also place `main.js`, `manifest.json` and `styles.css` directly in that folder.
3. Reopen Obsidian, enable **Initiative Tracker** and use **Open tracker** or **Open Encounter Builder** from the command palette.

Update an existing original installation in place. Keep `data.json` in the `initiative-tracker` folder, since it holds your settings and saved state. Back up the file before replacing the plugin files manually.

### Switching from Community Edition

1. Make sure the original **Initiative Tracker** is at 13.1.0 or newer. Disable Community Edition and any Initiative Tracker beta.
2. Close Obsidian and back up the `data.json` files in both `.obsidian/plugins/coz-initiative-tracker/` and `.obsidian/plugins/initiative-tracker/`.
3. Copy Community Edition’s `data.json` into `.obsidian/plugins/initiative-tracker/`. The copy replaces the original plugin’s saved settings and encounters. Keep both backups if you use both sets of data.
4. Reopen Obsidian with only **Initiative Tracker** enabled, then check your party, saved encounters and the active battle.

## Getting started

Open the encounter builder, configure your party, add creatures and assign colours to individual copies. Start the encounter when ready. In the tracker, select HP for quick damage or healing. Open creature actions with right-click on desktop or the dots on a touch screen.

Choose **Encounter difficulty system** in the plugin settings to use that calculator's difficulty bands and units.

You can also launch encounters from a note:

````yaml
```encounter
name: Goblin ambush
creatures:
  - 3: Goblin
```
````

Use creature names available in your bestiary. [Fantasy Statblocks](https://github.com/javalent/fantasy-statblocks) supplies bestiary integration, and [Dice Roller](https://github.com/javalent/dice-roller) provides integrated dice rolling when installed. See the [documentation](https://plugins.javalent.com/it) for the wider encounter syntax and shared features.

## Development

Build with Node 20 and npm:

```sh
npm ci
npm run build:stable
python scripts/archive-stable.py
```

The three Obsidian runtime files are in `dist/stable/initiative-tracker/`. The manual ZIP contains the same files and the project’s documentation and licences.

Initiative Tracker is available under [GPL v3](LICENSE). [Third-party notices](THIRD-PARTY-NOTICES.txt) cover the artwork in the bundled bestiary filter.
