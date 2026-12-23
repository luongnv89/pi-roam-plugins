// On a real server with a session in a project: what each caller is answered, and (when browser tests are
// asked for: PI_ROAM_BROWSER_TESTS=1 with CHROMIUM_BIN) the line drawn in the coding app, wide, narrow and turned off.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import os, { hostname, tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type FolderPath,
	type PiRoamPrincipal,
	type SessionId,
	sessionOf,
	until,
} from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { MyPreferences } from "@earendil-works/pi-roam/v1/preferences";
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
	TEST_MODEL_PROVIDER,
	type TestServer,
	testModelProvider,
	testServer,
	thingsStore,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import { Status } from "../contract.ts";
import { hostName } from "../machine.ts";
import { ShownPreference } from "../preference.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

const plugins = [TEST_MODEL_PROVIDER, ROOT];

let root: string;

let folder: FolderPath;
let t: TestServer | undefined;
let page: OpenedPage | undefined;

beforeEach(() => {
	root = realpathSync(mkdtempSync(join(tmpdir(), "statusline-")));
	folder = ids.folder(join(root, "my-project"));
	mkdirSync(folder);
});
afterEach(async () => {
	await page?.close(context);
	await t?.close(context);
	page = undefined;
	t = undefined;
	rmSync(root, { recursive: true, force: true });
});

/** A session of `owner`'s in a project working in `folder`, its model saying `answer`; its id and this device's. */
async function startSession(
	on: TestServer,
	owner: PagePerson,
	answer = "Hello.",
): Promise<{ session: SessionId; machine: MachineId; path: string }> {
	const asServer = <T>(fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>) => on.host.root(fn, context);
	const by = { kind: "person", person: owner.person } as const;
	const project = await asServer(async (ctx) => {
		const things = await ctx.get(Things, {});
		const pi = await things.pi({}, ctx);
		return (await makeWorkspace(things, Project, { workspace: pi, name: "Work", input: { folder }, by }, ctx))
			.workspace;
	});
	const provider = await testModelProvider(on, { workspace: project, by: owner, script: [answer] }, context);
	const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
	return asServer(async (ctx) => {
		const things = await ctx.get(Things, {});
		const made = await makeWorkspace(
			things,
			SessionWorkspace,
			{ workspace: project, name: "Try", input: { model }, by },
			ctx,
		);
		const device = await ctx.get(OneThing, { kind: ThisDevice.name });
		const machine = await until(device.thing, (id) => id !== null, within("this device", ctx));
		const pi = await things.pi({}, ctx);
		return {
			session: sessionOf(made.workspace),
			machine: machine as MachineId,
			path: `/w/${pi}/${project}/${made.workspace}?app=pi.coding.app`,
		};
	});
}

it("answers the load to who may use the machine, nothing to a stranger", async () => {
	t = await testServer({ plugins }, context);
	const owner = await machineOwner(t, context);
	const { session, machine } = await startSession(t, owner);
	await (await t.client(owner, context)).root(async (ctx) => {
		const status = await ctx.get(Status, { session });
		const load = await status.system({ machine }, ctx);
		assert.ok(load !== null && load.memory > 0 && load.memory <= 100 && load.cpu !== undefined);
	}, context);
	const stranger = await person(t, { name: "Bo" }, context);
	await assert.rejects(
		(await t.client(stranger, context)).root(async (ctx) => {
			const status = await ctx.get(Status, { session });
			await status.system({ machine }, ctx);
		}, context),
	);
});

it("answers the host name to who may use the machine only", async () => {
	t = await testServer({ plugins }, context);
	const owner = await machineOwner(t, context);
	const { session, machine } = await startSession(t, owner);
	const asked = async (who: PagePerson) =>
		(await t!.client(who, context)).root(async (ctx) => {
			const status = await ctx.get(Status, { session });
			return { hostname: await status.hostname({ machine }, ctx), load: await status.system({ machine }, ctx) };
		}, context);
	assert.equal((await asked(owner)).hostname, hostName(hostname()));
	// Present in the session, but only Editors use its machine.
	const viewer = await person(t, { name: "Cy", in: [session], role: "viewer" }, context);
	assert.deepEqual(await asked(viewer), { hostname: null, load: null });
	const stranger = await person(t, { name: "Bo" }, context);
	await assert.rejects(
		(await t.client(stranger, context)).root(async (ctx) => {
			const status = await ctx.get(Status, { session });
			await status.hostname({ machine }, ctx);
		}, context),
	);
});

