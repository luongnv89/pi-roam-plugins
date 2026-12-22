// What mcc prints, read into accounts, and one reader of it for every page.
import assert from "node:assert/strict";
import { it } from "node:test";
import { accountsOf, hereOf } from "../accounts.ts";
import type { Account } from "../contract.ts";
import { amountText, bytesText, peakOf, percentText, signInCommand, since, spentPercent, until } from "../format.ts";
import { mcc } from "../mcc.ts";
import type { Ran } from "../program.ts";

const account = (name: string, week: number | null, more: object = {}, usage: object = {}) => ({
	name,
	usage: { status: "ok", weekly: week === null ? null : { percent: week }, ...usage },
	...more,
});
const print = (...profiles: object[]) => JSON.stringify({ schema: 2, refreshed_at: "2026-12-22T10:00:00Z", profiles });

it("reads every kind of account, the least used week first and API keys last", () => {
	const { accounts, refreshedAt } = accountsOf(
		print(
			account("key", null, { auth: "api_key" }, { status: "no_data", est_cost_usd: 4.6, budget_usd: 50 }),
			account("busy", 90, { is_default: true }, { five_hour: { percent: 25, resets_at: "2026-12-22T12:00:00Z" } }),
			account("devin", 54, { provider: "devin" }, { daily: { percent: 3 }, overage_usd: 3.5 }),
			account("gone", null, {}, { status: "unavailable", reason: "token_expired" }),
			account(
				"calm",
				2,
				{},
				{ extras: { updated_at: "2026-12-22T09:00:00Z", models: [{ model: "Fable", percent: 9 }, {}] } },
			),
		),
	);
	assert.equal(refreshedAt, "2026-12-22T10:00:00Z");
	assert.deepEqual(
		accounts.map(({ name }) => name),
		["calm", "devin", "busy", "gone", "key"],
	);
	const [calm, devin, busy, gone, key] = accounts as [Account, Account, Account, Account, Account];
	assert.deepEqual(calm.models, [{ name: "Fable", percent: 9 }]);
	assert.deepEqual([devin.first?.percent, devin.overage], [3, 3.5]);
	assert.deepEqual([busy.first, busy.isDefault], [{ percent: 25, resetsAt: "2026-12-22T12:00:00Z" }, true]);
	assert.equal(gone.reason, "token_expired");
	assert.deepEqual([key.reason, spentPercent(key)], ["", 9.2], "an API key has no login to fail");
	assert.deepEqual([peakOf(accounts, "first"), peakOf(accounts, "week")], [25, 90]);
	assert.throws(() => accountsOf('{"schema":3,"profiles":[]}'), /update mcc/);
});

it("names the command that fixes a login, and none for what a login doesn't fix", () => {
	const command = (more: object, usage: object = {}) =>
		signInCommand(accountsOf(print(account("work", 1, more, usage))).accounts[0]!);
	const expired = { status: "unavailable", reason: "token_expired" };
	assert.equal(command({}, expired), "mcc login work");
	assert.equal(command({ is_default: true }, expired), "mcc login default");
	assert.equal(command({ provider: "devin" }, expired), "devin auth login");
	assert.equal(command({ login_warning: true }), "mcc login work");
	assert.equal(command({}, { status: "unavailable", reason: "rate_limited" }), undefined);
	assert.equal(command({}), undefined);
});

it("takes only a project's default for the folder's account", () => {
	assert.equal(hereOf("Here: `work` — the default for ~/x\n  more"), "work");
	assert.equal(hereOf("Here: `work` (Ann) — inherited from parent folder ~/x"), "work");
	assert.equal(hereOf("Here: `default` — no project default here or in a parent folder"), "");
	assert.equal(hereOf(""), "");
});

it("writes percents, times and bytes as mcc does", () => {
	const now = Date.parse("2026-12-22T10:00:00Z");
	const at = (minutes: number) => new Date(now + minutes * 60_000).toISOString();
	assert.deepEqual([79.4, 80, 94.6].map(percentText), ["79%", "80%!", "95%!!"]);
	assert.deepEqual(
		[at(-1), at(42), at(185), at(5 * 1440 + 180), ""].map((iso) => until(iso, now)),
		["now", "42m", "3h05", "5d3h", ""],
	);
	assert.deepEqual(
		[at(0), at(-7), at(-200), at(-3000), ""].map((iso) => since(iso, now)),
		["now", "7m", "3h", "2d", ""],
	);
	assert.deepEqual(
		[512, 40 * 1024, 1.2 * 1024 ** 2].map((bytes) => bytesText(bytes)),
		["512 B", "40 KB", "1.2 MB"],
	);
	assert.equal(amountText({ used: 512 * 1024 ** 2, total: 32 * 1024 ** 3 }), "0.5/32.0 GB");
});

