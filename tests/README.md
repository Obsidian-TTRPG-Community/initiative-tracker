# Beta interaction checks

Run `npm run check:svelte` to compile every component in `src` and `tests`. Any Svelte compiler warning fails the check, including warnings in components outside the main bundle.

Run `npm run build`, then `npm run test:beta` with Playwright available. If it is supplied by a separate runtime, pass its `index.mjs` path after `--`. The browser runner uses installed Chrome in headless mode.

The harness uses synthetic Goblins and isolated browser storage, with adapters for the Obsidian host and suggestions. It never opens or edits a vault. The migration suite mounts the real Player View, combatant editor, bestiary, filter editor and encounter components. It exercises privacy on an already open display, live updates, CSS isolation, drag reordering, touch entry and modal teardown.

The Svelte compiler warning check does not check component TypeScript. To check it separately, run `svelte-check --tsconfig tsconfig.json` from the repository root with a compatible Svelte checker available (tested with 4.8.2).

Checks cover target replacement after a misclick, cancellation, damage/healing, temporary HP, invalid input, explicit group targets and saving throws, condition-only updates, stale effect drafts, recent colour reuse/clearing/persistence, and popup bounds. Beta.3 adds zero/fractional/invalid multiplier checks, real difficulty boundaries across levels 1–20 and mixed parties, High over-budget display, removal of party levels, and the legacy meter for other RPG systems. Screenshots are written to `dist/beta-qa`.

Live Obsidian acceptance: disable Coz Initiative Tracker, enable Coz Initiative Tracker Beta, and try the same interactions in the beta's own encounter. Confirm the actual theme, right-click menu, condition suggestions, and detached windows. The two plugins share view identifiers, so enable one at a time. The installed beta's `data.json` is preserved during deployment.
