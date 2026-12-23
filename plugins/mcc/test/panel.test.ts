// On a real server with a stand-in for mcc on the PATH: who is answered, and (when browser tests are asked for) the
// accounts in the sidebar and the panel, wide and on a phone.
import assert from "node:assert/strict";
import {
	chmodSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	realpathSync,
	renameSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { afterEach, beforeEach, it, mock } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, type FolderPath, until } from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { makeWorkspace, OneThing, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	BROWSER_SKIP,
	ids,
	owner as machineOwner,
	type OpenedPage,
	openPage,
	type PagePerson,
	person,
	type TestServer,
	testServer,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import { MccUsage } from "../contract.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

const MCC = `#!/bin/sh
here="$(dirname "$0")"
echo "$PWD|$*" >> "$here/asked"
case "$*" in
	"usage --json-v2") cat "$here/usage.json" ;;
	"usage --all --json-v2") cp "$here/live.json" "$here/usage.json"; cat "$here/live.json" ;;
	here) echo "Here: \\\`work\\\` — inherited from parent folder ~" ;;
	*) exit 1 ;;
esac
`;

const inHours = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();
const usage = (five: number, week: number, more: object = {}) => ({
	status: "ok",
	five_hour: { percent: five, resets_at: inHours(1.5) },
	weekly: { percent: week, resets_at: inHours(50) },
	updated_at: inHours(-0.1),
	extras: { updated_at: inHours(-0.1), models: [{ model: "Fable", percent: five / 2 }] },
	...more,
});
const printed = (work: number) => ({
	schema: 2,
	refreshed_at: inHours(-0.1),
	profiles: [
		{
			name: "default",
			is_default: true,
			usage: usage(5, 17),
			last_activity: inHours(-3),
			login_expires_at: inHours(300),
		},
		{
			name: "work",
			usage: usage(work, 84, {
				extras: { updated_at: inHours(-3.1), models: [{ model: "Fable", percent: work / 2 }] },
			}),
			last_activity: inHours(-0.2),
		},
		{ name: "old", usage: { status: "unavailable", reason: "token_expired" } },
		{
			name: "devin",
			provider: "devin",
			usage: {
				status: "ok",
				daily: { percent: 3, resets_at: inHours(9) },
				weekly: { percent: 54 },
				overage_usd: 3.5,
			},
		},
		{ name: "api", auth: "api_key", usage: { status: "no_data", est_cost_usd: 4.6, budget_usd: 50 } },
	],
});

let root: string;
let folder: FolderPath;
let bin: string;
let t: TestServer | undefined;
let page: OpenedPage | undefined;
const { PATH, MCC_BIN } = process.env;

beforeEach(() => {
	root = realpathSync(mkdtempSync(join(tmpdir(), "mcc-panel-")));
	folder = ids.folder(join(root, "app"));
	bin = join(root, "bin");
	mkdirSync(folder);
	mkdirSync(bin);
	writeFileSync(join(bin, "mcc"), MCC);
	chmodSync(join(bin, "mcc"), 0o755);
	writeFileSync(join(bin, "usage.json"), JSON.stringify(printed(25)));
	writeFileSync(join(bin, "live.json"), JSON.stringify(printed(97)));
	process.env.PATH = `${bin}${delimiter}${PATH}`;
	delete process.env.MCC_BIN;
	const real = globalThis.fetch;
	mock.method(globalThis, "fetch", (input: string | URL | Request, init?: RequestInit) => {
		const url = new URL(input instanceof Request ? input.url : input);
		if (url.host !== "status.claude.com") return real(input, init);
		return Promise.resolve(Response.json({ components: [{ name: "Claude Code", status: "operational" }] }));
	});
});
afterEach(async () => {
	await page?.close(context);
	await t?.close(context);
	page = undefined;
	t = undefined;
	mock.restoreAll();
	process.env.PATH = PATH;
	if (MCC_BIN !== undefined) process.env.MCC_BIN = MCC_BIN;
	rmSync(root, { recursive: true, force: true });
});

const asked = () => readFileSync(join(bin, "asked"), "utf8").trim().split("\n");

/** This device, and the address of a session of `owner`'s working in `folder`. */
async function setUp(on: TestServer, owner: PagePerson): Promise<{ machine: MachineId; path: string }> {
	return on.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const pi = await things.pi({}, ctx);
		const by = { kind: "person", person: owner.person } as const;
		const made = await makeWorkspace(things, Project, { workspace: pi, name: "Work", input: { folder }, by }, ctx);
		const project = made.workspace;
		const session = await makeWorkspace(
			things,
			SessionWorkspace,
			{ workspace: project, name: "Try", input: {}, by },
			ctx,
		);
		const device = await ctx.get(OneThing, { kind: ThisDevice.name });
		const machine = await until(device.thing, (id) => id !== null, within("this device", ctx));
		return { machine: machine as MachineId, path: `/w/${pi}/${project}/${session.workspace}?app=pi.coding.app` };
	}, context);
}