/** mcc answering `answers` by its arguments, and what it was asked. */
function standIn(answers: Record<string, Partial<Ran> | "missing" | "timeout">) {
	const asked: string[] = [];
	const reader = mcc(async (args, { cwd }) => {
		asked.push([...args, ...(cwd === undefined ? [] : [`in ${cwd}`])].join(" "));
		const answer = answers[args.join(" ")] ?? { code: 1 };
		return typeof answer === "string" ? answer : { code: 0, stdout: "", stderr: "", ...answer };
	});
	return { reader, asked, answers };
}

it("asks mcc once for pages asking together, and looks accounts up only when told to", async () => {
	const { reader, asked } = standIn({
		"usage --json-v2": { stdout: print(account("a", 1)) },
		here: { stdout: "Here: `a` — the default for /x" },
	});
	const [one, two] = await Promise.all([reader.read(), reader.read()]);
	assert.equal(one, two);
	assert.equal(await reader.here("/x"), "a");
	assert.deepEqual(asked, ["usage --json-v2", "here in /x"]);
});

it("keeps what only a live lookup finds: a failed account, and a login's end", async () => {
	const ends = new Date(Date.now() + 86_400_000).toISOString();
	const { reader, asked } = standIn({
		"usage --json-v2": { stdout: print(account("a", 1), account("b", 2)) },
		"usage --all --json-v2": {
			code: 1,
			stdout: print(
				account("a", null, {}, { status: "unavailable", reason: "rate_limited" }),
				account("b", 2, { login_expires_at: ends }),
			),
		},
	});
	const [first, again] = await Promise.all([reader.refresh(), reader.refresh()]);
	assert.equal(first, again);
	assert.equal(asked.filter((args) => args.includes("--all")).length, 1, "one lookup at a time");
	const { accounts } = await reader.read();
	assert.deepEqual(
		accounts.map(({ name, week, reason, loginEndsAt }) => [name, week?.percent, reason, loginEndsAt]),
		[
			["a", 1, "rate_limited", ""],
			["b", 2, "", ends],
		],
	);
});

it("forgets a failure once mcc has newer numbers", async () => {
	const at = (seconds: number) => new Date(Date.now() + seconds * 1_000).toISOString();
	const failed = { status: "unavailable", reason: "token_expired" };
	const reasonAfter = async (updated: string, refreshed: string, more: object = {}) => {
		const { reader } = standIn({
			"usage --json-v2": {
				stdout: JSON.stringify({
					schema: 2,
					refreshed_at: refreshed,
					profiles: [account("a", 1, {}, { updated_at: updated, ...more })],
				}),
			},
			"usage --all --json-v2": { code: 1, stdout: print(account("a", null, {}, failed)) },
		});
		return (await reader.refresh()).accounts[0]?.reason;
	};
	assert.equal(await reasonAfter(at(-60), at(-1)), "token_expired", "the numbers from before the lookup");
	assert.equal(await reasonAfter(at(60), at(-1)), "", "the status line saved newer ones");
	assert.equal(await reasonAfter(at(-60), at(60)), "", "mcc usage --all ran in a terminal");
	assert.equal(await reasonAfter(at(60), at(60), { status: "unavailable", reason: "network" }), "network");
});

it("says why mcc can't be read", async () => {
	const read = async (answer: Partial<Ran> | "missing" | "timeout") =>
		(await standIn({ "usage --json-v2": answer }).reader.read()) as { missing: boolean; problem: string };
	assert.equal((await read("missing")).missing, true);
	assert.match((await read("timeout")).problem, /too long/);
	const failed = await read({ code: 2, stderr: "⚠ a notice\nerror: no such option --json-v2\n" });
	assert.deepEqual([failed.missing, failed.problem], [false, "error: no such option --json-v2"]);
	await assert.rejects(standIn({ "usage --all --json-v2": "timeout" }).reader.refresh(), /too long/);
});
