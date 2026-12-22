// What a person chooses for the pane, on every browser of theirs.

import { nul, obj, oneOf, type Static, str, union } from "@earendil-works/pi-roam/v1";
import { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { AfterMerge } from "./contract.ts";
import { githubPlugin } from "./plugin.ts";
import { LABEL_MAX, PROMPT_MAX } from "./prompts.ts";

export const AfterMergePreference = githubPlugin.preference<AfterMerge>("after-merge", {
	version: 1,
	schema: AfterMerge,
	default: "delete",
});

/** The list shown first. */
export const LISTS = ["pulls", "issues"] as const;
export type List = (typeof LISTS)[number];

export const ListPreference = githubPlugin.preference<List>("list", {
	version: 1,
	schema: oneOf(...LISTS),
	default: "pulls",
});

/** The model the sessions started here use; `null`: the one of the session they are started from. */
export const ModelPreference = githubPlugin.preference<ModelChoice | null>("model", {
	version: 1,
	schema: union([ModelChoice, nul()]),
	default: null,
});

/** A button's own words; `""`: the plugin's. */
const Button = obj({ label: str({ max: LABEL_MAX }), prompt: str({ max: PROMPT_MAX }) });
const Buttons = obj({ resolve: Button, review: Button, autopilot: Button });
export type Buttons = Static<typeof Buttons>;

const PLUGINS_OWN = { label: "", prompt: "" };

export const ButtonsPreference = githubPlugin.preference<Buttons>("buttons", {
	version: 1,
	schema: Buttons,
	default: { resolve: PLUGINS_OWN, review: PLUGINS_OWN, autopilot: PLUGINS_OWN },
});