it("answers the owner, and nobody else", async () => {
	t = await testServer({ plugins: [ROOT] }, context);
	const owner = await machineOwner(t, context);
	const { machine } = await setUp(t, owner);
	await (await t.client(owner, context)).root(async (ctx) => {
		const server = await ctx.get(MccUsage, {});
		const read = await server.read({}, ctx);
		assert.deepEqual(
			read.accounts.map(({ name }) => name),
			["default", "devin", "work", "old", "api"],
		);
		assert.equal(await server.here({ machine, folder }, ctx), "work");
		assert.equal(asked().at(-1), `${folder}|here`);
		assert.equal(await server.here({ machine: ids.thing("other", ThisDevice) as MachineId, folder }, ctx), "");
		assert.equal(await server.status({}, ctx), "operational");
		assert.ok(!asked().some((line) => line.includes("--all")), "no account is looked up unasked");
		const live = await server.refresh({}, ctx);
		assert.equal(live.accounts.find(({ name }) => name === "work")?.first?.percent, 97);
	}, context);
	const admin = await person(t, { name: "Bo" }, context);
	await assert.rejects(
		(await t.client(admin, context)).root(async (ctx) => (await ctx.get(MccUsage, {})).read({}, ctx), context),
	);
});

/** The page puts the focus in the message box once it is there, which closes a menu opened before. */
const WRITING = `document.activeElement?.matches('[role="textbox"]')`;
const there = (selector: string) => `document.querySelector(${JSON.stringify(selector)}) !== null`;
const says = (selector: string, text: string) =>
	`document.querySelector(${JSON.stringify(selector)})?.textContent.includes(${JSON.stringify(text)})`;

/**
 * What `selector` finds whose focus ring, 3 pixels wide, something around it cuts off: its name, and where. None found
 * is an error.
 */
const cutRings = (selector: string) =>
	`(() => {
		const all = document.querySelectorAll(${JSON.stringify(selector)});
		if (all.length === 0) throw new Error("no buttons");
		const cut = [];
		for (const it of all) {
			const { left, right, top, bottom } = it.getBoundingClientRect();
			const name = it.getAttribute("aria-label") ?? it.textContent;
			for (let around = it.parentElement; around !== null; around = around.parentElement) {
				const { overflowX, overflowY } = getComputedStyle(around);
				const box = around.getBoundingClientRect();
				const [x, y] = [box.left + around.clientLeft, box.top + around.clientTop];
				if (overflowX !== "visible" && left - 3 < x) cut.push(name + " left");
				if (overflowX !== "visible" && right + 3 > x + around.clientWidth) cut.push(name + " right");
				if (overflowY !== "visible" && top - 3 < y) cut.push(name + " top");
				if (overflowY !== "visible" && bottom + 3 > y + around.clientHeight) cut.push(name + " bottom");
			}
		}
		return cut;
	})()`;
/** What `selector` finds that is lower than a finger needs, 44 pixels: its name and height. None found is an error. */
const lowButtons = (selector: string) =>
	`(() => {
		const all = [...document.querySelectorAll(${JSON.stringify(selector)})];
		if (all.length === 0) throw new Error("no buttons");
		return all.map((it) => [it.getAttribute("aria-label") ?? it.textContent, it.getBoundingClientRect().height])
			.filter(([, height]) => height < 44);
	})()`;

