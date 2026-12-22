// A session started on an issue or a pull request: made beside the asking person's session as that person, so their
// rights there decide, in the repository's folder; then its first input, sent as theirs.

import {
	BACKGROUND_CONTEXT,
	type Ctx,
	forbidden,
	type Host,
	type PiRoamPrincipal,
	type SessionId,
	sessionOf,
	uuidv7,
	Workspace,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import type { Location, ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { SessionControl, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { messages } from "./messages.ts";

export type StartAsked = {
	readonly beside: SessionId;
	readonly location: Location;
	readonly name: string;
	readonly text: string;
	readonly model: ModelChoice;
};

export async function startSession(
	{ beside, location, name, text, model }: StartAsked,
	host: Pick<Host<PiRoamPrincipal>, "root">,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<SessionId> {
	const person = ctx.principal;
	const refused = () => forbidden("github: no right to start a session", { message: messages.message("mayNotStart") });
	if (person?.kind !== "person") throw refused();
	const here = await ctx.get(Workspace, { workspace: beside });
	const { parent } = here.info.value;
	if (parent === null) throw refused();
	const make = withTicks(await ctx.get(Workspace, { workspace: parent }), "make");
	if (make === undefined) throw refused();
	const { workspace } = await make.makeWorkspace(
		{
			kind: SessionWorkspace.name,
			name,
			input: { location: { kind: "folder", location }, model },
		},
		ctx,
	);
	const session = sessionOf(workspace);
	// Not the caller's context: once the session is made, a closed page must not leave it without its message.
	await host.root(
		async (root) =>
			(await root.get(SessionControl, { session })).send(
				{
					text,
					author: { kind: "person", person: person.person, name: person.name },
					requestId: `github:${uuidv7()}`,
				},
				root,
			),
		BACKGROUND_CONTEXT,
	);
	return session;
}
