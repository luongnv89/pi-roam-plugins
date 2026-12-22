// `Status { session }` on the server: for people present in the session. The load is read only for a caller who may use
// the machine there (the machine rule's Use), checked at every call.
import { type Admission, allow, defineFacet, deny } from "@earendil-works/pi-roam/v1";
import { ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { callerKey, callerOfPrincipal, givesTo, Things } from "@earendil-works/pi-roam/v1/server";
import { machineAccess, machineAnswer } from "@earendil-works/pi-roam/v1/server/environments";
import { Status } from "./contract.ts";
import { systemLoad } from "./machine.ts";

const PRESENT: Admission<Record<string, never>> = allow({});
const NOT_HERE: Admission<never> = deny("statusline: not present in this session");

export default defineFacet((host) => {
	const load = systemLoad();
	host.serve(
		Status,
		({ session }, principal, _admitted, self) => {
			const caller = callerOfPrincipal(principal);
			const things = self.get(Things, {});
			return {
				system: async ({ machine }, ctx) => {
					const given = await machineAnswer(things, session, machine, caller, ctx);
					if (machineAccess(caller, given) !== "use") return null;
					// Only the device Pi runs on: another machine's load is not this process's to read.
					const answer = await things.answerOf(
						{ workspace: session, thing: machine, callerKey: callerKey({ kind: "server" }) },
						ctx,
					);
					return answer?.kind === ThisDevice.name ? load() : null;
				},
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