/**
 * The accounts' cells `selector` finds that can't be read whole: not drawn, or past an edge of the panel. Each as
 * `account: text`. None found is an error.
 */
const unseen = (selector: string) =>
	`(() => {
		const all = [...document.querySelectorAll(${JSON.stringify(selector)})];
		if (all.length === 0) throw new Error("no cells");
		const pane = document.querySelector("[data-mcc]");
		const start = pane.getBoundingClientRect().left + pane.clientLeft;
		return all.filter((it) => {
			const { left, right, width } = it.getBoundingClientRect();
			return width === 0 || left < start || right > start + pane.clientWidth || it.scrollWidth > it.clientWidth;
		}).map((it) => it.parentElement.dataset.mccAccount + ": " + it.textContent);
	})()`;

/** The type of every text shown in what `selector` finds, each once: its size and family. Code keeps its own. */
const typeOf = (selector: string) =>
	`(() => {
		const types = new Set();
		for (const root of document.querySelectorAll(${JSON.stringify(selector)}))
			for (const it of [root, ...root.querySelectorAll("*")]) {
				const words = [...it.childNodes].some((node) => node.nodeType === 3 && node.data.trim() !== "");
				if (!words || it.closest("code") || it.getBoundingClientRect().width < 2) continue;
				const { fontSize, fontFamily } = getComputedStyle(it);
				types.add([fontSize, fontFamily].join(" "));
			}
		return [...types];
	})()`;

