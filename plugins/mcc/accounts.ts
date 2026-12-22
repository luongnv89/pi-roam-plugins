// What mcc prints, turned into the contract's shapes. No program runs here. Ported from rex-extensions' mcc panel.

import type { Account, Limit } from "./contract.ts";

type Json = Record<string, unknown>;

/** `mcc usage --json-v2`'s accounts, in the order shown, and when they were all last looked up. */
export function accountsOf(printed: string): { readonly accounts: Account[]; readonly refreshedAt: string } {
	const said = object(JSON.parse(printed));
	if (said.schema !== 2 || !Array.isArray(said.profiles))
		throw new Error(`mcc answered in a form this plugin doesn't know (schema ${String(said.schema)}): update mcc`);
	return { accounts: ordered(said.profiles.map(accountOf)), refreshedAt: time(said.refreshed_at) };
}

function accountOf(json: unknown): Account {
	const profile = object(json);
	const usage = object(profile.usage);
	const extras = object(usage.extras);
	const apiKey = profile.auth === "api_key";
	const devin = profile.provider === "devin";
	return {
		name: text(profile.name),
		isDefault: profile.is_default === true,
		provider: devin ? "devin" : "claude",
		apiKey,
		// mcc gives an API-key profile the status of one without a login, for older readers: nothing is wrong with it.
		reason: apiKey || usage.status === "ok" ? "" : text(usage.reason) || "unavailable",
		first: limitOf(devin ? usage.daily : usage.five_hour),
		week: limitOf(usage.weekly),
		models: (Array.isArray(extras.models) ? extras.models : []).flatMap((model) => {
			const { model: name, percent } = object(model);
			return text(name) !== "" && isNumber(percent) ? [{ name: text(name), percent }] : [];
		}),
		modelsUpdatedAt: time(extras.updated_at),
		updatedAt: time(usage.updated_at),
		lastActivity: time(profile.last_activity),
		loginEndsAt: time(profile.login_expires_at),
		loginWarning: profile.login_warning === true,
		overage: isNumber(usage.overage_usd) ? usage.overage_usd : 0,
		cost: isNumber(usage.est_cost_usd) ? usage.est_cost_usd : null,
		budget: isNumber(usage.budget_usd) ? usage.budget_usd : null,
	};
}

/** By weekly use, the least first, as `mcc usage` does; then those without a week; API keys last. */
function ordered(accounts: readonly Account[]): Account[] {
	const rank = ({ apiKey, week }: Account) => (apiKey ? 2 : week === null ? 1 : 0);
	return accounts.toSorted((a, b) => rank(a) - rank(b) || (a.week?.percent ?? 0) - (b.week?.percent ?? 0));
}

/** The first line of `mcc here`: a default set on that folder or above it. Its own fallback is no answer. */
const HERE = /^Here: `([^`]+)`(?: \(.*\))? — (?:the default for |inherited from parent folder )/;

/** The account a folder's project default names; `""`: none. */
export function hereOf(printed: string): string {
	return text(HERE.exec(printed.split("\n", 1)[0] ?? "")?.[1]);
}

/** mcc's own reason in what it wrote to stderr, past the notice a live lookup starts with. */
export function reasonIn(stderr: string): string {
	const lines = stderr.split("\n").map((line) => line.trim());
	return (lines.find((line) => line !== "" && !line.startsWith("⚠")) ?? "").slice(0, 500);
}

function limitOf(json: unknown): Limit | null {
	const { percent, resets_at } = object(json);
	return isNumber(percent) ? { percent, resetsAt: time(resets_at) } : null;
}

function object(json: unknown): Json {
	return typeof json === "object" && json !== null ? (json as Json) : {};
}

function text(json: unknown): string {
	return typeof json === "string" ? json.replace(/\p{Cc}+/gu, " ").trim() : "";
}

function time(json: unknown): string {
	return typeof json === "string" && !Number.isNaN(Date.parse(json)) ? json : "";
}

function isNumber(json: unknown): json is number {
	return typeof json === "number" && Number.isFinite(json);
}
