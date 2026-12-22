// The Settings part on page stand-ins: the switch waits for the server's details, a wrong field is said and not sent,
// and a problem shows in words.
import assert from "node:assert/strict";
import { afterEach, beforeEach, it } from "node:test";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { ids } from "@earendil-works/pi-roam/v1/testing";
import { type PageStandIns, pageStandIns, standIn, standInValue } from "@earendil-works/pi-roam/v1/testing/page";
import { ThingSettingsPane } from "@earendil-works/pi-roam/v1/web/things";
import { waitFor } from "@testing-library/dom";
import {
	type DeviceStatus,
	OwnServerKind,
	type Power,
	type Reach,
	type Setup,
	type TunnelStatus,
} from "../contract.ts";
import web from "../web.tsx";

const pi = ids.workspace("pi");
const thing = ids.thing("own", OwnServerKind);

const session = ids.workspace("fix");
let invites: unknown[];
let page: PageStandIns;
let saved: Setup[];
const setup = standInValue<Setup | null>(null);
const device = standInValue<DeviceStatus>({ status: "off" });
const link = standInValue<string | null>(null);
const power = standInValue<Power>("plugged");
const leftover = standInValue<boolean>(false);
const on = standInValue<boolean>(false);
const status = standInValue<TunnelStatus>({ status: "off" });
const relayFirst = standInValue<boolean>(false);
const reach = standInValue<Reach>({ reach: "unknown" });
beforeEach(async () => {
	saved = [];
	invites = [];
	setup.set(null);
	device.set({ status: "off" });
	link.set(null);
	power.set("plugged");
	on.set(false);
	page = await pageStandIns(
		{
			tree: {
				workspace: pi,
				kind: ids.kind("pi.things.pi"),
				name: "Root",
				role: "admin",
				children: [{ workspace: session, kind: SessionWorkspace.name, name: "Fix login", role: "admin" }],
				things: [{ thing, kind: OwnServerKind.name, name: "Own server", ticks: ["manage"] }],
			},
			serve: [
				standIn(OwnServerKind, ({ self }) => ({
					on: () => on.watch(self),
					setup: () => setup.watch(self),
					status: () => status.watch(self),
					reach: () => reach.watch(self),
					relayFirst: () => relayFirst.watch(self),
					save: async (next) => {
						saved.push(next);
						setup.set(next);
						return null;
					},
					setOn: async (next) => {
						on.set(next.on);
						return null;
					},
					device: () => device.watch(self),
					link: () => link.watch(self),
					power: () => power.watch(self),
					leftover: () => leftover.watch(self),
					setDevice: async (next) => {
						device.set(next.on ? { status: "starting" } : { status: "off" });
						if (!next.on) link.set(null);
						return null;
					},
					check: async () => null,
				})),
			],
			answers: ({ method, args }) => {
				if (method !== "invite") return undefined;
				invites.push(args);
				return { url: "https://mac.tail.ts.net/_pi-roam/invite/#a.b", invite: "a" };
			},
			builtIns: ["things", "transcript", "mentions", "preferences"],
			facets: [{ name: "luongnv89.own-server", facet: web }],
			address: `/w/${pi}`,
		},
		context,
	);
	page.render(<ThingSettingsPane manage={[]} workspace={pi} thing={thing} />);
});
afterEach(() => page.close(context));

const field = (name: string) => document.querySelector<HTMLInputElement>(`[data-own-server-${name}]`)!;

