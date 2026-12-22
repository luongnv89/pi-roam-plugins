// GitHub for a whole project: opened in one of its sessions it is open in all of them, closed in one it is closed in
// all. A session's own view of tabs has no such thing, so two parts that draw nothing keep it: `OpenTab`, there exactly
// while the tab is open, and `FollowProject`, there while a session shows. Kept in the browser, as its tabs are.
// A session in no project keeps its tabs to itself.

import type { SessionId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { useLocate, usePageSlot } from "@earendil-works/pi-roam/v1/web";
import { useSessionTabs } from "@earendil-works/pi-roam/v1/web/coding";
import type { SideCommandsProps, SideTabNameProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { useEffect, useEffectEvent, useRef, useSyncExternalStore } from "react";
import { GithubPaneToken, ShownInProject } from "./contract.web.ts";

/** The sessions on the page with the tab open, and what closes it there. */
const open = new Map<SessionId, () => void>();
const watching = new Set<() => void>();
const changed = () => {
	for (const each of watching) each();
};
const watch = (each: () => void) => {
	watching.add(each);
	return () => {
		watching.delete(each);
	};
};

/** Says that the tab is open in `session`, for as long as it is. */
export function OpenTab({ session }: SideTabNameProps<undefined>) {
	const tabs = useSessionTabs();
	const close = useEffectEvent(() =>
		tabs?.close(tabs.views.flatMap(({ kind, pane }) => (kind === "part" && isOurs(pane) ? [pane] : []))),
	);
	useEffect(() => {
		const ours = () => close();
		open.set(session, ours);
		changed();
		return () => {
			if (open.get(session) === ours) open.delete(session);
			changed();
		};
	}, [session]);
	return null;
}

/** A side entry's pane is named after its part. */
const isOurs = (pane: string) => pane.endsWith(`:${GithubPaneToken.part}`);

export function FollowProject({ session, open: openTab }: SideCommandsProps<undefined>) {
	const at = useLocate({ kind: "workspace", workspace: session });
	const project = at.kind === "ready" ? at.path.findLast(({ kind }) => kind === Project.name)?.workspace : undefined;
	if (project === undefined) return null;
	return (
		<Follow
			key={`${project}\n${session}`}
			openTab={() => openTab(undefined, { focus: false })}
			project={project}
			session={session}
		/>
	);
}

function Follow({
	project,
	session,
	openTab,
}: {
	readonly project: WorkspaceId;
	readonly session: SessionId;
	readonly openTab: () => void;
}) {
	const [shown, setShown] = usePageSlot(ShownInProject, project);
	const isOpen = useSyncExternalStore(watch, () => open.has(session));
	const before = useRef<boolean>(undefined);
	const follow = useEffectEvent((drawn: boolean) => {
		const was = before.current;
		// As the session comes, its tab may have said so since this was drawn.
		const now = was === undefined ? open.has(session) : drawn;
		before.current = now;
		if (was === undefined && shown !== null) {
			// The session comes: its tabs become the project's.
			if (shown && !now) openTab();
			if (!shown && now) open.get(session)?.();
		} else if (now !== (was ?? false) && now !== shown) setShown(now);
	});
	useEffect(() => follow(isOpen), [isOpen]);
	return null;
}
