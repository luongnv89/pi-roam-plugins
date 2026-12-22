// The own server's store and the keeper of its tunnel (`luongnv89.own-server.keeper`, server only; `server.ts` checks
// who may change it). While the switch is on it keeps the tunnel up, trying again with a growing wait, lets the HTTP
// server answer the host name, and names it as this Pi's public address, where invite links open. Off, none of the
// three holds: the Pi answers on this device alone.

import { setTimeout as sleep } from "node:timers/promises";
import {
	bool,
	contribute,
	type FacetHost,
	method,
	nul,
	obj,
	type PiRoamPrincipal,
	union,
	until,
} from "@earendil-works/pi-roam/v1";
import { Http, PublicAddresses, ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { Reach, Setup, TunnelStatus } from "./contract.ts";
import { Device } from "./device.ts";
import { ownServerPlugin } from "./plugin.ts";
import { PROBE, WORD } from "./probe.ts";
import { reachOf } from "./reach.ts";
import { runTunnel } from "./tunnel.ts";

const Stored = ownServerPlugin.document("setup", {
	schema: obj({ on: bool(), setup: union([Setup, nul()]) }),
	version: 1,
	persist: true,
	// One small value: a checkpoint each time keeps it a single row.
	checkpointWhen: () => true,
	initial: () => ({ on: false, setup: null }),
});

/** The setup, its switch and how it stands: what the thing shows and changes. */
export const Keeper = ownServerPlugin.local("keeper", {
	version: 1,
	params: {},
	members: {
		on: bool(),
		setup: union([Setup, nul()]),
		status: TunnelStatus,
		reach: Reach,
		save: method(Setup),
		setOn: method(obj({ on: bool() })),
		check: method(),
	},
});

const RETRY_MIN_MS = 1_000;
const RETRY_MAX_MS = 30_000;
const OFF: TunnelStatus = { status: "off" };
const CONNECTING: TunnelStatus = { status: "connecting" };
const UNKNOWN: Reach = { reach: "unknown" };

/** Serves `Keeper` on `host`, and holds it for the plugin's life. */
export function serveKeeper(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(Keeper, (_params, self) => {
		const stored = self.document(Stored);
		const runtime = self.registry(ServerRuntime);
		const device = self.get(Device, {});
		const status = self.writable<TunnelStatus>(OFF);
		const reach = self.writable<Reach>(UNKNOWN);

		/** The setup in use: the stored one while the switch is on. */
		const used = self.derive([stored], ([{ on, setup }]) => (on ? setup : null));
		// What the tunnel runs with, one object per change of its values, so an unrelated write leaves it up.
		const wanted = self.writable<Setup | null>(null);
		const want = () => {
			if (JSON.stringify(used.value) !== JSON.stringify(wanted.value)) wanted.set(used.value);
		};
		self.on(used, want);

		self.contribute(
			Http,
			self.derive([used], ([setup]) => ({ hosts: setup === null ? [] : [setup.host] })),
		);
		// Named also while the tunnel is down: a link made during a dropped connection works once it is back.
		self.contribute(
			PublicAddresses,
			self.derive([used, device.host], ([setup, name]) => {
				// One address for the Pi: the server elsewhere first, which more people reach than this device's tailnet.
				const first = setup?.host ?? name;
				return first === null ? null : { kind: "host" as const, origin: `https://${first}` };
			}),
		);

		let checks = 0;
		/** Checks the public address of `setup`; only the latest check shows its answer. */
		const check = async (setup: Setup, signal: AbortSignal) => {
			const mine = ++checks;
			reach.set({ reach: "checking" });
			const found = await reachOf(setup.host, PROBE, WORD, signal);
			if (mine === checks) reach.set(signal.aborted ? UNKNOWN : found);
		};

		/** Keeps the tunnel of `setup` up until `signal` aborts. */
		const keep = async (setup: Setup, signal: AbortSignal) => {
			let wait = RETRY_MIN_MS;
			status.set(CONNECTING);
			while (!signal.aborted) {
				const port = runtime.value.listening()?.port;
				if (port !== undefined) {
					const end = await runTunnel(
						setup,
						port,
						() => {
							if (signal.aborted) return;
							wait = RETRY_MIN_MS;
							status.set({ status: "online" });
							void check(setup, signal);
						},
						signal,
					);
					if (signal.aborted) return;
					checks++;
					reach.set(UNKNOWN);
					status.set({ status: "offline", ...end });
				}
				await sleep(wait, undefined, { signal }).catch(() => {});
				// The Pi's own start, before it listens, is no failure to wait longer after.
				if (port !== undefined) wait = Math.min(wait * 2, RETRY_MAX_MS);
			}
		};

		self.onLive(async (ctx) => {
			want();
			for (;;) {
				const now = wanted.value;
				const stop = new AbortController();
				const running = now === null ? Promise.resolve() : keep(now, stop.signal);
				try {
					await until(wanted, (next) => next !== now, ctx);
				} catch {
					// The object ended (a reload, the Pi's stop).
					return;
				} finally {
					stop.abort();
					await running;
					if (!ctx.abortSignal?.aborted) {
						checks++;
						status.set(OFF);
						reach.set(UNKNOWN);
					}
				}
			}
		});

		return {
			on: self.derive([stored], ([{ on }]) => on),
			setup: self.derive([stored], ([{ setup }]) => setup),
			status: self.derive([status], ([now]) => now),
			reach: self.derive([reach], ([now]) => now),
			save: async (setup, ctx) => {
				await stored.change((draft) => {
					draft.setup = { ...setup };
				}, ctx);
				return null;
			},
			setOn: async ({ on }, ctx) => {
				await stored.change((draft) => {
					draft.on = on;
				}, ctx);
				return null;
			},
			check: async (ctx) => {
				const setup = wanted.value;
				if (setup !== null) await check(setup, ctx.abortSignal ?? new AbortController().signal);
				return null;
			},
		};
	});
	contribute(host, ownServerPlugin.id("holder"), (self) => {
		self.get(Keeper, {});
	});
}
