// A value the page asks the server for again and again: at once, then every `every` ms while the page is visible. One ask
// at a time; the last answer stays while the next is out, and goes when `subject` changes.
import { type Context, withAbortSignal } from "@earendil-works/pi-roam/v1";
import { useAction } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useEffectEvent, useState } from "react";

export function usePolled<T>(
	subject: string | undefined,
	every: number,
	load: (ctx: Context) => Promise<T>,
): T | undefined {
	const action = useAction();
	const [answer, setAnswer] = useState<{ readonly subject: string; readonly value: T }>();
	const ask = useEffectEvent((signal: AbortSignal) => action.overlap((ctx) => load(withAbortSignal(signal, ctx))));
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
			if (!gone.signal.aborted && result.kind === "done") setAnswer({ subject, value: result.value });
		};
		void poll();
		const timer = setInterval(poll, every);
		document.addEventListener("visibilitychange", poll);
		return () => {
			gone.abort();
			clearInterval(timer);
			document.removeEventListener("visibilitychange", poll);
		};
	}, [subject, every]);
	return answer !== undefined && answer.subject === subject ? answer.value : undefined;
}
