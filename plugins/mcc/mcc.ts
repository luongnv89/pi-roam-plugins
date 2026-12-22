// One reader of mcc for every page: its saved numbers, asked at most every few seconds however many pages ask, and its
// live lookup, one at a time. What only a live lookup finds out is kept for the reads after it.

import { accountsOf, hereOf, reasonIn } from "./accounts.ts";
import type { Account, Usage } from "./contract.ts";
import { type Ran, type RunMcc, runMcc } from "./program.ts";

/** A read may answer pages this long: each asks every 30 seconds. */
const FRESH_MS = 10_000;
const READ_MS = 15_000;
const LIVE_MS = 120_000;
const HERE_MS = 5_000;

/** mcc that couldn't be read at all, in words for a person; `missing`: it isn't installed. */
export class LookupFailed extends Error {
	readonly missing: boolean;
	constructor(why: string, missing = false) {
		super(why);
		this.missing = missing;
	}
}

export type Mcc = {
	readonly read: () => Promise<Usage>;
	readonly refresh: () => Promise<Usage>;
	readonly here: (folder: string) => Promise<string>;
};

export function mcc(run: RunMcc = runMcc): Mcc {
	let latest: { readonly at: number; readonly usage: Promise<Usage> } | undefined;
	let refreshing: Promise<Usage> | undefined;
	/** From the last live lookup (`at`: its end), by account: what was wrong, and a login's end only the Keychain says. */
	let live: { readonly at: number; readonly found: ReadonlyMap<string, Pick<Account, "reason" | "loginEndsAt">> } = {
		at: 0,
		found: new Map(),
	};

	const ask = async (args: readonly string[], timeout: number) => {
		const ran = await run(args, { timeout });
		if (ran === "missing")
			throw new LookupFailed("mcc isn't installed on this device, or not where this plugin looks.", true);
		if (ran === "timeout") throw new LookupFailed("mcc took too long to answer.");
		return printed(ran);
	};

	const now = async (): Promise<Usage> => {
		try {
			const { accounts, refreshedAt } = await ask(["usage", "--json-v2"], READ_MS);
			return {
				accounts: accounts.map((account) => known(account, refreshedAt)),
				refreshedAt,
				missing: false,
				problem: "",
			};
		} catch (error) {
			const { message, missing } = error instanceof LookupFailed ? error : new LookupFailed(String(error));
			return { accounts: [], refreshedAt: "", missing, problem: message };
		}
	};
	const known = (account: Account, refreshedAt: string): Account => {
		const found = live.found.get(account.name);
		if (found === undefined) return account;
		const kept = Date.parse(found.loginEndsAt) > Date.now() ? found.loginEndsAt : "";
		// Numbers newer than the lookup, read outside this plugin, say more than its failure.
		const passed = [account.updatedAt, refreshedAt].some((time) => Date.parse(time) > live.at);
		const reason = (passed ? "" : found.reason) || account.reason;
		return { ...account, reason, loginEndsAt: account.loginEndsAt || kept };
	};
	const read = () => {
		if (latest === undefined || Date.now() - latest.at > FRESH_MS) latest = { at: Date.now(), usage: now() };
		return latest.usage;
	};
	const lookUp = async (): Promise<Usage> => {
		const { accounts } = await ask(["usage", "--all", "--json-v2"], LIVE_MS);
		live = {
			at: Date.now(),
			found: new Map(accounts.map(({ name, reason, loginEndsAt }) => [name, { reason, loginEndsAt }])),
		};
		latest = undefined;
		return read();
	};
	return {
		read,
		refresh: () => {
			refreshing ??= lookUp().finally(() => {
				refreshing = undefined;
			});
			return refreshing;
		},
		here: async (folder) => {
			const ran = await run(["here"], { timeout: HERE_MS, cwd: folder });
			return typeof ran === "string" || ran.code !== 0 ? "" : hereOf(ran.stdout);
		},
	};
}

/** The accounts in `ran`'s output. mcc may exit with an error and print them all the same: one account's lookup failed. */
function printed(ran: Ran): ReturnType<typeof accountsOf> {
	try {
		return accountsOf(ran.stdout);
	} catch (error) {
		throw new LookupFailed(reasonIn(ran.stderr) || (error instanceof Error ? error.message : String(error)));
	}
}
