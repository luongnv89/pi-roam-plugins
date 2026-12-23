// What the page asks the server for (`luongnv89.mcc.usage`): the accounts mcc manages on the device Pi runs on, their
// usage, and that device's load. For the owner alone: the accounts are theirs, and a refresh signs in with them. Data only.

import { arr, bool, method, nul, num, obj, oneOf, Server, type Static, str, union } from "@earendil-works/pi-roam/v1";
import { MachineId } from "@earendil-works/pi-roam/v1/environments";
import { mccPlugin } from "./plugin.ts";

// The plugin's message catalog, for translations.
export { messages } from "./messages.ts";

/** A limit's use: percent, and when it starts over (an ISO time, `""`: not said). */
export const Limit = obj({ percent: num(), resetsAt: str() });
export type Limit = Static<typeof Limit>;

/** An account as `mcc usage` tells it. Times are ISO, `""` where mcc says none; amounts are US dollars. */
export const Account = obj({
	name: str(),
	isDefault: bool(),
	/** Devin has a daily limit in place of the 5-hour one. */
	provider: oneOf("claude", "devin"),
	/** Billed by the API: a spend, no limits and no login. */
	apiKey: bool(),
	/** Why its usage couldn't be looked up, in mcc's word for it; `""`: nothing wrong. */
	reason: str(),
	first: union([Limit, nul()]),
	week: union([Limit, nul()]),
	/** Weekly limits of single models, with an age of their own: only a refresh reads them. */
	models: arr(obj({ name: str(), percent: num() })),
	modelsUpdatedAt: str(),
	updatedAt: str(),
	lastActivity: str(),
	loginEndsAt: str(),
	loginWarning: bool(),
	overage: num(),
	/** This month's estimated spend on this device, and the budget set for it. */
	cost: union([num(), nul()]),
	budget: union([num(), nul()]),
});
export type Account = Static<typeof Account>;

/** Every account, the least used of the week first; `problem`: why mcc couldn't be read (`missing`: it isn't there). */
export const Usage = obj({
	accounts: arr(Account),
	/** When every account was last looked up live, by anyone; ISO, `""`: never. */
	refreshedAt: str(),
	missing: bool(),
	problem: str(),
});
export type Usage = Static<typeof Usage>;

const Amount = union([obj({ used: num(), total: num() }), nul()]);

/** The device's load: percent, bytes, and bytes a second; `null` where it can't be read. */
export const Load = obj({
	cpu: union([num(), nul()]),
	memory: Amount,
	disk: Amount,
	network: union([obj({ received: num(), sent: num() }), nul()]),
	storage: union([obj({ read: num(), written: num() }), nul()]),
	online: bool(),
});
export type Load = Static<typeof Load>;

/** Claude Code's own state, from status.claude.com. */
export const ServiceStatus = oneOf(
	"operational",
	"degraded_performance",
	"partial_outage",
	"major_outage",
	"under_maintenance",
	"unknown",
);
export type ServiceStatus = Static<typeof ServiceStatus>;

export const MccUsage = mccPlugin.remote("usage", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({}),
	methods: {
		/**
		 * What mcc has now of this device's accounts, asking nobody. mcc 0.12 and 0.13 also ask the other machines of its
		 * setup, over ssh; newer ones only with `--remote`, which is never passed.
		 */
		read: method(obj({}), Usage),
		/** Looks every account up live, with its own login. */
		refresh: method(obj({}), Usage),
		/** The account `mcc run` would start in a folder of this device by the project's default; `""`: none set. */
		here: method(obj({ machine: MachineId, folder: str({ max: 4_096 }) }), str()),
		load: method(obj({}), Load),
		status: method(obj({}), ServiceStatus),
	},
});
