// `Status { session }` on the server: for people present in the session. The load and host name are read only for a caller who may use
// the machine there (the machine rule's Use), checked at every call.
import os from "node:os";
import { type Admission, allow, type Context, defineFacet, deny } from "@earendil-works/pi-roam/v1";
import { type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { callerKey, callerOfPrincipal, givesTo, Things } from "@earendil-works/pi-roam/v1/server";
import { machineAccess, machineAnswer } from "@earendil-works/pi-roam/v1/server/environments";
import { Preferences } from "@earendil-works/pi-roam/v1/server/preferences";
import { Status } from "./contract.ts";
import { hostName, systemLoad } from "./machine.ts";
import { ShownPreference } from "./preference.ts";

const PRESENT: Admission<Record<string, never>> = allow({});
const NOT_HERE: Admission<never> = deny("statusline: not present in this session");

export default defineFacet((host, self) => {
	// The server keeps only the preferences it knows: without this, no choice would be saved.
	self.contribute(Preferences, [ShownPreference]);
	const load = systemLoad();
	host.serve(
		Status,
		({ session }, principal, _admitted, own) => {
			const caller = callerOfPrincipal(principal);
			const things = own.get(Things, {});
			/** Whether `machine` is the device Pi runs on (another's is not this process's to read) and the caller's to use. */
			const readable = async (machine: MachineId, ctx: Context) => {
				const given = await machineAnswer(things, session, machine, caller, ctx);
				if (machineAccess(caller, given) !== "use") return false;
				const answer = await things.answerOf(
					{ workspace: session, thing: machine, callerKey: callerKey({ kind: "server" }) },
					ctx,
				);
				return answer?.kind === ThisDevice.name;
			};
			return {
				system: async ({ machine }, ctx) => ((await readable(machine, ctx)) ? load() : null),
				hostname: async ({ machine }, ctx) => ((await readable(machine, ctx)) ? hostName(os.hostname()) : null),
			};
		},
		{
			admit: ({ session }, principal, self) => {
				const answers = givesTo(self, session, callerOfPrincipal(principal));
				return self.derive([answers], ([given]) => (Object.hasOwn(given, session) ? PRESENT : NOT_HERE));
			},
		},
	);
});