it("takes the server's details, then turns on and says what is wrong", async () => {
	await page.user.click(await page.screen.findByText(/server elsewhere/));
	await waitFor(() => assert.ok(field("target") !== null, "the fields"));
	assert.ok(field("on").hasAttribute("data-disabled") || field("on").matches(":disabled"), "no switch yet");
	await page.user.type(field("target"), "-oProxyCommand=x");
	await page.user.type(field("host"), "https://Pi.example.com/");
	await page.user.click(field("save"));
	await page.screen.findByText(/Not an SSH destination/);
	assert.equal(saved.length, 0);
	await page.user.clear(field("target"));
	await page.user.type(field("target"), "me@server");
	await page.user.click(field("save"));
	await waitFor(() => assert.deepEqual(saved, [{ target: "me@server", host: "pi.example.com", port: 18790 }]));
	await page.screen.findByText(/reverse_proxy 127.0.0.1:18790/);
	await page.user.click(field("on"));
	status.set({ status: "offline", problem: "auth", details: "Permission denied (publickey)." });
	await page.screen.findByText(/refused the SSH key/);
	await page.screen.findByText("Permission denied (publickey).");
	assert.deepEqual(page.errors, []);
});

it("makes this machine a server with one press, then shows its link", async () => {
	await page.user.click(await page.screen.findByRole("button", { name: "Make this machine a server" }));
	await page.screen.findByText(/Setting up/);
	device.set({ status: "problem", problem: "stopped", details: "" });
	await page.screen.findByText(/Tailscale isn't connected/);
	link.set("https://mac.tail.ts.net");
	device.set({ status: "on", url: "https://mac.tail.ts.net" });
	await page.screen.findByText("https://mac.tail.ts.net");
	// A short failure keeps the link in sight; a battery is said.
	device.set({ status: "problem", problem: "unreached", details: "" });
	power.set("battery");
	await page.screen.findByText(/Reconnecting/);
	await page.screen.findByText(/plug it in/);
	await page.screen.findByText("https://mac.tail.ts.net");
	await page.user.click(await page.screen.findByRole("button", { name: "Stop" }));
	await page.screen.findByRole("button", { name: "Make this machine a server" });
});

it("invites one person to one session, watching unless chosen otherwise, and warns what taking part means", async () => {
	link.set("https://mac.tail.ts.net");
	device.set({ status: "on", url: "https://mac.tail.ts.net" });
	await page.user.click(await page.screen.findByRole("button", { name: "Invite someone" }));
	await page.screen.findByText(/not write in it/);
	const make = await page.screen.findByRole<HTMLButtonElement>("button", { name: "Create invite link" });
	assert.ok(make.disabled || make.hasAttribute("data-disabled"), "no link before a session is chosen");
	// A menu opening or closing takes no press yet (`pointer-events: none`): each is pressed once, when it does.
	const until = async (done: () => boolean, what: string) => {
		for (let i = 0; i < 200; i++) {
			if (done()) return;
			await new Promise((next) => setTimeout(next, 10));
		}
		assert.fail(`never: ${what}`);
	};
	const pressable = (element: Element | null) => {
		if (element === null) return false;
		for (let at: Element | null = element; at !== null; at = at.parentElement)
			if (getComputedStyle(at).pointerEvents === "none") return false;
		return true;
	};
	const pick = async (name: string, value: string) => {
		const trigger = () => document.querySelector(`[data-own-server-${name}] [role="combobox"]`);
		const option = () => document.querySelector(`[data-pick-option="${value}"]`);
		await until(() => pressable(trigger()), `${name} can be pressed`);
		await page.user.click(trigger()!);
		await until(() => pressable(option()), `${value} can be pressed`);
		await page.user.click(option()!);
		await until(
			() => document.querySelector(`[data-own-server-${name}="${value}"]`) !== null && !pressable(option()),
			`${name} is ${value}, its menu closed`,
		);
	};
	await pick("role", "participant");
	await page.screen.findByText(/run commands and read files on this machine as you/);
	await pick("role", "viewer");
	await pick("session", session);
	await page.user.click(await page.screen.findByRole("button", { name: "Create invite link" }));
	await waitFor(() => assert.equal(invites.length, 1));
	assert.deepEqual(invites[0], { role: "viewer", uses: 1, expires: 24 * 60 * 60 * 1000 });
	await page.screen.findByText("https://mac.tail.ts.net/_pi-roam/invite/#a.b");
});
