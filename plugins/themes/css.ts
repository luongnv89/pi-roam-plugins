// A theme as CSS: its colours set on Pi Roam's own colour tokens, which every part of the page draws with.

import type { ColorName, ColorTheme, Palette } from "./palettes.ts";

export type Mode = "dark" | "light";

/** Dark where the text is lighter than what it stands on. */
export function modeOf(colors: Palette): Mode {
	return luminance(colors.text) > luminance(colors.background) ? "dark" : "light";
}

/** WCAG's contrast of two `#rrggbb` colours, 1 to 21. */
export function contrast(a: string, b: string): number {
	const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y) as [number, number];
	return (high + 0.05) / (low + 0.05);
}

function luminance(hex: string): number {
	const channel = (at: number) => {
		const value = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
		return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
	};
	return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

/** The stylesheet of the person's dark and light theme: each where the page is in its mode, Pi's own left as they are. */
export function chosenCss(dark: ColorTheme, light: ColorTheme): string {
	return [dark.pi ? "" : modeCss("dark", dark.colors), light.pi ? "" : modeCss("light", light.colors)].join("");
}

/** `colors` whatever mode the page is in: a theme being edited. */
export function previewCss(colors: Palette): string {
	return `html:root:root:root{color-scheme:${modeOf(colors)};${tokens(colors)}}`;
}

// `html:root[…]` is stronger than the brand's own `:root[…]`, whichever sheet comes first.
function modeCss(mode: Mode, colors: Palette): string {
	const set = tokens(colors);
	return `html:root[data-color-scheme="${mode}"]{${set}}@media (prefers-color-scheme:${mode}){html:root:not([data-color-scheme]){${set}}}`;
}

/** The text drawn on every filled button, whichever colour fills it: the one readable on the hardest of them. */
function onFill(colors: Palette): string {
	const fills = [colors.accent, colors.info, colors.success, colors.warning, colors.error, colors.muted];
	const worst = (text: string) => Math.min(...fills.map((fill) => contrast(text, fill)));
	return [colors.background, colors.text, "#000000", "#ffffff"].reduce((best, next) =>
		worst(next) > worst(best) ? next : best,
	);
}

const mix = (color: string, percent: number, on: string) => `color-mix(in srgb, ${color} ${percent}%, ${on})`;

/** The tokens named after a state, and the colour each takes. */
const STATES = { information: "info", positive: "success", warning: "warning", negative: "error" } as const;

/** The other tokens that take a colour as it is. */
const PLAIN: Readonly<Record<string, ColorName>> = {
	"background-canvas": "background",
	"background-surface": "surface",
	"background-fill-secondary": "raised",
	"background-fill-primary-neutral": "muted",
	"background-switch": "borderStrong",
	"border-edge": "border",
	"border-primary": "borderStrong",
	"border-secondary": "border",
	"focus-ring": "accent",
	"text-primary": "text",
	"text-secondary": "muted",
	"text-link": "link",
	"text-on-secondary-fill": "text",
	"text-code": "text",
	"text-code-comment": "comment",
	"text-code-keyword": "keyword",
	"text-code-function": "function",
	"text-code-string": "string",
	"text-code-number": "number",
	"text-code-type": "type",
	"text-code-variable": "variable",
	"text-code-punctuation": "punctuation",
	"text-message-sender-1": "info",
	"text-message-sender-2": "error",
	"text-message-sender-3": "success",
	"text-message-sender-4": "keyword",
	"text-message-sender-5": "link",
	"text-message-sender-6": "warning",
};

function tokens(colors: Palette): string {
	const { background, raised, text, accent, muted } = colors;
	const set: Record<string, string> = {};
	for (const [token, name] of Object.entries(PLAIN)) set[token] = colors[name];
	const filled = (token: string, color: string) => {
		set[token] = color;
		set[`${token}-hover`] = mix(color, 88, background);
		set[`${token}-active`] = mix(color, 76, background);
	};
	const ghost = (token: string, color: string) => {
		set[`${token}-hover`] = mix(color, 8, "transparent");
		set[`${token}-active`] = mix(color, 14, "transparent");
	};
	filled("background-fill-primary", accent);
	filled("background-fill-selected", accent);
	filled("background-fill-primary-neutral", muted);
	ghost("background-fill-ghost", accent);
	ghost("background-fill-ghost-neutral", text);
	set["background-fill-secondary-hover"] = mix(text, 6, raised);
	set["background-fill-secondary-active"] = mix(text, 12, raised);
	set["background-skeleton"] = mix(text, 12, raised);
	for (const [state, name] of Object.entries(STATES)) {
		const color = colors[name];
		filled(`background-fill-primary-${state}`, color);
		ghost(`background-fill-ghost-${state}`, color);
		const tint = `background-fill-secondary-${state}`;
		set[tint] = mix(color, 16, background);
		set[`${tint}-hover`] = mix(color, 22, background);
		set[`${tint}-active`] = mix(color, 28, background);
		set[`border-${state}`] = color;
		set[`text-${state}`] = color;
		set[`text-on-secondary-fill-${state}`] = color;
		if (state !== "information") set[`focus-ring-${state}`] = color;
	}
	set["focus-halo"] = mix(accent, 50, "transparent");
	set["focus-halo-negative"] = mix(colors.error, 50, "transparent");
	set["text-on-primary-fill"] = onFill(colors);
	set["icon-on-selected-fill"] = onFill(colors);
	return Object.entries(set)
		.map(([token, value]) => `--semantic-color-${token}:${value};`)
		.join("");
}
