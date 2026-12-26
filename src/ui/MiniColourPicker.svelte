<script lang="ts">
    import { fromAction } from "svelte/attachments";
    import { stopPropagation } from 'svelte/legacy';

    import { tooltip, accessibleName } from "src/ui/tooltip";
    import { setIcon } from "obsidian";
    import { getContext, tick } from "svelte";
    import type InitiativeTracker from "src/main";
    import { recentColours } from "src/utils/recent-colours";
    import { popover } from "src/tracker/ui/popover";

    interface Props {
        colour?: string | undefined;
        label?: string;
        onChange: (colour: string | null) => void;
    }

    let { colour = undefined, label = "Mini Colour Indicator", onChange }: Props = $props();

    const plugin = getContext<InitiativeTracker>("plugin");
    let recent: string[] = $state([]);

    let open = $state(false);
    let anchor: HTMLButtonElement = $state();
    let hue = $state(0);
    let saturation = $state(0);
    let value = $state(0.5);
    let draft = $state("#808080");

    const clamp = (number: number) => Math.min(1, Math.max(0, number));

    function hsvToHex(h: number, s: number, v: number) {
        const chroma = v * s;
        const segment = h / 60;
        const intermediate = chroma * (1 - Math.abs((segment % 2) - 1));
        let [red, green, blue] = [0, 0, 0];

        if (segment < 1) [red, green] = [chroma, intermediate];
        else if (segment < 2) [red, green] = [intermediate, chroma];
        else if (segment < 3) [green, blue] = [chroma, intermediate];
        else if (segment < 4) [green, blue] = [intermediate, chroma];
        else if (segment < 5) [red, blue] = [intermediate, chroma];
        else [red, blue] = [chroma, intermediate];

        const match = v - chroma;
        return `#${[red, green, blue]
            .map((channel) =>
                Math.round((channel + match) * 255)
                    .toString(16)
                    .padStart(2, "0")
            )
            .join("")}`.toUpperCase();
    }

    function hexToHsv(hex: string) {
        const [red, green, blue] = hex
            .slice(1)
            .match(/.{2}/g)
            .map((channel) => parseInt(channel, 16) / 255);
        const max = Math.max(red, green, blue);
        const min = Math.min(red, green, blue);
        const delta = max - min;
        let nextHue = 0;

        if (delta) {
            if (max == red) nextHue = 60 * (((green - blue) / delta) % 6);
            else if (max == green)
                nextHue = 60 * ((blue - red) / delta + 2);
            else nextHue = 60 * ((red - green) / delta + 4);
        }

        return {
            hue: nextHue < 0 ? nextHue + 360 : nextHue,
            saturation: max ? delta / max : 0,
            value: max
        };
    }

    function setDraft(hex: string) {
        const normalized = hex.toUpperCase();
        if (!/^#[0-9A-F]{6}$/.test(normalized)) return;
        draft = normalized;
        ({ hue, saturation, value } = hexToHsv(normalized));
    }

    function updateDraft() {
        draft = hsvToHex(hue, saturation, value);
    }

    function openPicker() {
        if (open) {
            open = false;
            return;
        }

        recent = recentColours(plugin.data.recentBaseColours);
        setDraft(colour ?? "#808080");
        open = true;
    }

    function updateSaturationAndValue(evt: PointerEvent) {
        const element = evt.currentTarget as HTMLElement;
        const bounds = element.getBoundingClientRect();
        saturation = clamp((evt.clientX - bounds.left) / bounds.width);
        value = 1 - clamp((evt.clientY - bounds.top) / bounds.height);
        updateDraft();
    }

    function adjustColour(event: KeyboardEvent) {
        const step = event.shiftKey ? 0.1 : 0.01;
        switch (event.key) {
            case "ArrowLeft": saturation = clamp(saturation - step); break;
            case "ArrowRight": saturation = clamp(saturation + step); break;
            case "ArrowDown": value = clamp(value - step); break;
            case "ArrowUp": value = clamp(value + step); break;
            case "Home": value = 0; break;
            case "End": value = 1; break;
            default: return;
        }
        event.preventDefault();
        event.stopPropagation();
        updateDraft();
    }

    function beginSaturationAndValue(evt: PointerEvent) {
        evt.preventDefault();
        (evt.currentTarget as HTMLElement).setPointerCapture(evt.pointerId);
        updateSaturationAndValue(evt);
    }

    function moveSaturationAndValue(evt: PointerEvent) {
        if (
            (evt.currentTarget as HTMLElement).hasPointerCapture(evt.pointerId)
        ) {
            updateSaturationAndValue(evt);
        }
    }

    function updateHue(evt: Event) {
        hue = Number((evt.currentTarget as HTMLInputElement).value);
        updateDraft();
    }

    function updateHex(evt: Event) {
        setDraft((evt.currentTarget as HTMLInputElement).value);
    }

    async function apply(color: string | null = draft) {
        open = false;
        await tick();
        if (color) {
            plugin.data.recentBaseColours = recentColours(plugin.data.recentBaseColours, color);
        }
        onChange(color);
        await plugin.saveSettings();
    }

    const checkIcon = (node: HTMLElement) => setIcon(node, "check");
    const cancelIcon = (node: HTMLElement) => setIcon(node, "x");
</script>

<div class="base-colour-picker">
    <button aria-label={label}
        bind:this={anchor}
        type="button"
        class={["base-colour-swatch", { "unset": !colour }]}

        style:background-color={colour ?? "transparent"}
        {@attach fromAction(tooltip, () => ({ text: colour
            ? `${label}: ${colour}. Click to change or remove.`
            : `${label}: no colour. Click to choose.`, label: label }))}

        aria-haspopup="dialog"
        aria-expanded={open}
        onpointerdown={(event) => event.stopPropagation()}
        onclick={stopPropagation(openPicker)}></button>

    {#if open}
        <div
            class="picker coz-mini-colour-popover"
            onclick={(event) => event.stopPropagation()}
            role="dialog" tabindex="-1"
            {@attach fromAction(accessibleName, () => ("Mini Colour Indicator picker"))}
            {@attach fromAction(popover, () => ({ anchor, close: () => (open = false) }))}
            onpointerdown={(event) => event.stopPropagation()}
            onkeydown={(event) => { if (event.key === "Escape") { event.stopPropagation(); open = false; anchor.focus(); } }}
            oncontextmenu={(event) => event.stopPropagation()}
        >
            <div
                class="saturation-value" role="slider" tabindex="0"
                aria-label="Brightness, left and right adjust saturation" aria-valuemin="0" aria-valuemax="100"
                aria-valuenow={Math.round(value * 100)} aria-valuetext={`${Math.round(value * 100)}% brightness, ${Math.round(saturation * 100)}% saturation`}
                onkeydown={adjustColour}
                style:background={`linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, hsl(${hue}, 100%, 50%))`}
                onpointerdown={beginSaturationAndValue}
                onpointermove={moveSaturationAndValue}
            >
                <span
                    class="selection"
                    style={`left:${saturation * 100}%; top:${
                        (1 - value) * 100
                    }%;`}></span>
            </div>

            <input
                class="hue"
                type="range"
                min="0"
                max="359"
                value={hue}
                aria-label="Hue" data-tooltip-classes="coz-initiative-tooltip"
                oninput={updateHue}
            />

            <div class="picker-footer">
                <span
                    class="preview"
                    style:background-color={draft}
                    aria-hidden="true"></span>
                <input
                    class="hex"
                    type="text"
                    value={draft}
                    maxlength="7"
                    aria-label="Hex colour" data-tooltip-classes="coz-initiative-tooltip"
                    onchange={updateHex}
                />
                <button aria-label={"Apply colour"}
                    type="button"
                    class="clickable-icon"
                    {@attach fromAction(tooltip, () => ({ text: "Apply colour", label: "Apply colour" }))}

                    {@attach fromAction(checkIcon)}
                    onclick={() => apply()}></button>
                <button aria-label={"Cancel"}
                    type="button"
                    class="clickable-icon"
                    {@attach fromAction(tooltip, () => ({ text: "Cancel", label: "Cancel" }))}

                    {@attach fromAction(cancelIcon)}
                    onclick={() => (open = false)}></button>
            </div>
            {#if recent.length}
                <div class="recent-colours">
                    <span>Recent colours</span>
                    <div class="recent-swatches">
                        {#each recent as colour}
                            <button aria-label={`Use recent colour ${colour}`} type="button" class="recent-swatch" style:background-color={colour}
                                {@attach fromAction(tooltip, () => ({ text: colour, label: `Use recent colour ${colour}` }))}
                                onclick={() => apply(colour)}></button>
                        {/each}
                    </div>
                </div>
            {/if}
            <button type="button" class="clear-colour" onclick={() => apply(null)}>
                <span class="no-colour-swatch" aria-hidden="true"></span> No colour
            </button>
        </div>
    {/if}
</div>

<style>
    .base-colour-picker {
        display: inline-flex;
        align-items: center;
        justify-content: center;
    }
    .base-colour-swatch {
        width: 1rem;
        height: 1rem;
        min-width: 1rem;
        min-height: 1rem;
        margin: 0;
        padding: 0;
        border: 1px solid var(--background-modifier-border);
        border-radius: 50%;
        box-shadow: none;
        cursor: pointer;
    }
    .base-colour-swatch.unset {
        border-style: dashed;
    }
    .picker {
        position: fixed;
        z-index: var(--layer-popover, 1000);
        box-sizing: border-box;
        overflow: auto;
        width: 210px;
        padding: 0.6rem;
        background: var(--background-primary);
        border: 1px solid var(--background-modifier-border);
        border-radius: var(--radius-m);
        box-shadow: var(--shadow-s);
    }
    .saturation-value {
        position: relative;
        width: 100%;
        height: 112px;
        border-radius: var(--radius-s);
        cursor: crosshair;
        touch-action: none;
    }
    .selection {
        position: absolute;
        width: 0.75rem;
        height: 0.75rem;
        border: 2px solid white;
        border-radius: 50%;
        box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.7);
        pointer-events: none;
        transform: translate(-50%, -50%);
    }
    .hue {
        width: 100%;
        height: 0.75rem;
        margin: 0.6rem 0;
        padding: 0;
        background: linear-gradient(
            to right,
            #f00,
            #ff0,
            #0f0,
            #0ff,
            #00f,
            #f0f,
            #f00
        );
        border: 0;
        border-radius: var(--radius-s);
        appearance: none;
    }
    .hue::-webkit-slider-thumb {
        width: 0.85rem;
        height: 0.85rem;
        background: var(--background-primary);
        border: 2px solid var(--text-normal);
        border-radius: 50%;
        cursor: pointer;
        appearance: none;
    }
    .picker-footer {
        display: grid;
        grid-template-columns: auto minmax(0, 1fr) auto auto;
        gap: 0.35rem;
        align-items: center;
    }
    .preview {
        width: 1rem;
        height: 1rem;
        border: 1px solid var(--background-modifier-border);
        border-radius: 50%;
    }
    .hex {
        width: 100%;
        height: 1.8rem;
        min-width: 0;
        padding: 0 0.35rem;
        font-family: var(--font-monospace);
        font-size: var(--font-ui-smaller);
    }
    .picker-footer .clickable-icon {
        margin: 0;
    }
    .recent-colours { margin-top: 0.65rem; color: var(--text-muted); font-size: var(--font-ui-smaller); }
    .recent-swatches { display: grid; grid-template-columns: repeat(8, minmax(0, 1fr)); gap: 0.3rem; margin-top: 0.35rem; }
    .recent-swatch { width: 100%; height: auto; aspect-ratio: 1; min-height: 0; padding: 0;
        border: 1px solid var(--background-modifier-border); border-radius: 50%; box-shadow: none; }
    .clear-colour { display: flex; align-items: center; gap: 0.4rem; width: 100%; margin-top: 0.65rem; }
    .no-colour-swatch { width: 1rem; height: 1rem; border-radius: 50%; border: 1px solid var(--text-muted);
        background: linear-gradient(135deg, transparent 43%, var(--text-muted) 45%, var(--text-muted) 55%, transparent 57%); }
</style>
