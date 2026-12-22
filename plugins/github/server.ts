// `Panel { session }` on the server: for people present in the session. Whatever names a folder needs Use of its machine,
// checked at every call: gh, glab and git there run as that machine's user, signed in as they are.

import {
	type Admission,
	allow,
	BACKGROUND_CONTEXT,
	type Ctx,
	defineFacet,
	deny,
	forbidden,
	invalid,
	type PiRoamPrincipal,
} from "@earendil-works/pi-roam/v1";
import type { Location, LocationInput } from "@earendil-works/pi-roam/v1/harness";
import { callerOfPrincipal, givesTo, placedFolder, ServerRuntime, Things } from "@earendil-works/pi-roam/v1/server";
import { MachineConnections, reachMachine } from "@earendil-works/pi-roam/v1/server/environments";
import { placeReachNow } from "@earendil-works/pi-roam/v1/server/files";
import { Preferences } from "@earendil-works/pi-roam/v1/server/preferences";
import { Panel } from "./contract.ts";
import { type Forge, forgesFor } from "./forge.ts";
import { mergePull } from "./merge.ts";
import { messages } from "./messages.ts";
import { AfterMergePreference, ButtonsPreference, ListPreference, ModelPreference } from "./preferences.ts";
import { promptFits, promptOf, sessionName } from "./prompts.ts";
import { hostOf, readRepo, rootOf } from "./read.ts";
import { type Run, runIn, whyOf } from "./run.ts";
import { startSession } from "./start.ts";
import { siteStatus } from "./status.ts";

const PRESENT: Admission<Record<string, never>> = allow({});
const NOT_HERE: Admission<never> = deny("github: not present in this session", messages.message("notHere"));

type InRepository = { readonly run: Run; readonly location: Location };

export default defineFacet((host, self) => {
	// The server keeps only the preferences it knows: without this, no choice would be saved.
	self.contribute(Preferences, [AfterMergePreference, ButtonsPreference, ListPreference, ModelPreference]);
	const status = siteStatus();
	host.serve(
		Panel,
		({ session }, principal, _admitted, own) => {
			const caller = callerOfPrincipal(principal);
			const things = own.get(Things, {});
			const keep = own.registry(MachineConnections);
			const runtime = own.registry(ServerRuntime);

			/** The repository `at` is in, its programs run in its top folder; `undefined` in none. */
			const repositoryAt = async (at: LocationInput, ctx: Ctx): Promise<InRepository | undefined> => {
				const reach = await placeReachNow(things, { workspace: session, machine: at.machine }, caller, ctx);
				if (reach.kind !== "use") throw forbidden("github: needs Use", { message: messages.message("notHere") });
				const on = await reachMachine(things, keep.value, session, at.machine, ctx).catch(() => {
					ctx.abortSignal?.throwIfAborted();
					return undefined;
				});
				if (on === undefined)
					throw invalid("args", "github: no machine", { message: messages.message("unreachable") });
				const folder = await placedFolder(on.env, at.folder, ctx);
				if (!folder.ok) return undefined;
				const root = await rootOf(runIn(on.env, folder.value), ctx);
				if (root === undefined) return undefined;
				const placed = await placedFolder(on.env, root, ctx);
				if (!placed.ok) return undefined;
				return { run: runIn(on.env, placed.value), location: { machine: at.machine, folder: placed.value } };
			};

			/** As `repositoryAt`, with the site it is read from; refused where there is none. */
			const forgeAt = async (at: LocationInput, ctx: Ctx): Promise<InRepository & { readonly forge: Forge }> => {
				const found = await repositoryAt(at, ctx);
				const name = found && (await hostOf(found.run, ctx));
				if (found === undefined || name === undefined)
					throw invalid("args", "github: no repository", { message: messages.message("noRemote") });
				const forges = forgesFor(name);
				for (const forge of forges)
					if (forges.length === 1 || (await found.run(forge.program, forge.repoArgs, ctx)).code === 0)
						return { ...found, forge };
				throw invalid("args", "github: no site", { message: messages.message("cantRead") });
			};

			return {
				read: async ({ at }, ctx) => {
					const found = await repositoryAt(at, ctx);
					if (found === undefined) return { kind: "none", why: "repository" };
					const name = await hostOf(found.run, ctx);
					return name === undefined ? { kind: "none", why: "remote" } : readRepo(name, found.run, ctx);
				},
				status,
				merge: async ({ at, number, head, after }, ctx) => {
					const { forge, run } = await forgeAt(at, ctx);
					// Not the caller's context: a page closed halfway must not stop between the merge and what follows it.
					return mergePull({ forge, number, head, after }, run, BACKGROUND_CONTEXT);
				},
				close: async ({ at, number }, ctx) => {
					const { forge, run } = await forgeAt(at, ctx);
					const ran = await run(forge.program, forge.closeArgs(number), BACKGROUND_CONTEXT);
					if (ran.code === 0) return null;
					const why = whyOf(ran, forge.program);
					throw invalid("args", `github: #${number} not closed: ${why}`, {
						message: messages.message("cantClose", `#${number}`, why),
					});
				},
				start: async ({ at, action, numbers, label, template, model }, ctx: Ctx<PiRoamPrincipal>) => {
					if (!promptFits(action, template))
						throw invalid("args", "github: no placeholder", { message: messages.message("badPrompt") });
					const { forge, location } = await forgeAt(at, ctx);
					if (forge.id !== "github")
						throw invalid("args", "github: not on GitHub", { message: messages.message("githubOnly") });
					const started = await startSession(
						{
							beside: session,
							location,
							name: sessionName(label, numbers),
							text: promptOf(action, template, numbers),
							model,
						},
						runtime.value.host,
						ctx,
					);
					return { session: started };
				},
			};
		},
		{
			admit: ({ session }, principal, own) => {
				const caller = callerOfPrincipal(principal);
				const answers = givesTo(own, session, caller);
				return own.derive([answers], ([given]) =>
					caller.kind === "person" && Object.hasOwn(given, session) ? PRESENT : NOT_HERE,
				);
			},
		},
	);
});
