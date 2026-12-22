// This device as the server (`montimage.own-server.device`, server only; `server.ts` checks who may change it): while
// on, its address in the owner's tailnet is kept forwarding to the Pi, and the Pi answers it. The link is shown only
// once it was seen to reach this Pi.

import { setTimeout as sleep } from "node:timers/promises";
import {
	bool,
	contribute,
	type FacetHost,
	method,
	nul,
	obj,
	type PiRoamPrincipal,
	reportError,
	str,
	union,
	until,
} from "@earendil-works/pi-roam/v1";
import { Http, ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { type Awake, thisDevice } from "./awake.ts";
import { DeviceStatus, Power } from "./contract.ts";
import { ownServerPlugin } from "./plugin.ts";
import { PROBE, WORD } from "./probe.ts";
import { reachOf } from "./reach.ts";
import { type Run, runTailscale, serve, TailscaleError, unserve } from "./tailscale.ts";

const Stored = ownServerPlugin.document("device", {
	schema: obj({ on: bool(), served: union([obj({ host: str(), proxy: str() }), nul()]) }),
	version: 1,
	persist: true,
	checkpointWhen: () => true,
	initial: () => ({ on: false, served: null }),
});

export const Device = ownServerPlugin.local("device", {
	version: 1,
	params: {},
	members: {
		status: DeviceStatus,
		/** The host name the Pi answers at while this is on (`null`: none). */
		host: union([str(), nul()]),
		/** `link`, `power`, `leftover`: the kind's (`contract.ts`). */
		link: union([str(), nul()]),
		power: Power,
		leftover: bool(),
		setOn: method(obj({ on: bool() })),
	},
});

/** How long until a working address is looked at again (Tailscale quit, the device renamed), and a failing one. */
const KEEP_MS = 30_000;
const RETRY_MS = 5_000;
const OFF_MS = 15_000;
/** How long until an address that could not be taken away is tried again. */
const LEFTOVER_MS = 30_000;

/** What this device does for `Device`; a test's stand-ins otherwise. `port`: the Pi's own, its server's by default. */
export type DeviceParts = { readonly run: Run; readonly awake: Awake; readonly port?: () => number | undefined };

/** Serves `Device` on `host`. */
export function serveDevice(
	host: FacetHost<PiRoamPrincipal>,
	{ run, awake, port: given }: DeviceParts = { run: runTailscale, awake: thisDevice },
): void {
	host.serve(Device, (_params, self) => {
		const stored = self.document(Stored);
		const runtime = self.registry(ServerRuntime);
		const status = self.writable<DeviceStatus>({ status: "off" });
		const link = self.writable<string | null>(null);
		const power = self.writable<Power>("unknown");
		const leftover = self.writable<boolean>(false);
		const on = self.derive([stored], ([now]) => now.on);
		const allowed = self.derive([stored], ([now]) => (now.on ? (now.served?.host ?? null) : null));
		self.contribute(
			Http,
			self.derive([allowed], ([name]) => ({ hosts: name === null ? [] : [name] })),
		);
		/** Shows `now` unless it says what is shown already. */
		const show = (now: DeviceStatus) => {
			if (JSON.stringify(now) !== JSON.stringify(status.value)) status.set(now);
		};

		self.onLive(async (ctx) => {
			/** Makes the address and looks whether it reaches this Pi; how long until the next look. */
			const pass = async (port: number, signal: AbortSignal): Promise<number> => {
				const last = stored.value.served;
				const served = await serve(port, last, signal, run);
				if (served.host !== last?.host || served.proxy !== last.proxy)
					await stored.change((draft) => {
						draft.served = { ...served };
					}, ctx);
				const found = await reachOf(served.host, PROBE, WORD, signal);
				if (signal.aborted) return 0;
				if (found.reach !== "failed") {
					const url = `https://${served.host}`;
					if (link.value !== url) link.set(url);
					show({ status: "on", url });
					return KEEP_MS;
				}
				show({ status: "problem", problem: "unreached", details: found.details });
				return RETRY_MS;
			};
			const keep = async (signal: AbortSignal) => {
				// A link that worked before this start is shown at once, being brought back.
				const before = stored.value.served;
				link.set(before === null ? null : `https://${before.host}`);
				leftover.set(false);
				show({ status: "starting" });
				while (!signal.aborted) {
					const runsOn = await awake.power();
					if (signal.aborted) return;
					if (runsOn !== power.value) power.set(runsOn);
					const port = given === undefined ? runtime.value.listening()?.port : given();
					let wait = 500;
					if (port !== undefined)
						wait = await pass(port, signal).catch((error: unknown) => {
							const known =
								error instanceof TailscaleError ? error : new TailscaleError("failed", String(error));
							if (!signal.aborted) show({ status: "problem", problem: known.problem, details: known.message });
							return RETRY_MS;
						});
					await sleep(wait, undefined, { signal }).catch(() => {});
				}
			};
			/** Off: takes the address away, again and again until it is gone (Tailscale may be quit now). */
			const clear = async (signal: AbortSignal) => {
				show({ status: "off" });
				link.set(null);
				while (!signal.aborted) {
					const { served } = stored.value;
					if (served === null) return;
					try {
						await unserve(served, AbortSignal.any([signal, AbortSignal.timeout(OFF_MS)]), run);
						await stored.change((draft) => {
							// Turned on again meanwhile: the address is in use.
							if (!draft.on) draft.served = null;
						}, ctx);
						leftover.set(false);
						return;
					} catch (error) {
						if (signal.aborted) return;
						if (!leftover.value) {
							leftover.set(true);
							reportError("own-server: taking the Tailscale address away", error, ctx);
						}
						await sleep(LEFTOVER_MS, undefined, { signal }).catch(() => {});
					}
				}
			};
			for (;;) {
				const now = on.value;
				const stop = new AbortController();
				const sleeps = now ? awake.keep() : () => {};
				const running = now ? keep(stop.signal) : clear(stop.signal);
				try {
					await until(on, (next) => next !== now, ctx);
				} catch {
					// The plugin reloads or the Pi stops: the address stays for its next start.
					return;
				} finally {
					stop.abort();
					sleeps();
					await running;
				}
			}
		});

		return {
			status: self.derive([status], ([now]) => now),
			host: allowed,
			link: self.derive([link], ([now]) => now),
			power: self.derive([power], ([now]) => now),
			leftover: self.derive([leftover], ([now]) => now),
			setOn: async ({ on: next }, ctx) => {
				await stored.change((draft) => {
					draft.on = next;
				}, ctx);
				return null;
			},
		};
	});
	contribute(host, ownServerPlugin.id("device-holder"), (self) => {
		self.get(Device, {});
	});
}
