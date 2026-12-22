// Draws the person's themes on the page, in one stylesheet of its own; a theme being edited is drawn over them.

import { MyPreferences, readPreferenceValue } from "@earendil-works/pi-roam/v1/preferences";
import { useHeld } from "@earendil-works/pi-roam/v1/web";
import { useLayoutEffect } from "react";
import { chosenCss, previewCss } from "./css.ts";
import type { Palette } from "./palettes.ts";
import { ThemesPreference, themeFor } from "./preference.ts";
import { REMEMBERED } from "./remembered.ts";

let chosen: string | undefined;
let preview = "";

/** Draws `colors` over the page until called with none. */
export function showPreview(colors: Palette | undefined): void {
	preview = colors === undefined ? "" : previewCss(colors);
	paint();
}

/** The page's hold: follows the person's choice. Until it is known the remembered sheet stays. */
export function ThemesHold() {
	const hold = useHeld(MyPreferences, { key: ThemesPreference.name }, CURRENT);
	const current = hold.kind === "ready" ? hold.held.data.current : undefined;
	useLayoutEffect(() => {
		if (current === undefined) return;
		const themes = readPreferenceValue(ThemesPreference, current);
		chosen = chosenCss(themeFor(themes, "dark"), themeFor(themes, "light"));
		remember(chosen);
		paint();
	}, [current]);
	useLayoutEffect(
		() => () => {
			chosen = "";
			preview = "";
			remember("");
			paint();
		},
		[],
	);
	return null;
}

const CURRENT = ["current"] as const;

function paint(): void {
	// Nothing known yet: the head's sheet holds the last choice, which only a preview draws over.
	const css = (chosen ?? remembered()) + preview;
	const page = globalThis as unknown as Record<string, CSSStyleSheet | undefined>;
	let sheet = page[REMEMBERED];
	if (sheet === undefined) {
		sheet = new CSSStyleSheet();
		page[REMEMBERED] = sheet;
		document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
	}
	sheet.replaceSync(css);
	// Open terminals take their colours from the page's when its scheme is set: set it again as it is.
	const { dataset } = document.documentElement;
	const scheme = dataset.colorScheme;
	dataset.colorScheme = scheme ?? "dark";
	if (scheme === undefined) delete dataset.colorScheme;
}

function remember(css: string): void {
	try {
		if (css === "") localStorage.removeItem(REMEMBERED);
		else localStorage.setItem(REMEMBERED, css);
	} catch {
		// Refused or full: the next page starts in Pi's colours for a moment.
	}
}

function remembered(): string {
	try {
		return localStorage.getItem(REMEMBERED) ?? "";
	} catch {
		return "";
	}
}
