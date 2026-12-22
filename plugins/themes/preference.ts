// What a person keeps: the theme for dark, the theme for light, and the themes they made. Changes are whole new values.

import { arr, obj, str } from "@earendil-works/pi-roam/v1";
import { type Mode, modeOf } from "./css.ts";
import { BUILT_IN, COLOR_NAMES, type ColorName, type ColorTheme, type Palette } from "./palettes.ts";
import { themesPlugin } from "./plugin.ts";

export const NAME_MAX = 60;

const CUSTOM_MAX = 50;

type Custom = { id: string; name: string; colors: Palette };

export type Themes = { dark: string; light: string; custom: Custom[] };

// Only `#rrggbb` passes: the colours are written into a stylesheet.
const Color = str({ pattern: "^#[0-9a-fA-F]{6}$" });

const Colors = obj(Object.fromEntries(COLOR_NAMES.map((name) => [name, Color])) as Record<ColorName, typeof Color>);

export const ThemesPreference = themesPlugin.preference<Themes>("themes", {
	version: 1,
	schema: obj({
		dark: str({ max: 100 }),
		light: str({ max: 100 }),
		custom: arr(obj({ id: str({ max: 100 }), name: str({ min: 1, max: NAME_MAX }), colors: Colors }), {
			max: CUSTOM_MAX,
		}),
	}),
	default: { dark: "opencode", light: "pi-light", custom: [] },
});

/** The theme `themes` has for `mode`: Pi's own where the one named is gone. */
export function themeFor(themes: Themes, mode: Mode): ColorTheme {
	const own = BUILT_IN.find((theme) => theme.id === `pi-${mode}`) as ColorTheme;
	return allThemes(themes).find((theme) => theme.id === themes[mode] && modeOf(theme.colors) === mode) ?? own;
}

export function allThemes(themes: Themes): readonly ColorTheme[] {
	return [...themes.custom, ...BUILT_IN];
}

/** `theme` for its mode; the other mode keeps its own. */
export function withPicked(themes: Themes, theme: ColorTheme): Themes {
	return { ...themes, [modeOf(theme.colors)]: theme.id };
}

/** `theme` added, or changed where it is one of the person's already, and picked. */
export function withSaved(themes: Themes, theme: Custom): Themes {
	const known = themes.custom.some(({ id }) => id === theme.id);
	const custom = known
		? themes.custom.map((each) => (each.id === theme.id ? theme : each))
		: [...themes.custom, theme];
	return withPicked({ ...themes, custom }, theme);
}

export function withRemoved(themes: Themes, id: string): Themes {
	return { ...themes, custom: themes.custom.filter((theme) => theme.id !== id) };
}
