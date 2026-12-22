// The panel for the whole Pi: opened in one session it is open in every one, closed in one it is closed in all. A
// session's tabs are its own, so two parts that draw nothing keep it: `OpenTab`, there exactly while the tab is open,
// and `Follow`, there while a session shows. Kept in the browser, as its tabs are.

import type { SessionId } from "@earendil-works/pi-roam/v1";
import { usePageSlot } from "@earendil-works/pi-roam/v1/web";
import { useSessionTabs } from "@earendil-works/pi-roam/v1/web/coding";
import type { SideCommandsProps, SideTabNameProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { useEffect, useEffectEvent, useRef, useSyncExternalStore } from "react";
import { OnPage, PanelShown, UsagePaneToken } from "./contract.web.ts";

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
const isOurs = (pane: string) => pane.endsWith(`:${UsagePaneToken.part}`);

/** In every session's view, whether the panel is open there or not; it also tells the sidebar which one is on the page. */
export function InSession({ session, conversation, open: openTab }: SideCommandsProps<undefined>) {
	const [, setOn] = usePageSlot(OnPage);
	useEffect(() => {
		const on = { session, conversation };
		setOn(on);
		// Another session's may have come before this one goes.
		return () => setOn((now) => (now === on ? null : now));
	}, [session, conversation, setOn]);
	return <Follow key={session} openTab={() => openTab(undefined, { focus: false })} session={session} />;
}

function Follow({ session, openTab }: { readonly session: SessionId; readonly openTab: () => void }) {
	const [shown, setShown] = usePageSlot(PanelShown);
	const isOpen = useSyncExternalStore(watch, () => open.has(session));
	const before = useRef<boolean>(undefined);
	const follow = useEffectEvent((drawn: boolean) => {
		const was = before.current;
		// As the session comes, its tab may have said so since this was drawn.
		const now = was === undefined ? open.has(session) : drawn;
		before.current = now;
		if (was === undefined && shown !== null) {
			// The session comes: it gets the panel as it was last left in another.
			if (shown && !now) openTab();
			if (!shown && now) open.get(session)?.();
		} else if (now !== (was ?? false) && now !== shown) setShown(now);
	});
	useEffect(() => follow(isOpen), [isOpen]);
	return null;
}
