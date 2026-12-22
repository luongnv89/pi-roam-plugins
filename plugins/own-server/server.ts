// The own server on the server: its keeper, and the seeded thing that shows it. Anyone with Manage sees it; every
// change is an owner's, checked here (an Admin need not be one): the tunnel uses the owner's SSH keys.

import { type Ctx, defineFacet, forbidden, invalid, type PiRoamPrincipal } from "@earendil-works/pi-roam/v1";
import { callerKey, OwnerAccess, PublicAddresses, thingServer } from "@earendil-works/pi-roam/v1/server";
import { OwnServerKind, type Setup } from "./contract.ts";
import { Device, serveDevice } from "./device.ts";
import { messages } from "./messages.ts";
import { hostOf, targetOf } from "./own.ts";
import { serveProbe } from "./probe.ts";
import { Keeper, serveKeeper } from "./store.ts";

export default defineFacet((host) => {
	serveProbe(host);
	serveDevice(host);
	serveKeeper(host);
	thingServer(host, OwnServerKind, {
		implement: ({ caller, self }) => {
			const keeper = self.get(Keeper, {});
			const device = self.get(Device, {});
			const ownerOnly = async (ctx: Ctx<PiRoamPrincipal>) => {
				if (caller.kind === "person") {
					const key = callerKey({ kind: "person", person: caller.person, name: "" });
					if ((await ctx.get(OwnerAccess, { callerKey: key })).owner.value) return;
				}
				throw forbidden("own-server: only an owner may change it", { message: messages.message("ownerOnly") });
			};
			return {
				on: () => keeper.on,
				setup: () => keeper.setup,
				status: () => keeper.status,
				reach: () => keeper.reach,
				relayFirst: () =>
					self.derive(
						[self.registry(PublicAddresses)],
						([[first]]) => first !== undefined && first.kind === "relay",
					),
				device: () => device.status,
				link: () => device.link,
				power: () => device.power,
				leftover: () => device.leftover,
				setDevice: async ({ on }, ctx) => {
					await ownerOnly(ctx);
					return device.setOn({ on }, ctx);
				},
				save: async (setup, ctx) => {
					await ownerOnly(ctx);
					return keeper.save(checked(setup), ctx);
				},
				setOn: async ({ on }, ctx) => {
					await ownerOnly(ctx);
					if (on && keeper.setup.value === null)
						throw invalid("args", "own-server: no server is set", { message: messages.message("setupFirst") });
					return keeper.setOn({ on }, ctx);
				},
				check: async (ctx) => {
					await ownerOnly(ctx);
					return keeper.check(ctx);
				},
			};
		},
	});
});

/** `setup` as it is kept, or a refusal: what reaches ssh's command line and the allowed hosts is checked here. */
function checked(setup: Setup): Setup {
	if (targetOf(setup.target) !== setup.target)
		throw invalid("args", "own-server: no SSH destination", { message: messages.message("badTarget") });
	if (hostOf(setup.host) !== setup.host)
		throw invalid("args", "own-server: no host name", { message: messages.message("badHost") });
	return setup;
}
