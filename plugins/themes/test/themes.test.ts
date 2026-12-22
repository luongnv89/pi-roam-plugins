// The themes as data: readable, kept per mode, and nothing but colours in the stylesheet.
import assert from "node:assert/strict";
import { it } from "node:test";
import { checkValue } from "@earendil-works/pi-roam/v1";
import { chosenCss, contrast, modeOf, previewCss } from "../css.ts";
import { BUILT_IN, type ColorTheme } from "../palettes.ts";
import { type Themes, ThemesPreference, themeFor, withPicked, withRemoved, withSaved } from "../preference.ts";

const theme = (id: string) => BUILT_IN.find((each) => each.id === id) as ColorTheme;

const start = ThemesPreference.default;

it("keeps every built-in theme readable", () => {
	for (const { id, colors } of BUILT_IN) {
		assert.ok(contrast(colors.text, colors.background) >= 7, `${id}: text`);
		assert.ok(contrast(colors.muted, colors.background) >= 4.5, `${id}: muted`);
	}
});

it("keeps a dark and a light theme apart", () => {
	const both = withPicked(withPicked(start, theme("aura")), theme("zed-light"));
	assert.deepEqual([both.dark, both.light], ["aura", "zed-light"]);
	assert.equal(modeOf(theme("zed-light").colors), "light");
});

it("saves a custom theme, follows it when it turns light, and falls back once it is gone", () => {
	const mine = { id: "mine", name: "Mine", colors: { ...theme("aura").colors, accent: "#123456" } };
	const saved = withSaved(start, mine);
	assert.equal(themeFor(saved, "dark").colors.accent, "#123456");
	assert.equal(checkValue(ThemesPreference.schema, saved), undefined);
	const light = withSaved(saved, { ...mine, colors: theme("zed-light").colors });
	assert.equal(light.custom.length, 1);
	assert.equal(themeFor(light, "light").id, "mine");
	assert.equal(themeFor(light, "dark").id, "pi-dark");
	assert.equal(themeFor(withRemoved(saved, "mine"), "dark").id, "pi-dark");
});

it("draws nothing for Pi's own themes, and each other theme in its mode only", () => {
	assert.equal(chosenCss(theme("pi-dark"), theme("pi-light")), "");
	const css = chosenCss(theme("opencode"), theme("pi-light"));
	assert.match(css, /data-color-scheme="dark"/);
	assert.doesNotMatch(css, /"light"|scheme:light/);
	assert.match(previewCss(theme("zed-light").colors), /color-scheme:light/);
});

it("refuses anything but #rrggbb as a colour", () => {
	const bad: Themes = {
		...start,
		custom: [{ id: "x", name: "x", colors: { ...theme("aura").colors, text: "red;}body{display:none" } }],
	};
	assert.notEqual(checkValue(ThemesPreference.schema, bad), undefined);
});
