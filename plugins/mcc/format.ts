// Numbers and times as the panel writes them, and mcc's own thresholds.

import type { Account } from "./contract.ts";

export type Level = "good" | "warning" | "bad";

/** mcc's: `!` from 80 percent, `!!` from 95. */
export function levelOf(percent: number): Level {
	return percent >= 95 ? "bad" : percent >= 80 ? "warning" : "good";
}

const FLAGS = { good: "", warning: "!", bad: "!!" } as const;

/** `81%!`: the mark says it without color. */
export function percentText(percent: number): string {
	const rounded = Math.round(percent);
	return `${rounded}%${FLAGS[levelOf(rounded)]}`;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** How long until `iso`: `42m`, `3h05`, `5d3h`, `now`; `""` for no time. */
export function until(iso: string, now: number): string {
	const ms = Date.parse(iso) - now;
	if (Number.isNaN(ms)) return "";
	if (ms <= 0) return "now";
	const minutes = Math.ceil(ms / MINUTE);
	if (minutes < 60) return `${minutes}m`;
	const hours = Math.floor(minutes / 60);
	if (hours < 24) return `${hours}h${String(minutes % 60).padStart(2, "0")}`;
	return `${Math.floor(hours / 24)}d${hours % 24}h`;
}

/** How long since `iso`: `now`, `7m`, `3h`, `2d`; `""` for no time. */
export function since(iso: string, now: number): string {
	const ms = now - Date.parse(iso);
	if (Number.isNaN(ms)) return "";
	if (ms < MINUTE) return "now";
	if (ms < HOUR) return `${Math.floor(ms / MINUTE)}m`;
	return ms < DAY ? `${Math.floor(ms / HOUR)}h` : `${Math.floor(ms / DAY)}d`;
}

/** Numbers older than an hour are said to be. */
export function isOld(iso: string, now: number): boolean {
	return now - Date.parse(iso) > HOUR;
}

/** `iso` on the clock, with its weekday from a day away. */
export function clock(iso: string, now: number, locale: string | undefined): string {
	const at = Date.parse(iso);
	if (Number.isNaN(at)) return "";
	return new Intl.DateTimeFormat(locale, {
		hour: "2-digit",
		minute: "2-digit",
		...(at - now >= DAY ? { weekday: "short" } : {}),
	}).format(at);
}

const UNITS = ["B", "KB", "MB", "GB", "TB"];

function unitOf(bytes: number): number {
	let unit = 0;
	for (let left = bytes; left >= 1024 && unit < UNITS.length - 1; left /= 1024) unit++;
	return unit;
}

/** `512 B`, `40 KB`, `1.2 MB`, `28.0 GB`. */
export function bytesText(bytes: number, unit = unitOf(bytes)): string {
	const value = bytes / 1024 ** unit;
	return `${value.toFixed(unit >= 3 || (unit > 0 && value < 10) ? 1 : 0)} ${UNITS[unit]}`;
}

/** `28.0/32.0 GB`, both in the total's unit. */
export function amountText({ used, total }: { readonly used: number; readonly total: number }): string {
	const unit = unitOf(total);
	return `${bytesText(used, unit).split(" ")[0]}/${bytesText(total, unit)}`;
}

export function dollars(amount: number): string {
	return `$${amount.toFixed(2)}`;
}

/** An API key's spend against its budget, in percent. */
export function spentPercent({ cost, budget }: Account): number | undefined {
	return cost !== null && budget !== null && budget > 0 ? (100 * cost) / budget : undefined;
}

/** The highest percent of a limit across `accounts`; `undefined` where none has it. */
export function peakOf(accounts: readonly Account[], limit: "first" | "week"): number | undefined {
	const percents = accounts.flatMap((account) => account[limit]?.percent ?? []);
	return percents.length === 0 ? undefined : Math.max(...percents);
}

const SIGN_IN_AGAIN = new Set(["not_logged_in", "token_expired", "unauthorized"]);

/** The command that fixes `account`'s login, where that is what is wrong. Devin's own program signs Devin in. */
export function signInCommand({ provider, isDefault, name, reason, loginWarning }: Account): string | undefined {
	if (!SIGN_IN_AGAIN.has(reason) && !(reason === "" && loginWarning)) return undefined;
	return provider === "devin" ? "devin auth login" : `mcc login ${isDefault ? "default" : name}`;
}
