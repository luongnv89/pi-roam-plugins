// Whether the public address reaches this Pi, seen from here: it asks the host name over https for a word only this
// run of the Pi knows, so a stale site, another Pi or a proxy's error page never passes.

import type { Reach } from "./contract.ts";

const TIMEOUT_MS = 10_000;

/** Asks `https://<host><path>` for `word`; `ask` stands in for `fetch` in tests. */
export async function reachOf(
	host: string,
	path: string,
	word: string,
	signal: AbortSignal,
	ask: typeof fetch = fetch,
): Promise<Reach> {
	let response: Response;
	let text: string;
	try {
		response = await ask(`https://${host}${path}`, {
			cache: "no-store",
			redirect: "manual",
			signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]),
		});
		text = (await response.text()).slice(0, 10_000);
	} catch (error) {
		return { reach: "failed", problem: "network", details: wordsOf(error) };
	}
	if (response.ok && answers(text, word)) return { reach: "ok" };
	const details = `https://${host} answered ${response.status}`;
	if (response.status >= 502 && response.status <= 504) return { reach: "failed", problem: "gateway", details };
	if (response.status === 403 || response.status === 421) return { reach: "failed", problem: "refused", details };
	return { reach: "failed", problem: "other", details };
}

/** Whether `text` is the probe's answer with `word`. */
function answers(text: string, word: string): boolean {
	try {
		return (JSON.parse(text) as { word?: unknown } | null)?.word === word;
	} catch {
		return false;
	}
}

/** `fetch` says only "fetch failed": its cause has the words (a DNS name, a certificate). */
function wordsOf(error: unknown): string {
	const cause = error instanceof Error && error.cause instanceof Error ? error.cause : error;
	return cause instanceof Error ? cause.message || cause.name : String(cause);
}
