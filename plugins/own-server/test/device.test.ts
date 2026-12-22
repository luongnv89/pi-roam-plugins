// This device as the server, with a stand-in for Tailscale: the link stays in sight while the address is brought back,
// the device is kept awake only while on, and an address that couldn't be taken away is tried until it is gone.
import assert from "node:assert/strict";
import { afterEach, beforeEach, it, mock } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, defineFacet, until } from "@earendil-works/pi-roam/v1";
import { thingServer } from "@earendil-works/pi-roam/v1/server";
import { type KindServer, kindServer, within } from "@earendil-works/pi-roam/v1/testing";
import { OwnServerKind, type Reach, type Setup, type TunnelStatus } from "../contract.ts";
import { Device, serveDevice } from "../device.ts";
import { ownServerPlugin } from "../plugin.ts";
import { WORD } from "../probe.ts";
import { type Run, TailscaleError } from "../tailscale.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const NAME = "mac.tail.ts.net";

let served: string | undefined;
let connected: boolean;
let awake: number;
let answers: boolean;
let k: KindServer<typeof OwnServerKind>;

const run: Run = async (args) => {
	if (!connected) throw new TailscaleError("failed", "not running");
	if (args[0] === "status")
		return JSON.stringify({ BackendState: "Running", Self: { DNSName: `${NAME}.` }, CertDomains: [NAME] });
	if (args[1] === "status")
		return JSON.stringify(
			served === undefined
				? {}
				: { TCP: { 443: {} }, Web: { [`${NAME}:443`]: { Handlers: { "/": { Proxy: served } } } } },
		);
	served = args.includes("off") ? undefined : args.at(-1);
	return "";
};

beforeEach(async () => {
	served = undefined;
	connected = true;
	answers = true;
	awake = 0;
	mock.method(globalThis, "fetch", async () =>
		answers ? Response.json({ word: WORD }) : new Response("", { status: 502 }),
	);
	const server = defineFacet((host) => {
		serveDevice(host, {
			run,
			port: () => 8799,
			awake: {
				keep: () => {
					awake++;
					return () => {
						awake--;
					};
				},
				power: async () => "battery",
			},
		});
		thingServer(host, OwnServerKind, {
			implement: ({ self }) => {
				const device = self.get(Device, {});
				return {
					on: () => self.derive([device.status], ([now]) => now.status !== "off"),
					setup: () => self.derive([device.status], (): Setup | null => null),
					status: () => self.derive([device.status], (): TunnelStatus => ({ status: "off" })),
					reach: () => self.derive([device.status], (): Reach => ({ reach: "unknown" })),
					relayFirst: () => self.derive([device.status], (): boolean => false),
					save: async () => null,
					setOn: async () => null,
					check: async () => null,
					device: () => device.status,
					link: () => device.link,
					power: () => device.power,
					leftover: () => device.leftover,
					setDevice: (args, ctx) => device.setOn(args, ctx),
				};
			},
		});
	});
	k = await kindServer({ name: ownServerPlugin.name, root: ROOT, server }, OwnServerKind, context);
});
afterEach(async () => {
	await k.close();
	mock.restoreAll();
});

it("keeps the link through a failure, and retries taking the address away", async () => {
	const ann = await k.person("Ann");
	const thing = await k.thingIn(k.pi);
	await k.role(k.pi, thing, { kind: "person", person: ann.person }, "admin");
	await k.holding(ann, k.pi, thing, async (ref, ctx) => {
		answers = false;
		await ref.setDevice!({ on: true }, ctx);
		await until(ref.device!, (now) => now.status === "problem", within("a problem", ctx));
		assert.equal(ref.link!.value, null, "no link before it worked");
		answers = true;
		await until(ref.device!, (now) => now.status === "on", within("on", ctx));
		await until(ref.link!, (now) => now === `https://${NAME}`, within("the link", ctx));
		await until(ref.power!, (now) => now === "battery", within("the power", ctx));
		assert.equal(awake, 1);
		connected = false;
		await ref.setDevice!({ on: false }, ctx);
		await until(ref.leftover!, (now) => now, within("said", ctx));
		assert.equal(awake, 0);
		assert.equal(ref.link!.value, null);
		assert.ok(served !== undefined);
		connected = true;
		await ref.setDevice!({ on: true }, ctx);
		await ref.setDevice!({ on: false }, ctx);
		await until(ref.leftover!, (now) => !now, within("gone", ctx));
		for (let i = 0; i < 100 && served !== undefined; i++) await new Promise((done) => setTimeout(done, 20));
		assert.equal(served, undefined);
	});
});
