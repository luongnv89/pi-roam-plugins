// What each button sends to the session it starts, and the rules a person's own words must follow. The server and the
// page share it. Only numbers are ever filled in: never a title or a description, which anyone may have written.

/** The buttons that start a session. Auto-pilot works on several issues. */
export const ACTIONS = ["resolve", "review", "autopilot"] as const;
export type Action = (typeof ACTIONS)[number];

export const LABEL_MAX = 24;
export const PROMPT_MAX = 2_000;

export const DEFAULT_LABELS: Record<Action, string> = {
	resolve: "Resolve",
	review: "Review",
	autopilot: "Auto-pilot",
};

/** Each names its skill (luongnv.com/idd) and says what to do without it, so nothing has to be installed first. */
export const DEFAULT_PROMPTS: Record<Action, string> = {
	resolve:
		"Resolve issue #{number} of this repository. Use the issue-resolver skill if you have it. Otherwise read the issue with gh, fix it on a new branch with tests, and open a pull request that closes it, without merging it.",
	review:
		"Review pull request #{number} of this repository. Use the issue-pr-review skill if you have it. Otherwise read it with gh, check its changes, tests and CI, and say what must change before it is merged, without merging it.",
	autopilot:
		"Work through issues {numbers} of this repository. Use the auto-pilot skill with --issues {numbers} if you have it. Otherwise take them one at a time, in this order: fix each on a branch of its own with tests, and open a pull request that closes it, without merging it.",
};

/** Where `action`'s prompt takes its numbers. */
export function placeholderOf(action: Action): "{number}" | "{numbers}" {
	return action === "autopilot" ? "{numbers}" : "{number}";
}

/** Why `template` can't be used: it doesn't say which item to work on, or else is longer than PROMPT_MAX. */
export function promptFault(action: Action, template: string): "placeholder" | "length" | undefined {
	if (!template.includes(placeholderOf(action))) return "placeholder";
	return template.length > PROMPT_MAX ? "length" : undefined;
}

export function promptFits(action: Action, template: string): boolean {
	return promptFault(action, template) === undefined;
}

/** `template` with `numbers` filled in. */
export function promptOf(action: Action, template: string, numbers: readonly number[]): string {
	return template.trim().replaceAll(placeholderOf(action), numbers.join(","));
}

/** The started session's name: `Resolve #12`, `Auto-pilot #12, #15`, `Auto-pilot #12 +4`. */
export function sessionName(label: string, numbers: readonly number[]): string {
	const shown = numbers.length <= 3 ? numbers.map((n) => `#${n}`).join(", ") : `#${numbers[0]} +${numbers.length - 1}`;
	return `${label} ${shown}`;
}
