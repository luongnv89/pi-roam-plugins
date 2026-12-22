// What the page asks the server for (`montimage.statusline.status`): the load and host name of the machine a session works on. The rest
// of the line comes from what the page already holds. Data only.
import { method, nul, num, obj, opt, Server, SessionId, type Static, str, union } from "@earendil-works/pi-roam/v1";
import { MachineId } from "@earendil-works/pi-roam/v1/environments";
import { statuslinePlugin } from "./plugin.ts";

// The plugin's message catalog, for translations.
export { messages } from "./messages.ts";

/** A machine's load in percent; no `cpu` where it could not be measured. */
export const SystemLoad = obj({ cpu: opt(num()), memory: num() });
export type SystemLoad = Static<typeof SystemLoad>;

/**
 * The load and the host name of a session's machine for someone present in the session; `null` for another machine than the device Pi runs
 * on, or a caller who may not use it.
 */
export const Status = statuslinePlugin.remote("status", {
	version: 1,
	params: { session: SessionId },
	hostAddress: () => Server(),
	admission: obj({}),
	methods: {
		system: method(obj({ machine: MachineId }), union([SystemLoad, nul()])),
		hostname: method(obj({ machine: MachineId }), union([str(), nul()])),
	},
});
