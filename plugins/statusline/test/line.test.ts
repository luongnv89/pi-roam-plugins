// On a real server with a session in a project: what each caller is answered, and (when browser tests are
// asked for: PI_ROAM_BROWSER_TESTS=1 with CHROMIUM_BIN) the line drawn in the coding app, wide, narrow and turned off.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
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

it("says the machine, project and folder a session works in", { skip: BROWSER_SKIP }, async () => {
	page = await openPage({ plugins, as: machineOwner, viewport: { width: 1280, height: 900, phone: false } }, context);
	const { browser, server } = page;
	const { machine, path } = await startSession(server, page.as);
	await page.open(path);
	const part = (name: string) => `document.querySelector('[data-statusline-where-part="${name}"]')`;
	await browser.wait(`${part("machine")}?.textContent === ${JSON.stringify(hostName(hostname()))}`);
	await browser.wait(`${part("project")}?.textContent === "Work"`);
	await browser.wait(`${part("folder")}?.textContent.endsWith("my-project")`);
	assert.equal(await browser.evaluate(`${part("folder")}.title`), `Folder: ${folder}`);
	// Assistive technology reads each part once, by what it is and its uncut value.
	const spoken = (name: string) => browser.evaluate(`${part(name)}.matches("[role=img]") && ${part(name)}.ariaLabel`);
	assert.equal(await spoken("machine"), `Machine: ${hostName(hostname())}`);
	assert.equal(await spoken("project"), "Project: Work");
	assert.equal(await spoken("folder"), `Folder: ${folder}`);
	await browser.screenshot(join(process.env.SHOTS ?? root, "where-wide.png"));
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
