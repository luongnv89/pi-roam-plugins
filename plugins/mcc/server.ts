// `MccUsage` on the server, for the Pi's owners alone, live: what it reads is this device's user's.

import { type Admission, allow, constant, defineFacet, deny, invalid } from "@earendil-works/pi-roam/v1";
import { ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { callerKey, OneThing, OwnerAccess } from "@earendil-works/pi-roam/v1/server";
import { Preferences } from "@earendil-works/pi-roam/v1/server/preferences";
import { MccUsage } from "./contract.ts";
import { deviceLoad } from "./load.ts";
import { mcc } from "./mcc.ts";
import { messages } from "./messages.ts";
import { SidebarPreference } from "./preference.ts";
import { serviceStatus } from "./status.ts";

const OWNER: Admission<Record<string, never>> = allow({});
const NOT_THE_OWNER: Admission<never> = deny("mcc: for the owner only", messages.message("ownerOnly"));

export default defineFacet((host, self) => {
	// The server keeps only the preferences it knows: without this, no choice would be saved.
	self.contribute(Preferences, [SidebarPreference]);
	const accounts = mcc();
	const load = deviceLoad();
	const status = serviceStatus();
	host.serve(
		MccUsage,
		() => ({
			read: accounts.read,
			refresh: async () => {
				try {
					return await accounts.refresh();
				} catch (error) {
					const why = error instanceof Error ? error.message : String(error);
					throw invalid("args", `mcc: ${why}`, { message: messages.message("refreshFailed", why) });
				}
			},
			here: async ({ machine, folder }, ctx) => {
				const device = await ctx.get(OneThing, { kind: ThisDevice.name });
				// A folder of another machine is none of this device's.
				return device.thing.value === machine ? accounts.here(folder) : "";
			},
			load,
			status,
		}),
		{
			admit: (_params, principal, own) => {
				if (principal.kind !== "person") return constant(NOT_THE_OWNER);
				const access = own.get(OwnerAccess, { callerKey: callerKey(principal) });
				return own.derive([access.owner], ([owner]) => (owner ? OWNER : NOT_THE_OWNER));
			},
		},
	);
});