/** The type of every text shown in what `selector` finds, each once: its size, weight and family. Code keeps its own. */
const typeOf = (selector: string) =>
	`(() => {
		const types = new Set();
		for (const root of document.querySelectorAll(${JSON.stringify(selector)}))
			for (const it of [root, ...root.querySelectorAll("*")]) {
				const words = [...it.childNodes].some((node) => node.nodeType === 3 && node.data.trim() !== "");
				if (!words || it.closest("code") || it.getBoundingClientRect().width < 2) continue;
				const { fontSize, fontWeight, fontFamily } = getComputedStyle(it);
				types.add([fontSize, fontWeight, fontFamily].join(" "));
			}
		return [...types];
	})()`;

it("draws the line in a session", { skip: BROWSER_SKIP }, async () => {
	page = await openPage({ plugins, as: machineOwner, viewport: { width: 1280, height: 900, phone: false } }, context);
	const { browser, server } = page;
	const { path } = await startSession(server, page.as);
	await page.open(path);
	const has = (name: string, text: string) =>
		browser.wait(
			`document.querySelector('[data-statusline-figure="${name}"]')?.textContent.includes(${JSON.stringify(text)})`,
		);
	await has("system", "MEM");
	await has("speed", "-- tps");
	await browser.type("[data-composer-field] [contenteditable], [data-composer-field] textarea", "Hi");
	await browser.enter();
	await browser.wait(`document.body.textContent.includes("Hello.")`);
	await has("context", "Plan");
	// One type for the whole row, the model's name and Pi Roam's own figures too, and for the line under it.
	await browser.wait(`document.querySelector("[data-composer-figures]").textContent.includes("$")`);
	await browser.wait(`document.querySelector("[data-statusline-where-part=folder]")`);
	const picker = await browser.evaluate<string[]>(typeOf("[data-composer-footer] [data-providers-name]"));
	assert.equal(picker.length, 1);
	assert.deepEqual(await browser.evaluate(typeOf("[data-composer-footer], [data-statusline-where]")), picker);
	// As long as names and figures get: still one line, the figures between the pickers and Pi Roam's own.
	await browser.evaluate(`(() => {
		const row = document.querySelector("[data-composer-footer]");
		const set = (from, text) => {
			const walk = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
			while (walk.nextNode()) if (walk.currentNode.data === from) walk.currentNode.data = text;
		};
		set("faux-1", "Claude Opus 5.6 medium");
		set("$0.00", "$13.35");
	})()`);
	assert.equal(
		await browser.evaluate(`(() => {
			const row = document.querySelector("[data-composer-footer]");
			const box = (selector) => row.querySelector(selector).getBoundingClientRect();
			const [ours, theirs] = [box("[data-statusline]"), box("[data-composer-figures]")];
			return ours.right <= theirs.left && Math.abs(ours.bottom - theirs.bottom) < 8 && row.scrollWidth <= row.clientWidth;
		})()`),
		true,
	);
	await browser.screenshot(join(process.env.SHOTS ?? root, "wide.png"));
	await browser.size({ width: 390, height: 844, phone: true });
	await browser.wait(`document.documentElement.scrollWidth <= innerWidth`);
	assert.deepEqual(await browser.evaluate(typeOf("[data-composer-footer], [data-statusline-where]")), picker);
	await browser.wait(
		`document.querySelector("[data-statusline]").getBoundingClientRect().top >= document.querySelector("[data-composer-figures]").getBoundingClientRect().bottom - 4`,
	);
	await browser.screenshot(join(process.env.SHOTS ?? root, "phone.png"));
});