it("shows the accounts in the sidebar and in the panel", { skip: BROWSER_SKIP }, async () => {
	page = await openPage(
		{ plugins: [ROOT], as: machineOwner, viewport: { width: 1360, height: 900, phone: false } },
		context,
	);
	const { browser, server } = page;
	const picture = (name: string) => browser.screenshot(join(process.env.SHOTS ?? root, `mcc-${name}.png`));
	const { path } = await setUp(server, page.as);
	await page.open(path);

	// `N name 5h% left week% left`, in the sidebar, with ► at the account of the open session's folder.
	const side = (name: string) => `[data-mcc-sidebar] [data-mcc-account="${name}"]`;
	const pane = (name: string) => `[data-mcc] [data-mcc-account="${name}"]`;
	const line = (row: string) =>
		browser.evaluate<string>(
			`[...document.querySelector(${JSON.stringify(row)}).children].map((cell) => cell.textContent.trim()).join("|")`,
		);
	await browser.wait(there(`${side("work")} [data-mcc-here]`));
	assert.match(await line(side("work")), /^►3\|work\|25%\|1h\d\d\|84%!\|2d\dh$/);
	assert.match(await line(side("devin")), /^2\|devin\|1d 3%\|\dh\d\d\|54%\|$/);
	assert.equal(await line(side("api")), "5|api|est. $4.60 9%");
	assert.equal(await browser.evaluate(there(`${side("default")} [data-mcc-here]`)), false);
	await browser.wait(there(`${side("old")} [aria-label^="Needs a look"]`));
	await browser.wait(there('[data-mcc-sidebar] [data-mcc-status="operational"]'));
	await browser.wait(
		`/^cpu .+mem .+disk .+net .+io ●$/.test(document.querySelector("[data-mcc-sidebar] [data-mcc-load]")?.textContent)`,
	);
	// Days, hours and minutes each in a color of its own, on a dark page too.
	for (const scheme of ["light", "dark"]) {
		await browser.evaluate(`document.documentElement.dataset.colorScheme = "${scheme}"`);
		const colors = await browser.evaluate<string[]>(
			`["days", "hours", "minutes"].map((unit) => getComputedStyle(document.querySelector('[data-mcc-sidebar] [data-unit="' + unit + '"]')).color)`,
		);
		assert.equal(new Set(colors).size, 3, `${scheme}: ${colors.join(", ")}`);
		if (scheme === "dark") await picture("dark");
	}
	await browser.evaluate(`delete document.documentElement.dataset.colorScheme`);
	// What the default account's color says, in words.
	await browser.wait(says(`${side("default")} [data-mcc-default]`, "mcc's default account"));
	const fits = (selector: string) =>
		`(({ scrollWidth, clientWidth }) => scrollWidth <= clientWidth)(document.querySelector(${JSON.stringify(selector)}))`;
	assert.equal(await browser.evaluate(fits("[data-mcc-sidebar]")), true);

	await browser.wait(WRITING);
	await browser.click("[data-coding-add]");
	const entry = '[data-coding-add-item="luongnv89.mcc.pane"]';
	await browser.wait(there(entry));
	await browser.settled(entry);
	await browser.click(entry);
	await browser.wait(there(`${pane("work")} [data-mcc-here]`));
	await browser.wait(there('[data-mcc] [data-mcc-status="operational"]'));
	await browser.wait(there("[data-mcc] [data-mcc-load]"));
	await browser.wait(says('[data-mcc-trouble="old"]', "mcc login old"));
	// Where it has the room, the panel adds a model's own limit and the age of old numbers.
	assert.match(await line(pane("work")), /^►3\|work\|25%\|1h\d\d\|84%!\|2d\dh\|Fable 13% \(3h old\)\|$/);
	assert.equal(await browser.evaluate(says(pane("default"), "old)")), false);
	await browser.wait(says(pane("api"), "est. $4.60 of $50.00 9%"));
	await browser.wait(there("[data-composer-field]"));
	// All of it in the type of the sessions above it in the sidebar, and of the tabs above the panel.
	const session = await browser.evaluate<string[]>(typeOf('[data-coding-rail] a[aria-current="page"]'));
	assert.equal(session.length, 1);
	assert.deepEqual(await browser.evaluate(typeOf("[data-mcc-sidebar]")), session);
	assert.deepEqual(await browser.evaluate(typeOf("[data-mcc], [data-pane-tab]")), session);
	assert.deepEqual(await browser.evaluate(cutRings("[data-mcc] button, [data-mcc-sidebar] button")), []);
	await picture("panel");

	await browser.click("[data-mcc-details]");
	await browser.wait(there('[data-mcc-table="details"]'));
	await browser.wait(says('[data-mcc-table="details"] [data-mcc-account="devin"]', "daily "));
	await browser.wait(says('[data-mcc-load="details"]', "GB"));
	await browser.wait(says('[data-mcc-table="details"] [data-mcc-account="work"]', "13% (3h old)"));
	assert.deepEqual(await browser.evaluate(typeOf("[data-mcc]")), session);
	// Every account's reset times too, beside the chat as in a panel with room for a table.
	const cells = '[data-mcc-table="details"] tbody :is(th, td)';
	assert.deepEqual(await browser.evaluate(unseen(cells)), []);
	// There each figure stands after its label, which no column's head gives.
	const labels = (name: string) =>
		browser.evaluate<string[]>(
			`[...document.querySelectorAll('[data-mcc-table="details"] [data-mcc-account="${name}"] td')].map((cell) => getComputedStyle(cell, "::before").content)`,
		);
	const shared = ["Fable", "Last used", "Login ends", "Numbers from"];
	const written = (...all: string[]) => all.map((label) => `"${label} "`);
	assert.deepEqual(await labels("work"), written(...shared, "5 hours reset", "Week resets"));
	assert.deepEqual(await labels("devin"), written(...shared, "Resets", "Week resets"));
	await picture("details");
	await browser.size({ width: 2400, height: 900, phone: false });
	await browser.wait(`document.querySelector('[data-mcc-table="details"] thead').getClientRects().length > 0`);
	assert.deepEqual(await browser.evaluate(unseen(cells)), []);
	await picture("details-wide");
	await browser.size({ width: 1360, height: 900, phone: false });
	await browser.click("[data-mcc-details]");
	await browser.click("[data-mcc] [data-mcc-refresh]");
	await browser.wait(says(pane("work"), "97%!!"));
	await browser.wait(says(side("work"), "97%!!"));

	await browser.click("[data-mcc-fold]");
	await browser.wait(`!(${there("[data-mcc-sidebar] [data-mcc-account]")})`);
	await browser.wait(says("[data-mcc-sidebar]", "5h 97%!! · wk 84%!"));
	assert.deepEqual(await browser.evaluate(typeOf("[data-mcc-sidebar]")), session);
	await picture("folded");
	await browser.click("[data-mcc-fold]");
	await browser.wait(there("[data-mcc-sidebar] [data-mcc-account]"));

	// A lookup that fails says so in the sidebar too, until one succeeds.
	renameSync(join(bin, "live.json"), join(bin, "away.json"));
	await browser.click("[data-mcc-sidebar] [data-mcc-refresh]");
	await browser.wait(says("[data-mcc-sidebar]", "The lookup failed"));
	await picture("failed");
	renameSync(join(bin, "away.json"), join(bin, "live.json"));
	await browser.click("[data-mcc-sidebar] [data-mcc-refresh]");
	await browser.wait(`!(${says("[data-mcc-sidebar]", "The lookup failed")})`);

	await browser.size({ width: 390, height: 844, phone: true });
	await browser.wait(there(pane("work")));
	await browser.wait(`document.documentElement.scrollWidth <= innerWidth`);
	await browser.wait(fits("[data-mcc]"));
	assert.deepEqual(await browser.evaluate(cutRings("[data-mcc] button")), []);
	assert.deepEqual(await browser.evaluate(lowButtons("[data-mcc] button")), []);
	await picture("phone");
	// The panel drawn for a phone starts without the details.
	await browser.click("[data-mcc-details]");
	await browser.wait(there(cells));
	assert.deepEqual(await browser.evaluate(unseen(cells)), []);
	await browser.wait(fits("[data-mcc]"));
	await picture("details-phone");
	assert.deepEqual(browser.errors, []);
});

