// The own server kind (`montimage.own-server.server`, data only: every facet imports it): one in Pi, seeded. It says
// which server of the owner's people reach this Pi through, and how the tunnel to it stands. Manage is an Admin's
// (people only: an agent never opens the Pi to others); every change is an owner's (`server.ts`), since the tunnel
// signs in with the owner's SSH keys.

import { bool, type IdOf, int, lit, method, nul, obj, type Static, str, union } from "@earendil-works/pi-roam/v1";
import { messages } from "./messages.ts";
import { ownServerPlugin } from "./plugin.ts";

// The plugin's message catalog, for translations.
export { messages } from "./messages.ts";

/** Where people reach this Pi: the SSH destination, the port of its loopback the tunnel listens on, the host name. */
export const Setup = obj({
	/** What `ssh` is given: `user@server`, or a `Host` of the owner's ssh configuration. */
	target: str({ min: 1, max: 255 }),
	/** The port on the server's own loopback, which its web server forwards to. */
	port: int({ min: 1024, max: 65535 }),
	/** The host name people open, as a browser sends it (`pi.example.com`). */
	host: str({ min: 1, max: 260 }),
});
export type Setup = Static<typeof Setup>;

/** Why a tunnel ended, in kinds the page has words for; ssh's own words are the details. */
export const TunnelProblem = union([lit("hostKey"), lit("auth"), lit("portTaken"), lit("unreachable"), lit("other")]);
export type TunnelProblem = Static<typeof TunnelProblem>;

/** How the tunnel stands. `offline` is trying again by itself. */
export const TunnelStatus = union([
	obj({ status: lit("off") }),
	obj({ status: lit("connecting") }),
	obj({ status: lit("online") }),
	obj({ status: lit("offline"), problem: TunnelProblem, details: str() }),
]);
export type TunnelStatus = Static<typeof TunnelStatus>;

/** What opening the public address from here found: this Pi, or why not. */
export const Reach = union([
	obj({ reach: lit("unknown") }),
	obj({ reach: lit("checking") }),
	obj({ reach: lit("ok") }),
	obj({
		reach: lit("failed"),
		problem: union([lit("network"), lit("gateway"), lit("refused"), lit("other")]),
		details: str(),
	}),
]);
export type Reach = Static<typeof Reach>;

/** The kind as first shipped: the server elsewhere alone. */
const OwnServerKindV1 = ownServerPlugin.thing("server", {
	version: 1,
	seed: { name: "Own server", input: {} },
	input: obj({}),
	state: {
		on: bool(),
		setup: union([Setup, nul()]),
		status: TunnelStatus,
		reach: Reach,
		/** Whether a relay's address (Radius's remote access) ranks before this one, so invite links still open there. */
		relayFirst: bool(),
	},
	methods: {
		save: method(Setup),
		setOn: method(obj({ on: bool() })),
		check: method(),
	},
	ticks: {
		manage: {
			label: messages.message("tickManage"),
			for: "people",
			gives: ["on", "setup", "status", "reach", "relayFirst", "save", "setOn", "check"],
		},
	},
});

/** Why this device can't be the server: Tailscale's state here, or its address not reaching the Pi. */
export const DeviceProblem = union([
	lit("missing"),
	lit("stopped"),
	lit("noHttps"),
	lit("taken"),
	lit("unreached"),
	lit("failed"),
]);
export type DeviceProblem = Static<typeof DeviceProblem>;

/** This device as the server, over Tailscale: `on` has the link to open. */
export const DeviceStatus = union([
	obj({ status: lit("off") }),
	obj({ status: lit("starting") }),
	obj({ status: lit("on"), url: str() }),
	obj({ status: lit("problem"), problem: DeviceProblem, details: str() }),
]);
export type DeviceStatus = Static<typeof DeviceStatus>;

/** The kind with this device as the server, by its status alone. */
const OwnServerKindV2 = OwnServerKindV1.evolve((e) =>
	e
		.addState("device", DeviceStatus)
		.addMethod("setDevice", obj({ on: bool() }), nul())
		.changeTick("manage", {
			gives: ["on", "setup", "status", "reach", "relayFirst", "save", "setOn", "check", "device", "setDevice"],
		}),
);

/** What this device runs on: on a battery it sleeps when idle, and nobody reaches the Pi. */
export const Power = union([lit("plugged"), lit("battery"), lit("unknown")]);
export type Power = Static<typeof Power>;

export const OwnServerKind = OwnServerKindV2.evolve((e) =>
	e
		/** The link that worked, kept while the address is being brought back; `null`: none yet, or off. */
		.addState("link", union([str(), nul()]))
		.addState("power", Power)
		/** Off, but Tailscale still has the address: taking it away failed and is tried again. */
		.addState("leftover", bool())
		.changeTick("manage", {
			gives: [
				"on",
				"setup",
				"status",
				"reach",
				"relayFirst",
				"save",
				"setOn",
				"check",
				"device",
				"setDevice",
				"link",
				"power",
				"leftover",
			],
		}),
);

export type OwnServerId = IdOf<typeof OwnServerKind>;
