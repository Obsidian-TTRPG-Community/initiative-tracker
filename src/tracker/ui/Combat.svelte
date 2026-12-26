<script lang="ts">
    import { fromAction } from "svelte/attachments";
    import { setIcon } from "obsidian";
    import { tick, untrack } from "svelte";
    import type InitiativeTracker from "src/main";
    import type { Creature } from "src/utils/creature";
    import { formatCondition } from "src/utils/conditions";
    import { ADD_PARTY_LEVELS, needsPartyLevels } from "src/utils/difficulty-scale";
    import { tracker } from "../stores/tracker";

    let { plugin: host, dock = false }: { plugin: InitiativeTracker; dock?: boolean } = $props();
    const plugin = untrack(() => host);
    const session = plugin.combat;
    const { pinned, targets, damage, portraits, difficulty, docked } = session;
    const { ordered, name, state: stateStore, round, data, logFile } = tracker;
    const budget = tracker.difficulty(plugin);
    let root: HTMLElement;
    let roster: HTMLElement;
    let amount: HTMLInputElement = $state();
    let width = $state(900);
    let reading = $state(false);
    let preferences = $state(false);
    let narrow = $derived(dock || width < 730);
    let readingOnly = $derived(narrow && reading);
    let canMove = $derived($ordered.some(row => row.enabled));
    let valid = $derived(/^\d+$/.test($damage.trim()) && Number.isSafeInteger(Number($damage)) && Number($damage) > 0);

    // Creature instances are mutable. Project primitives with each store notification,
    // but keep the renderer keyed to identity so a turn or HP change never reloads it.
    let rows = $derived($ordered.map(actor => ({
        actor, label: actor.getName(), active: actor.active && $stateStore,
        enabled: actor.enabled, role: actor.player ? "Player" : actor.friendly ? "Ally" : "Enemy",
        hidden: actor.hidden, color: $data.showBaseColorColumn && actor.baseColor,
        portrait: $portraits ? plugin.combatPortrait(actor) : undefined,
        initiative: actor.initiative, ac: actor.current_ac, hp: actor.hp, max: actor.current_max,
        known: actor.hasHP, temp: actor.temp, statuses: [...actor.status].map(formatCondition),
        fraction: actor.current_max > 0 ? Math.min(1, Math.max(0, actor.hp / actor.current_max)) : 0,
        source: [actor.path, actor.note, actor["statblock-link"]].join("|")
    })));
    let active = $derived(rows.find(row => row.active));
    let inspected = $derived(rows.find(row => row.actor === $pinned) ?? active ?? rows[0]);
    let actor = $derived(inspected?.actor);
    let note = $derived(inspected && plugin.combatNote(inspected.actor));
    let level = $derived(!Number.isFinite($budget.difficulty.value) ? "Unavailable"
        : needsPartyLevels($budget.thresholds) ? ADD_PARTY_LEVELS : $budget.difficulty.displayName);

    function icon(key: string) {
        return (el: HTMLElement) => setIcon(el, key);
    }

    function reader(node: HTMLElement, creature: Creature) {
        // Older Electron versions need a tab stop for keyboard scrolling.
        node.tabIndex = 0;
        const content = node.firstElementChild as HTMLElement;
        const destroy = plugin.attachCombatantDetails(creature, content);
        // A narrow pane wraps paragraphs differently. Anchor the nearest heading,
        // then follow layout changes while Obsidian animates the sidebar.
        let restored = -1;
        const headings = () => [...content.querySelectorAll("h1,h2,h3,h4,h5,h6")];
        const y = (el: Element) => el.getBoundingClientRect().top - node.getBoundingClientRect().top;
        const restore = () => {
            const point = session.reading.get(creature);
            if (!point || !node.clientHeight) return;
            const heading = headings()[point.heading];
            node.scrollTop = heading ? node.scrollTop + y(heading) - point.offset : point.top;
            restored = node.scrollTop;
        };
        const resize = new ResizeObserver(restore);
        resize.observe(node);
        resize.observe(content);
        const remember = () => {
            if (node.scrollTop === restored || !node.clientHeight) return;
            const list = headings();
            let heading = -1;
            if (node.scrollTop > 0) {
                for (const [index, el] of list.entries()) {
                    if (y(el) > 55) break;
                    heading = index;
                }
            }
            session.reading.set(creature, {
                top: node.scrollTop, heading, offset: heading < 0 ? 0 : y(list[heading])
            });
            restored = node.scrollTop;
        };
        node.addEventListener("scroll", remember);
        return { destroy() {
            resize.disconnect();
            node.removeEventListener("scroll", remember);
            destroy();
        } };
    }

    function jump() {
        reading = false;
        void tick().then(() => {
            const row = roster?.querySelector<HTMLElement>(".is-turn");
            if (!row) return;
            const delta = row.getBoundingClientRect().top - roster.getBoundingClientRect().top;
            if (delta < 0 || delta + row.offsetHeight > roster.clientHeight) {
                roster.scrollTop += delta - (roster.clientHeight - row.offsetHeight) / 2;
            }
        });
    }

    let turn = $derived(active?.actor);
    $effect(() => {
        if (turn && !readingOnly) untrack(jump);
    });

    // Hand focus back synchronously, only if the control about to disappear
    // still owns it. A later tick could steal focus from a note or the reader.
    function retainFocus(selector: string) {
        const focused = root.ownerDocument.activeElement;
        if (root.contains(focused) && focused?.closest(selector)) root.focus({ preventScroll: true });
    }
    function follow() {
        retainFocus(".it-follow");
        $pinned = null;
    }
    function closeOptions() {
        retainFocus(".it-options");
        preferences = false;
    }
    function submitDamage(event: SubmitEvent) {
        event.preventDefault();
        if (!session.apply()) return;
        retainFocus(".it-draft");
        jump();
    }
    function focusDraft() {
        if (!$targets.length) return;
        reading = false;
        void tick().then(() => amount?.focus());
    }
    function keyboard(event: KeyboardEvent) {
        if (event.defaultPrevented || event.repeat || event.isComposing || event.ctrlKey ||
            event.metaKey || event.altKey || !root?.contains(event.target as Node)) return;
        const el = event.target as HTMLElement;
        if (el.closest("input,textarea,select,[contenteditable=true],.it-reader")) return;
        switch (event.key.toLowerCase()) {
            case "n": if ($stateStore && canMove) tracker.goToNext(); break;
            case "p": if ($stateStore && canMove) tracker.goToPrevious(); break;
            case "d": focusDraft(); break;
            case "f": follow(); break;
            case "escape":
                if (!preferences) return;
                closeOptions();
                break;
            default: return;
        }
        event.preventDefault();
    }
