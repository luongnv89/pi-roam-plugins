// The page on a real Pi in a real browser (asked for: PI_ROAM_BROWSER_TESTS=1 with CHROMIUM_BIN): one press makes the
// link, an invite brings a guest in under a name of their own, a device is added apart from it, and Stop ends it all.
// Tailscale is a stand-in first in PATH, and its https address is answered by the test's own Pi: no real tailnet is
// read or changed.
import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { get } from "node:http";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { afterEach, beforeEach, it, mock } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, until } from "@earendil-works/pi-roam/v1";
import { makeWorkspace, OneThing, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { BROWSER_SKIP, Browser, type OpenedPage, openPage, owner, within } from "@earendil-works/pi-roam/v1/testing";
import { OwnServerKind } from "../contract.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const NAME = "my-mac.example.ts.net";
const DESKTOP = { width: 1100, height: 1150, phone: false } as const;
const PHONE = { width: 390, height: 1150, phone: true } as const;

/** Tailscale's commands the plugin uses, over a file with what is served. */
const TAILSCALE = `#!/bin/sh
state="$(dirname "$0")/served"
case "$*" in
"status --json") echo '{"BackendState":"Running","Self":{"DNSName":"${NAME}."},"CertDomains":["${NAME}"]}' ;;
"serve status --json")
	if [ -f "$state" ]; then
		echo '{"TCP":{"443":{"HTTPS":true}},"Web":{"${NAME}:443":{"Handlers":{"/":{"Proxy":"'"$(cat "$state")"'"}}}}}'
	else echo '{}'; fi ;;
"serve --bg --https=443 "*) printf %s "$4" > "$state" ;;
"serve --https=443 off") rm -f "$state" ;;
*) echo "unexpected: $*" >&2; exit 1 ;;
esac
`;

let folder: string;
let page: OpenedPage | undefined;
const path = process.env.PATH;
const served = () => join(folder, "served");

/** What `https://<NAME><url>` answers: the Pi the stand-in serves, asked with the tailnet's host name. */
function throughTailnet(url: URL): Promise<Response> {
	const { port } = new URL(readFileSync(served(), "utf8"));
	return new Promise((resolve, reject) => {
		get({ host: "127.0.0.1", port, path: url.pathname, headers: { host: NAME }, agent: false }, (answer) => {
			let body = "";
			answer.setEncoding("utf8");
			answer.on("data", (chunk: string) => {
				body += chunk;
			});
			answer.on("end", () => resolve(new Response(body, { status: answer.statusCode })));
		}).on("error", reject);
	});
}

beforeEach(() => {
	folder = mkdtempSync(join(tmpdir(), "own-server-browser-"));
	writeFileSync(join(folder, "tailscale"), TAILSCALE);
	chmodSync(join(folder, "tailscale"), 0o755);
	process.env.PATH = `${folder}${delimiter}${path}`;
	const real = globalThis.fetch;
	mock.method(globalThis, "fetch", (input: string | URL | Request, init?: RequestInit) => {
		const url = new URL(input instanceof Request ? input.url : input);
		return url.host === NAME ? throughTailnet(url) : real(input, init);
	});
});
afterEach(async () => {
	await page?.close(context);
	page = undefined;
	mock.restoreAll();
	process.env.PATH = path;
	rmSync(folder, { recursive: true, force: true });
});

/** Saves a picture where the run asks for them. */
async function picture(browser: Browser, name: string): Promise<void> {
	if (process.env.SHOTS) await browser.screenshot(join(process.env.SHOTS, `own-server-${name}.png`));
}

const there = (selector: string) => `document.querySelector(${JSON.stringify(selector)}) !== null`;

it("makes this machine the server, invites a guest and adds a device, then stops", { skip: BROWSER_SKIP }, async () => {
	page = await openPage({ plugins: [ROOT], as: owner, viewport: DESKTOP, colorScheme: "dark" }, context);
	const { browser, server, as } = page;
	const settings = await server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const pi = await things.pi({}, ctx);
		const by = { kind: "person", person: as.person } as const;
		await makeWorkspace(things, SessionWorkspace, { workspace: pi, name: "Fix login", input: {}, by }, ctx);
		const one = await ctx.get(OneThing, { kind: OwnServerKind.name });
		await until(one.thing, (id) => id !== "", within("the seeded thing", ctx));
		return `/w/${pi}/t/${one.thing.value}/settings`;
	}, context);
	await page.open(settings);

	await browser.wait(there("[data-own-server-make]"));
	await picture(browser, "off");
	assert.ok(!existsSync(served()), "nothing served before the press");
	await browser.click("[data-own-server-make]");
	await browser.wait(there("[data-own-server-invite]"));
	assert.equal((await browser.text("[data-own-server-link]")).trim(), `https://${NAME}`);
	assert.equal(readFileSync(served(), "utf8"), `http://127.0.0.1:${server.port}`);

	await browser.click("[data-own-server-device]");
	await browser.wait(`document.body.textContent.includes("Never send it to anyone else")`);
	await picture(browser, "device");

	await browser.click("[data-own-server-invite]");
	await browser.wait(there('[data-own-server-role="viewer"]'));
	await browser.click('[data-own-server-session] [role="combobox"]');
	const session = '[data-pick-option]:not([data-pick-option=""])';
	await browser.wait(there(session));
	await browser.settled(session);
	await browser.click(session);
	await browser.wait(`document.querySelector("[data-own-server-invite-make]").disabled === false`);
	await browser.click("[data-own-server-invite-make]");
	await browser.wait(there("[data-own-server-invite-link]"));
	const url = new URL((await browser.text("[data-own-server-invite-link]")).trim());
	assert.equal(url.host, NAME);
	assert.equal(url.pathname, "/_pi-roam/invite/");
	await picture(browser, "invite");
	await browser.size(PHONE);
	await picture(browser, "invite-phone");
	await browser.size(DESKTOP);

	// The guest's own browser; the tailnet's name resolves in the plugin's check alone, so it asks the Pi directly.
	const guest = await Browser.start();
	try {
		await guest.size(PHONE);
		await guest.open(`${page.origin}${url.pathname}${url.hash}`);
		await guest.wait(there("input"));
		await picture(guest, "guest");
		await guest.type("input", "Olive");
		await guest.enter();
		await guest.wait(`document.body.textContent.includes("Fix login")`);
		assert.deepEqual(guest.errors, []);
	} finally {
		await guest.close();
	}

	await browser.click("[data-own-server-stop]");
	await browser.wait(there("[data-own-server-make]"));
	for (let i = 0; i < 100 && existsSync(served()); i++) await new Promise((next) => setTimeout(next, 50));
	assert.ok(!existsSync(served()), "the address is taken away");
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});
