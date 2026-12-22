// The person's themes for the settings and the command menu: which are drawn, and the ways to change them.

import type { Context } from "@earendil-works/pi-roam/v1";
import { MyPreferences } from "@earendil-works/pi-roam/v1/preferences";
import { useHeld } from "@earendil-works/pi-roam/v1/web";
import { Theme as PiTheme } from "@earendil-works/pi-roam/v1/web/chrome";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { useSyncExternalStore } from "react";
import { type Mode, modeOf } from "./css.ts";
import type { ColorTheme } from "./palettes.ts";
import {
	allThemes,
	type Themes,
	ThemesPreference,
	themeFor,
	withPicked,
	withRemoved,
	withSaved,
} from "./preference.ts";

export function useThemes() {
	const [themes, setThemes] = usePreference(ThemesPreference);
	const [scheme, setScheme] = usePreference(PiTheme);
	const kept = useHeld(MyPreferences, { key: ThemesPreference.name }, NOTHING);
	const keptScheme = useHeld(MyPreferences, { key: PiTheme.name }, NOTHING);
	const device = useSyncExternalStore(followDevice, deviceMode);
	const mode = scheme === "system" ? device : scheme;
	/** Keeps `next`, then brings the page into `theme`'s mode where it is in the other. */
	const show = async (next: Themes, theme: ColorTheme, ctx: Context) => {
		await setThemes(next, ctx);
		const wanted = modeOf(theme.colors);
		if (wanted !== mode) await setScheme(wanted, ctx);
	};
	return {
		/** Whether a change can be saved: not before the person's choices are here. */
		ready: kept.kind === "ready" && keptScheme.kind === "ready",
		all: allThemes(themes),
		/** The theme on the page now. */
		shown: themeFor(themes, mode).id,
		/** The theme kept for the mode the page is not in. */
		waiting: themeFor(themes, mode === "dark" ? "light" : "dark").id,
		isCustom: (theme: ColorTheme) => themes.custom.some(({ id }) => id === theme.id),
		pick: (theme: ColorTheme, ctx: Context) => show(withPicked(themes, theme), theme, ctx),
		save: (theme: ColorTheme, ctx: Context) => {
			const { id, name, colors } = theme;
			return show(withSaved(themes, { id, name, colors }), theme, ctx);
		},
		remove: (theme: ColorTheme, ctx: Context) => setThemes(withRemoved(themes, theme.id), ctx),
	};
}

const NOTHING = [] as const;

const DARK = "(prefers-color-scheme: dark)";

function deviceMode(): Mode {
	return matchMedia(DARK).matches ? "dark" : "light";
}

function followDevice(changed: () => void): () => void {
	const query = matchMedia(DARK);
	query.addEventListener("change", changed);
	return () => query.removeEventListener("change", changed);
}