</script>

<svelte:window onkeydown={keyboard} />

<section bind:this={root} tabindex="-1" bind:clientWidth={width} class={["it-combat", { narrow }]} aria-label="GM combat">
    <header class="it-bar">
        <div class="it-title">
            <strong>{$name || "Encounter"}</strong>
            <small>{rows.filter(row => row.role !== "Enemy").length} party · {rows.filter(row => row.role === "Enemy").length} enemies</small>
        </div>
        {#if $difficulty && $data.displayDifficulty}
            <span class="it-budget" title={$budget.difficulty.summary}>{level}</span>
        {/if}
        <div class="it-turn" aria-live="polite">
            <small>{$stateStore ? "Round " + $round + " · Active" : "Ready"}</small>
            <strong>{active?.label ?? ($stateStore ? "No active turn" : "Combat paused")}</strong>
        </div>
        {#if $stateStore}
            <button disabled={!canMove} aria-label="Previous turn" title="Previous turn (P)" onclick={tracker.goToPrevious}><span {@attach icon("arrow-left")}></span></button>
            <button disabled={!canMove} class="mod-cta" title="Next turn (N)" onclick={tracker.goToNext}>Next turn <span {@attach icon("arrow-right")}></span></button>
        {:else}
            <button disabled={!canMove} class="mod-cta" onclick={() => tracker.setState(true)}>Start combat</button>
        {/if}
        <button aria-label="Combat options" aria-expanded={preferences} onclick={() => preferences = !preferences}><span {@attach icon("sliders-horizontal")}></span></button>
        {#if !narrow}
            <button class="it-quiet" onclick={() => void plugin.showCombat(true)}><span {@attach icon("panel-right")}></span> Dock</button>
        {/if}
    </header>
    {#if preferences}
        <div class="it-options">
            <label><input type="checkbox" bind:checked={$portraits} /> Portraits</label>
            {#if $data.displayDifficulty}<label><input type="checkbox" bind:checked={$difficulty} /> Difficulty</label>{/if}
            {#if $logFile}<button onclick={() => void plugin.app.workspace.getLeaf("tab").openFile($logFile).catch(error => plugin.reportFailure("Cannot open combat log.", error))}>Combat log</button>{/if}
            <small>N Next · P Previous · D Damage · F Follow turn</small>
            <button onclick={closeOptions}>Done</button>
        </div>
    {/if}
    {#if narrow}
        <nav>
            <button aria-pressed={!reading} onclick={() => reading = false}>Order</button>
            <button aria-pressed={reading} onclick={() => reading = true}>Stats</button>
            {#if dock}
                <button onclick={() => void plugin.showCombat()}>Full tab</button>
                <button onclick={() => $docked = false}>Tracker</button>
            {:else}
                <button onclick={() => void plugin.showCombat(true)}>Dock</button>
            {/if}
        </nav>
    {/if}
    <div class="it-columns">
        <section class="it-order" hidden={readingOnly}>
            <div class="it-heading">
                <strong>Turn order</strong><small>{rows.length}</small>
                <button class="it-quiet" onclick={jump} disabled={!active}><span {@attach icon("locate")}></span> Active</button>
            </div>
            <div class="it-grid it-labels" aria-hidden="true"><span>Init</span><span>Combatant</span><span>AC</span><span>HP</span><span {@attach icon("crosshair")}></span></div>
            <div class="it-roster" bind:this={roster} aria-label="Combatants" role="list">
                {#each rows as row (row.actor)}
                    {const selected = $derived($targets.includes(row.actor))}
                    {const fixed = $derived($pinned === row.actor)}
                    <div class={["it-grid it-row", { "is-turn": row.active, chosen: selected, skipped: !row.enabled }]}
                        role="listitem" aria-current={row.active ? "step" : undefined}>
                        <span class="it-init">{row.initiative}</span>
                        <button class="it-identity" aria-pressed={fixed} aria-label={"Inspect " + row.label}
                            onclick={() => { $pinned = row.actor; if (narrow) reading = true; }}>
                            {#if $portraits}
                                <span class="it-face" aria-hidden="true">
                                    {#if row.portrait}<img alt="" src={row.portrait} />{:else}{row.label.slice(0, 1)}{/if}
                                </span>
                            {/if}
                            <span class="it-who">
                                <strong>{#if row.color}<i style:background-color={row.color}></i>{/if}{row.label}
                                    {#if fixed}<span class="it-pin" {@attach icon("pin")}></span>{/if}
                                </strong>
                                <small>{row.enabled ? row.role : "Disabled"}{row.hidden ? " · Hidden" : ""}
                                    {#each row.statuses as status}<mark>{status}</mark>{/each}
                                </small>
                            </span>
                        </button>
                        <span class="it-ac">{row.ac ?? "–"}</span>
                        <span class="it-hp">
                            {#if row.known}
                                <span><b>{row.hp}</b>/{row.max}{#if row.temp} +{row.temp}{/if}</span>
                                <span class="it-track"><i style:width={row.fraction * 100 + "%"} class={{hurt: row.fraction <= .5, critical: row.fraction <= .25}}></i></span>
                            {:else}–{/if}
                        </span>
                        <button class="it-target" aria-label={"Target " + row.label} aria-pressed={selected}
                            onclick={() => session.toggle(row.actor)}><span {@attach icon(selected ? "check" : "crosshair")}></span></button>
                    </div>
                {:else}
                    <p>Add combatants in the tracker to get started.</p>
                {/each}
            </div>
            {#if $targets.length}
                <form class="it-draft" onsubmit={submitDamage}>
                    <div><span {@attach icon("crosshair")}></span><strong>{$targets.length}</strong>
                        <span class="it-ellipsis" title={$targets.map(c => c.getName()).join(", ")}>{$targets.map(c => c.getName()).join(", ")}</span>
                        <button type="button" aria-label="Clear targets" onclick={() => { retainFocus(".it-draft"); session.clear(); }}><span {@attach icon("x")}></span></button>
                    </div>
                    <label>Damage <input aria-label="Damage per target" bind:this={amount} bind:value={$damage} inputmode="numeric" placeholder="0" /> HP each</label>
                    <button type="submit" class="mod-cta" disabled={!valid}>Apply ({$targets.length})</button>
                </form>
            {/if}
        </section>
        <section class="it-card" hidden={narrow && !reading}>
            {#if actor}
                <div class="it-heading">
                    <button aria-pressed={!!$pinned} onclick={() => $pinned = $pinned ? null : actor}>
                        <span {@attach icon("pin")}></span>{$pinned ? "Pinned" : "Pin"}
                    </button>
                    {#if $pinned}<button class="it-quiet it-follow" onclick={follow}>Follow turn</button>{/if}
                    <strong class="it-ellipsis">{inspected.label}</strong>
                    {#if note}
                        <button class="it-quiet" aria-label="Open creature note" title={note.path} onclick={() => void plugin.openCombatNote(actor)}>
                            <span {@attach icon("file-text")}></span>{narrow ? "Note" : "Open creature note"}
                        </button>
                    {/if}
                </div>
                {#key actor}
                    {#key inspected.source}
                        <div class="it-reader" role="region" aria-label="Creature details" {@attach fromAction(reader, () => actor)}><div></div></div>
                    {/key}
                {/key}
            {:else}<p>Select a combatant to read their statblock.</p>{/if}
        </section>
    </div>
</section>

<style>
    :global(.view-content.it-combat-host),
    :global(.view-content:has(> .it-combat.narrow)) { padding: 0; overflow: hidden; }
    .it-combat {
        --border: var(--background-modifier-border, #393942);
        --muted: var(--text-muted, #adadba);
        --accent: var(--interactive-accent, #7960dc);
        --tint: color-mix(in srgb, var(--accent) 17%, transparent);
        --gold: var(--color-yellow, #ecc17f);
        --panel: var(--background-secondary, #242429);
        height: 100%; min-height: 0; min-width: 0; display: flex; flex-direction: column;
        background: var(--background-primary, #202024); color: var(--text-normal, #eee);
        font-size: var(--font-ui-small, 14px); line-height: 1.35; container-type: inline-size;
    }
    .it-combat [hidden] { display:none; }
    .it-bar, .it-heading, nav, .it-options, .it-draft > div {
        display:flex; align-items:center; gap:7px; border-bottom:1px solid var(--border);
        flex:none; padding:7px 12px;
    }
    .it-bar { padding:10px 14px; background:var(--panel); }
    .it-title, .it-turn { display:grid; min-width:0; }
    .it-title strong { font-size:1.24em; }
    .it-title > *, .it-turn strong, .it-ellipsis { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .it-title small, .it-combat small { font-size:.86em; color:var(--muted); }
    .it-turn { margin-left:auto; min-width:0; width:24%; }
    .it-turn small { color:var(--text-accent, #bfacff); font-weight:600; }
    .it-turn strong { font-size:1.1em; }
    .it-budget { border:1px solid var(--border); border-radius:20px; padding:3px 9px; color:var(--gold); font-size:.9em; }
    .it-combat button {
        display:inline-flex; justify-content:center; align-items:center; gap:5px;
        min-height:32px; padding:4px 9px; font-size:inherit; flex:none;
        white-space:nowrap; border-radius:6px; cursor:pointer;
    }
    .it-combat button:disabled { opacity:.5; cursor:default; }
    .it-combat button.mod-cta { font-weight:600; }
    .it-combat button.it-quiet, .it-combat button.it-target, .it-combat button.it-identity {
        background:transparent; color:inherit; box-shadow:none; border:none;
    }
    .it-combat button:hover:not(:disabled) { background-color:var(--background-modifier-hover, #78788833); }
    .it-combat button.mod-cta:hover { background-color:var(--interactive-accent-hover, #8a73e8); }
    .it-combat button:focus-visible, .it-reader:focus-visible { outline:2px solid var(--accent); outline-offset:-2px; }
    .it-combat button[aria-pressed=true]:not(.it-identity) { background:var(--tint); box-shadow:inset 0 0 0 1px var(--accent); }
    .it-combat span:has(> :global(svg)) { display:inline-flex; vertical-align:middle; }
    .it-bar :global(svg), .it-order :global(svg), .it-heading :global(svg), nav :global(svg) { width:16px; height:16px; }
    .it-options { flex-wrap:wrap; background:var(--panel); }
    .it-options label { display:flex; align-items:center; gap:5px; }
    .it-options button:last-child, .it-heading .it-quiet:last-child { margin-left:auto; }
    .it-columns { display:grid; grid-template-columns: minmax(348px,44%) minmax(0,1fr); flex:1; min-height:0; }
    .it-order, .it-card { display:flex; flex-direction:column; min-height:0; min-width:0; }
    .it-order { border-right:1px solid var(--border); }
    .it-heading { min-height:45px; padding-block:5px; }
    .it-card .it-heading { flex-wrap:wrap; }
    .it-card .it-heading strong { flex:1 1 95px; }
    .it-reader, .it-roster { flex:1; overflow:auto; overscroll-behavior:contain; }
    .it-reader { overflow-anchor:none; padding:0 20px 36px; overflow-wrap:anywhere; font-size:var(--font-text-size,16px); line-height:1.55; }
    .it-reader :global(.markdown-rendered) { user-select:text; }
    .it-grid { display:grid; grid-template-columns: 38px minmax(0,1fr) 9% 19% 40px; gap:5px; align-items:center; text-align:center; }
    .it-labels { color:var(--muted); font-size:.78em; text-transform:uppercase; letter-spacing:.065em; margin:9px 12px 4px; }
    .it-labels span:nth-child(2) { text-align:left; }
    .it-labels span:last-child { justify-self:center; }
    .it-roster { padding:0 7px; }
    .it-row { padding:3px 5px; min-height:56px; border-bottom:1px solid var(--border); font-variant-numeric:tabular-nums; }
    .it-row.chosen { background:color-mix(in srgb, var(--gold) 6%, transparent); }
    .it-row.is-turn { background:var(--tint); border-radius:6px; box-shadow:inset 3px 0 var(--accent),inset 0 0 0 1px var(--accent); }
    .is-turn .it-init { color:var(--text-accent, #bdabff); font-weight:700; }
    .skipped .it-identity { opacity:.68; }
    .it-combat button.it-identity { height:auto; text-align:left; padding:4px 1px; min-width:0; justify-content:flex-start; white-space:normal; gap:9px; }
    .it-who { min-width:0; overflow-wrap:anywhere; }
    .it-who strong, .it-who small { display:block; }
    .it-who i { display:inline-block; width:10px; height:10px; margin-right:5px; border-radius:50%; box-shadow:0 0 0 1px var(--border); }
    .it-face { overflow:hidden; width:34px; height:34px; display:grid; place-items:center; background:var(--tint); font-weight:700; border-radius:9px; flex:none; }
    .it-face img { width:100%; height:100%; object-fit:cover; }
    .it-pin { color:var(--gold); }
    .it-draft > div { color:var(--text-normal); }
    .it-who mark { margin-left:4px; border-radius:4px; padding:1px 4px; color:var(--text-normal); background:var(--background-modifier-hover, #7775); }
    .it-ac { color:var(--muted); overflow-wrap:anywhere; }
    .it-hp { display:grid; gap:4px; font-size:.93em; overflow-wrap:anywhere; }
    .it-track { display:block; height:5px; background:var(--border); overflow:hidden; border-radius:5px; }
    .it-track i { display:block; height:100%; background:var(--color-green, #6dcda9); }
    .it-track i.hurt { background:var(--color-yellow,#edbf6f); }
    .it-track i.critical { background:var(--color-red,#e97565); }
    .it-combat button.it-target { min-height:38px; color:var(--muted); }
    .it-combat button.it-target[aria-pressed=true] { color:var(--gold); box-shadow:inset 0 0 0 1px var(--gold); }
    .it-draft { display:grid; grid-template-columns:minmax(0, 2fr) minmax(85px,1fr); background:var(--panel); padding:6px 12px 12px; gap:7px; border-top:1px solid var(--border); }
    .it-draft > div { padding:0; grid-column:1 / -1; border:0; min-width:0; }
    .it-draft > div button { margin-left:auto; }
    .it-draft label { display:flex; gap:5px; align-items:center; white-space:nowrap; }
    .it-draft input { flex:1; min-width:0; height:34px; }
    .narrow .it-columns { grid-template-columns:minmax(0,1fr); }
    .narrow .it-order { border:0; }
    .narrow .it-draft { padding-bottom:28px; }
    .narrow .it-bar { flex-wrap:wrap; }
    .narrow .it-title { flex:1; }
    .narrow .it-title small { display:none; }
    .narrow .it-turn { order:2; flex:1; }
    .narrow .it-bar button:not([aria-label="Combat options"]) { order:3; }
    .narrow .it-bar::before { content:""; order:1; width:100%; }
    .narrow nav { justify-content:space-between; }
    .narrow .it-bar, .narrow .it-heading, .narrow nav { padding:5px 7px; gap:4px; }
    .narrow button { min-height:36px; }
    @container (max-width: 460px) {
        .it-face { display:none; }
        .it-grid { grid-template-columns: 29px minmax(0,1fr) 9% 20% 36px; gap:3px; }
        .it-roster { padding:0 2px; }
        .it-labels { margin-inline:7px; }
        .it-draft { padding:4px 6px 8px; }
        .it-combat button { padding-inline:6px; }
    }
    @container (max-width: 350px) {
        .it-draft label { font-size:.85em; }
        .it-draft { grid-template-columns:minmax(0,1fr) auto; }
        .it-bar .mod-cta span { display:none; }
        .it-turn { font-size:.9em; }
        .it-heading { font-size:.92em; }
    }
</style>