it("is open or closed in every session at once", { skip: BROWSER_SKIP }, async () => {
	page = await openPage(
		{ plugins: [ROOT], as: machineOwner, viewport: { width: 1360, height: 900, phone: false } },
		context,
	);
	const { browser, server } = page;
	// Each in a project of its own.
	const { path: first } = await setUp(server, page.as);
	const { path: second } = await setUp(server, page.as);
	const view = '[data-coding-view="side:luongnv89.mcc.pane"]';
	await page.open(first);
	await browser.wait(WRITING);
	assert.equal(await browser.evaluate(there(view)), false, "nothing opens by itself");
	await browser.click("[data-coding-add]");
	const entry = '[data-coding-add-item="luongnv89.mcc.pane"]';
	await browser.wait(there(entry));
	await browser.settled(entry);
	await browser.click(entry);
	await browser.wait(there(`${view} [data-mcc-account="work"]`));

	await page.open(second);
	await browser.wait(there(`${view} [data-mcc-account="work"]`));
	assert.equal(await browser.evaluate(`location.pathname.includes("~side")`), false, "the focus stays on the chat");
	await browser.click('[data-pane-close="side:luongnv89.mcc.pane"]');
	await browser.wait(`!(${there(view)})`);

	await page.open(first);
	await browser.wait(there("[data-composer-field]"));
	await browser.wait(`!(${there(view)})`);
	assert.equal(await browser.evaluate(there("[data-mcc-sidebar] [data-mcc-account]")), true, "the sidebar keeps them");
	assert.deepEqual(browser.errors, []);
});

it("leaves the sidebar as it is without mcc", { skip: BROWSER_SKIP }, async () => {
	process.env.MCC_BIN = join(bin, "none");
	page = await openPage(
		{ plugins: [ROOT], as: machineOwner, viewport: { width: 1360, height: 900, phone: false } },
		context,
	);
	const { browser, server } = page;
	const { path } = await setUp(server, page.as);
	await page.open(path);
	await browser.wait(WRITING);
	await browser.click("[data-coding-add]");
	const entry = '[data-coding-add-item="luongnv89.mcc.pane"]';
	await browser.wait(there(entry));
	await browser.settled(entry);
	await browser.click(entry);
	await browser.wait(says("[data-mcc]", "mcc isn't installed"));
	assert.equal(await browser.evaluate(there("[data-mcc-sidebar]")), false);
	delete process.env.MCC_BIN;
});