/**
 * What a page runs before its own scripts: every machine name the line shows is kept, in order, in `machineNames` ("" for
 * the line without one). With `localStorage.asks` the page's calls about a machine (its host name, its load) don't go
 * out: "held" until `releaseAsks()`, the line's own wait never ending meanwhile, however slow the test's machine; "lost"
 * for good. They are told by the link's frames: a call's first byte, its kind, is 3, and the machine is in its arguments.
 * "listed" holds the page's hold of the machines (kind 1) instead; "hidden" holds nothing, in a page that isn't shown.
 */
const WATCH = `(() => {
	const names = (window.machineNames = []);
	new MutationObserver(() => {
		const line = document.querySelector("[data-statusline-where]");
		if (line === null) return;
		const name = line.querySelector('[data-statusline-where-part="machine"]')?.textContent ?? "";
		if (name !== names.at(-1)) names.push(name);
	}).observe(document, { subtree: true, childList: true, characterData: true });
	const asks = localStorage.getItem("asks");
	if (asks === null) return;
	if (asks === "hidden") return void Object.defineProperty(document, "hidden", { get: () => true });
	const [kind, about] = asks === "listed" ? [1, "pi.environments.machines"] : [3, '"machine"'];
	let held = [];
	const send = WebSocket.prototype.send;
	WebSocket.prototype.send = function (data) {
		const bytes = ArrayBuffer.isView(data) ? data : new Uint8Array(data);
		const ask = (bytes[0] & 31) === kind && new TextDecoder().decode(bytes).includes(about);
		if (ask && held !== undefined) held.push(() => send.call(this, data));
		else send.call(this, data);
	};
	window.releaseAsks = () => {
		const go = held;
		held = undefined;
		for (const each of go) each();
	};
	const timer = window.setTimeout;
	if (asks === "held") window.setTimeout = (run, ms, ...rest) => timer(run, ms === 3000 ? 1e9 : ms, ...rest);
})()`;

const HOSTNAME = hostName(hostname());
const machineNames = () => page!.browser.evaluate<string[]>("window.machineNames");
const machineNamed = (name: string) =>
	page!.browser.wait(
		`document.querySelector('[data-statusline-where-part="machine"]')?.textContent === ${JSON.stringify(name)}`,
	);

it("shows the host name first, the device's own name only without one", { skip: BROWSER_SKIP }, async (test) => {
	page = await openPage({ plugins, as: machineOwner, viewport: { width: 1280, height: 900, phone: false } }, context);
	const { browser, server } = page;
	const { path } = await startSession(server, page.as);
	await browser.call("Page.addScriptToEvaluateOnNewDocument", { source: WATCH });
	// While the answer is out: an empty line, as tall as the one to come.
	await browser.evaluate(`localStorage.setItem("asks", "held")`);
	await page.open(path);
	await browser.wait(`document.querySelector("[data-composer-figures]")?.textContent.includes("$")`);
	assert.deepEqual(await machineNames(), []);
	await browser.wait(`document.querySelector("[data-statusline-where-pending]")`);
	const { height } = await browser.box("[data-statusline-where-pending]");
	await browser.evaluate("window.releaseAsks()");
	await machineNamed(HOSTNAME);
	assert.deepEqual(await machineNames(), [HOSTNAME]);
	assert.equal((await browser.box("[data-statusline-where]")).height, height);
	// An answer that never comes: the line waits for it, but not for good.
	await browser.evaluate(`localStorage.setItem("asks", "lost")`);
	await page.open(path);
	await machineNamed("This device");
	// An ask that fails (the server runs in this process): said at once, the wait never ending here.
	await browser.evaluate(`localStorage.setItem("asks", "held")`);
	await page.open(path);
	await browser.wait(`document.querySelector("[data-statusline-where-pending]")`);
	const failing = test.mock.method(os, "hostname", () => {
		throw new Error("no host name");
	});
	await browser.evaluate("window.releaseAsks()");
	await machineNamed("This device");
	assert.ok(failing.mock.callCount() > 0);
	failing.mock.restore();
	// Machines that load only after the line stopped waiting for them: their name still comes first.
	await browser.evaluate(`localStorage.setItem("asks", "listed")`);
	await page.open(path);
	await browser.wait(`document.querySelector('[data-statusline-where-part="project"]')`);
	assert.deepEqual(await machineNames(), [""]);
	await browser.evaluate("window.releaseAsks()");
	await machineNamed(HOSTNAME);
	assert.deepEqual(await machineNames(), ["", HOSTNAME]);
	// A page opened in the background asks too, so the name is there once it is shown.
	await browser.evaluate(`localStorage.setItem("asks", "hidden")`);
	await page.open(path);
	await machineNamed(HOSTNAME);
	assert.deepEqual(await machineNames(), [HOSTNAME]);
});

