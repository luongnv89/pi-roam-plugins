// The accounts as a page follows them, and other values it asks for again and again: at once, then every so often while
// the page is visible, one ask at a time; the last answer stays while the next is out, also from one session to the next.

import { type Context, type SessionId, withAbortSignal } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { type Held, type SlotValue, useAction, usePageSlot } from "@earendil-works/pi-roam/v1/web";
import { useConversationLocation } from "@earendil-works/pi-roam/v1/web/sessions";
import { useCallback, useEffect, useEffectEvent } from "react";
import type { MccUsage, Usage } from "./contract.ts";
import { Polled, Refreshed } from "./contract.web.ts";

export type Server = Held<typeof MccUsage, readonly []>["plain"];

/** `load`'s last answer, everywhere on the page that asks for the same `subject`. */
export function usePolled<T extends SlotValue>(
	subject: string | undefined,
	every: number,
	load: (ctx: Context) => Promise<T>,
): T | undefined {
	const { overlap } = useAction();
	const [answer, setAnswer] = usePageSlot(Polled, subject);
	const ask = useEffectEvent((signal: AbortSignal) => overlap((ctx) => load(withAbortSignal(signal, ctx))));
	useEffect(() => {
		if (subject === undefined) return;
		const gone = new AbortController();
		let asking = false;
		const poll = async () => {
			if (asking || document.hidden) return;
			asking = true;
			const result = await ask(gone.signal);
			asking = false;
			// A failed ask (the server restarting) keeps the last answer.
			if (!gone.signal.aborted && result.kind === "done") setAnswer(result.value);
		};
		void poll();
		const timer = setInterval(poll, every);
		document.addEventListener("visibilitychange", poll);
		return () => {
			gone.abort();
			clearInterval(timer);
			document.removeEventListener("visibilitychange", poll);
		};
	}, [subject, every, setAnswer]);
	// A subject's answers all come from here, by the one `load` it has.
	return subject === undefined || answer === null ? undefined : (answer as T);
}

const READ_MS = 30_000;
export const STATUS_MS = 60_000;

/**
 * The account of the folder `conversation` works in, `session`'s main one without; `""`: none, or a folder of another
 * device.
 */
export function useHere(server: Server, session: SessionId, conversation?: ConversationKey): string {
	const where = useConversationLocation(session, conversation);
	const at = where.kind === "ready" ? where.chosen : null;
	const subject = at === null ? undefined : `here\n${at.machine}\n${at.folder}`;
	return usePolled(subject, READ_MS, (ctx) => server.here({ machine: at!.machine, folder: at!.folder }, ctx)) ?? "";
}

export type UsageShown = {
	readonly usage: Usage | undefined;
	readonly refresh: () => void;
	readonly refreshing: boolean;
	/** Why the last refresh failed, until one succeeds. */
	readonly error: string | undefined;
};

export function useUsage(server: Server | undefined): UsageShown {
	const read = usePolled(server === undefined ? undefined : "usage", READ_MS, async (ctx) => ({
		at: Date.now(),
		usage: await server!.read({}, ctx),
	}));
	const [refreshed, setRefreshed] = usePageSlot(Refreshed);
	const { run, pending, error } = useAction();
	const refresh = useCallback(async () => {
		if (server === undefined) return;
		const result = await run((ctx) => server.refresh({}, ctx));
		if (result.kind === "done") setRefreshed({ at: Date.now(), usage: result.value });
	}, [server, run, setRefreshed]);
	const newest = refreshed !== null && refreshed.at > (read?.at ?? 0) ? refreshed : read;
	return { usage: newest?.usage, refresh: () => void refresh(), refreshing: pending, error };
}
