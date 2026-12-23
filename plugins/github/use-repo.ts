// The repository as the pane shows it: read as it opens, every two minutes while the page is visible, and when asked.
// The last answer stays while the next is out. What was merged or closed here leaves at once, also from a read that
// was already under way. In another session of the same folder the list is there at once, and read anew. A read that fails keeps the list there was, and what it holds: checked issues, an open question.

import { type Context, withAbortSignal } from "@earendil-works/pi-roam/v1";
import { useAction, usePageSlot } from "@earendil-works/pi-roam/v1/web";
import { useCallback, useEffect, useEffectEvent, useMemo, useState } from "react";
import type { RepoRead } from "./contract.ts";
import { LastRead } from "./contract.web.ts";
import type { List } from "./preferences.ts";

const EVERY_MS = 120_000;

export type RepoShown = {
	/** `undefined` until the first answer. */
	readonly read: RepoRead | undefined;
	/** Why the site refused the newest read, under an older `read` still shown. */
	readonly problem: string | undefined;
	/** Why the newest read got no answer at all. */
	readonly error: string | undefined;
	readonly reading: boolean;
	readonly refresh: () => void;
	/** Takes `number` out of `list`, then reads again. */
	readonly remove: (list: List, number: number) => void;
};

type Answer = { readonly asked: number; readonly read: RepoRead; readonly problem?: string };
/** The reads asked for so far, and what was taken out: up to the read `before`, an answer may still hold it. */
type Asks = { readonly asked: number; readonly gone: readonly Gone[] };
type Gone = { readonly list: List; readonly number: number; readonly before: number };

/** The repository `place` (a machine and a folder) is in, as `load` reads it. */
export function useRepo(place: string, load: (ctx: Context) => Promise<RepoRead>): RepoShown {
	const action = useAction();
	// One state: a row is taken out as of the newest read, also one asked for while its merge or close was out.
	const [{ asked, gone }, setAsks] = useState<Asks>({ asked: 0, gone: [] });
	const [last, setLast] = usePageSlot(LastRead, place);
	const [answer, setAnswer] = useState<Answer | undefined>(last === null ? undefined : { asked: -1, read: last });
	// Its own, not the action's: a superseded read is aborted, and that is no failure to show.
	const [error, setError] = useState<string>();
	const ask = useEffectEvent((signal: AbortSignal) => action.overlap((ctx) => load(withAbortSignal(signal, ctx))));
	useEffect(() => {
		const superseded = new AbortController();
		void ask(superseded.signal).then((result) => {
			if (superseded.signal.aborted) return;
			if (result.kind === "failed") return setError(result.error);
			const read = result.value;
			setError(undefined);
			setAnswer((now) =>
				read.kind === "failed" && now?.read.kind === "ready" ? { ...now, problem: read.details } : { asked, read },
			);
		});
		return () => superseded.abort();
	}, [asked]);
	const refresh = useCallback(() => setAsks((now) => ({ ...now, asked: now.asked + 1 })), []);
	useEffect(() => {
		const timer = setInterval(() => {
			if (!document.hidden) refresh();
		}, EVERY_MS);
		return () => clearInterval(timer);
	}, [refresh]);
	const read = useMemo((): RepoRead | undefined => {
		if (answer?.read.kind !== "ready") return answer?.read;
		const { repo } = answer.read;
		const left = (list: List) => (item: { readonly number: number }) =>
			!gone.some((each) => each.list === list && each.number === item.number && answer.asked <= each.before);
		return {
			kind: "ready",
			repo: { ...repo, pulls: repo.pulls.filter(left("pulls")), issues: repo.issues.filter(left("issues")) },
		};
	}, [answer, gone]);
	useEffect(() => {
		if (read?.kind === "ready") setLast(read);
	}, [read, setLast]);
	const remove = useCallback((list: List, number: number) => {
		setAsks((now) => ({ asked: now.asked + 1, gone: [...now.gone, { list, number, before: now.asked }] }));
	}, []);
	return { read, problem: answer?.problem, error, reading: action.pending, refresh, remove };
}