it("shows the whole path of a cut folder at a tap or a key", { skip: BROWSER_SKIP }, async () => {
	page = await openPage({ plugins, as: machineOwner, viewport: { width: 390, height: 844, phone: true } }, context);
	const { browser, server } = page;
	folder = ids.folder(join(root, "a-folder-with-a-long-name", "and-another-one-inside-it", "my-project"));
	mkdirSync(folder, { recursive: true });
	const { path } = await startSession(server, page.as);
	await page.open(path);
	const press = "[data-statusline-where-part=folder] button";
	await browser.wait(
		`(() => { const text = document.querySelector("${press} > *"); return text !== null && text.scrollWidth > text.clientWidth; })()`,
	);
	// The target is taller than the text, and no other control's.
	const { x, y, width, height } = await browser.box(press);
	const hits = (at: number) =>
		browser.evaluate(`document.elementFromPoint(${x + width / 2}, ${at})?.closest("button")?.matches("${press}")`);
	assert.deepEqual([await hits(y - 3), await hits(y + height + 3)], [true, true]);
	const touchPoints = [{ x: x + width / 2, y: y + height / 2 }];
	await browser.call("Input.dispatchTouchEvent", { type: "touchStart", touchPoints });
	await browser.call("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
	const shown = "[data-statusline-where-path]";
	await browser.settled(shown);
	assert.equal(await browser.text(`${shown} bdi`), folder);
	// All of it, inside the screen.
	assert.equal(
		await browser.evaluate(`(() => {
			const popup = document.querySelector("${shown}");
			const box = popup.getBoundingClientRect();
			return box.left >= 0 && box.right <= innerWidth && box.top >= 0 && box.bottom <= innerHeight &&
				popup.scrollWidth <= popup.clientWidth && popup.scrollHeight <= popup.clientHeight;
		})()`),
		true,
	);
	await browser.screenshot(join(process.env.SHOTS ?? root, "where-path-phone.png"));
	// Escape closes it and leaves the focus on the folder, where Enter opens it again.
	await browser.escape();
	await browser.wait(`document.querySelector("${shown}") === null && document.activeElement?.matches("${press}")`);
	await browser.enter();
	await browser.settled(shown);
	assert.equal(await browser.text(`${shown} bdi`), folder);
});

it("says the machine, project and folder a session works in", { skip: BROWSER_SKIP }, async () => {
	page = await openPage({ plugins, as: machineOwner, viewport: { width: 1280, height: 900, phone: false } }, context);
	const { browser, server } = page;
	const { machine, path } = await startSession(server, page.as);
	await page.open(path);
	const part = (name: string) => `document.querySelector('[data-statusline-where-part="${name}"]')`;
	await browser.wait(`${part("machine")}?.textContent === ${JSON.stringify(hostName(hostname()))}`);
	await browser.wait(`${part("project")}?.textContent === "Work"`);
	await browser.wait(`${part("folder")}?.textContent.endsWith("my-project")`);
	const press = `${part("folder")}.querySelector("button")`;
	assert.equal(await browser.evaluate(`${press}.title`), `Folder: ${folder}`);
	// Assistive technology reads each part once, by what it is and its uncut value; the folder is a button.
	const spoken = (name: string) => browser.evaluate(`${part(name)}.matches("[role=img]") && ${part(name)}.ariaLabel`);
	assert.equal(await spoken("machine"), `Machine: ${hostName(hostname())}`);
	assert.equal(await spoken("project"), "Project: Work");
	assert.equal(await browser.evaluate(`${press}.ariaLabel`), `Folder: ${folder}`);
	await browser.screenshot(join(process.env.SHOTS ?? root, "where-wide.png"));
	await browser.click("[data-statusline-where-part=folder] button");
	await browser.settled("[data-statusline-where-path]");
	assert.equal(await browser.text("[data-statusline-where-path] bdi"), folder);
	await browser.screenshot(join(process.env.SHOTS ?? root, "where-path-wide.png"));
	await browser.escape();
	await browser.wait(`document.querySelector("[data-statusline-where-path]") === null`);
	await browser.size({ width: 390, height: 844, phone: true });
	// A path too long for a phone is cut in its own box, the project whole, the line inside the screen.
	await browser.wait(`(() => {
		const box = document.querySelector("[data-statusline-where]").getBoundingClientRect();
		const project = ${part("project")}.firstElementChild;
		const last = ${part("folder")}.getBoundingClientRect();
		return box.left >= 0 && last.right <= innerWidth && last.width > 40 && project.scrollWidth <= project.clientWidth && document.documentElement.scrollWidth <= innerWidth;
	})()`);
	await browser.screenshot(join(process.env.SHOTS ?? root, "where-phone.png"));
	// A device people gave a name shows it, not its host name.
	await (await thingsStore(server.host, context)).rename({ thing: machine, name: "Desk" }, context);
	await browser.wait(`${part("machine")}?.textContent === "Desk"`);
});

it("shows a folder below the home as ~/…, its whole path in the tooltip", { skip: BROWSER_SKIP }, async () => {
	page = await openPage({ plugins, as: machineOwner, viewport: { width: 1280, height: 900, phone: false } }, context);
	const { browser, server } = page;
	folder = ids.folder(join(server.home, "code", "my-project"));
	mkdirSync(folder, { recursive: true });
	const { path } = await startSession(server, page.as);
	await page.open(path);
	const part = `document.querySelector('[data-statusline-where-part="folder"]')`;
	await browser.wait(`${part}?.textContent === ${JSON.stringify(join("~", "code", "my-project"))}`);
	assert.equal(await browser.evaluate(`${part}.querySelector("button").title`), `Folder: ${folder}`);
});

it("shows the speed after an answer, and nothing once turned off", { skip: BROWSER_SKIP }, async () => {
	page = await openPage({ plugins, as: machineOwner, viewport: { width: 1280, height: 900, phone: false } }, context);
	const { browser, server } = page;
	// Long enough to take the test model some milliseconds: an answer of none has no speed.
	const { path } = await startSession(server, page.as, "word ".repeat(2_000));
	await page.open(path);
	await browser.wait(`document.querySelector("[data-statusline-figure=speed]")`);
	await browser.type("[data-composer-field] [contenteditable], [data-composer-field] textarea", "Hi");
	await browser.enter();
	await browser.wait(`/^\\d[\\d.]* tps$/.test(document.querySelector("[data-statusline-figure=speed]")?.textContent)`);
	const set = async (value: "on" | "off") =>
		(await server.client(page!.as, context)).root(async (ctx) => {
			const mine = await ctx.get(MyPreferences, { key: ShownPreference.name });
			await mine.set({ version: 1, value }, ctx);
		}, context);
	await set("off");
	await browser.wait(`document.querySelector("[data-statusline], [data-statusline-where]") === null`);
	assert.equal(await browser.evaluate(`document.querySelector("[data-composer-figures]") !== null`), true);
	await set("on");
	await browser.wait(`document.querySelector("[data-statusline]")`);
});
