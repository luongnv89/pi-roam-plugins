// A value the page asks the server for again and again: at once, then every `every` ms while the page is visible. One ask
// at a time; the last answer stays while the next is out, and goes when `subject` changes. `failed`, if given, is the
// answer while no ask succeeded: without it, a failed ask looks like one still out.
import { type Context, withAbortSignal } from "@earendil-works/pi-roam/v1";
import { useAction } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useEffectEvent, useState } from "react";

export function usePolled<T>(
	subject: string | undefined,
	every: number,
	load: (ctx: Context) => Promise<T>,
	failed?: T,
): T | undefined {
	const action = useAction();
	const [answer, setAnswer] = useState<{ readonly subject: string; readonly value: T }>();
	const ask = useEffectEvent((signal: AbortSignal) => action.overlap((ctx) => load(withAbortSignal(signal, ctx))));
	useEffect(() => {
		if (subject === undefined) return;
		const gone = new AbortController();
		let asked = false;
		let asking = false;
		const poll = async () => {
			// The first ask goes out in a hidden page too: the answer is there once the page is shown.
			if (asking || (asked && document.hidden)) return;
			asked = true;
			asking = true;
			const result = await ask(gone.signal);
			asking = false;
			if (gone.signal.aborted) return;
			if (result.kind === "done") setAnswer({ subject, value: result.value });
			// A failed ask (the server restarting) keeps the last answer.
			else if (failed !== undefined)
				setAnswer((last) => (last?.subject === subject ? last : { subject, value: failed }));
		};
		void poll();
		const timer = setInterval(poll, every);
		document.addEventListener("visibilitychange", poll);
		return () => {
			gone.abort();
			clearInterval(timer);
			document.removeEventListener("visibilitychange", poll);
		};
	}, [subject, every, failed]);
	return answer !== undefined && answer.subject === subject ? answer.value : undefined;
}
