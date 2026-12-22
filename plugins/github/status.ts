// GitHub's own state (githubstatus.com), one answer a minute for every pane. The request carries nothing of anyone's.

import type { SiteStatus } from "./contract.ts";

const URL_ = "https://www.githubstatus.com/api/v2/status.json";
const FRESH_MS = 60_000;
const TIMEOUT_MS = 10_000;
const KNOWN: readonly SiteStatus[] = ["none", "minor", "major", "critical", "maintenance"];

export function siteStatus(ask: typeof fetch = fetch): () => Promise<SiteStatus> {
	let latest: { readonly at: number; readonly status: Promise<SiteStatus> } | undefined;
	const read = async (): Promise<SiteStatus> => {
		try {
			const answer = await ask(URL_, { signal: AbortSignal.timeout(TIMEOUT_MS) });
			if (!answer.ok) return "unknown";
			const said = (await answer.json()) as { readonly status?: { readonly indicator?: unknown } } | null;
			return KNOWN.find((known) => known === said?.status?.indicator) ?? "unknown";
		} catch {
			return "unknown";
		}
	};
	return () => {
		if (latest === undefined || Date.now() - latest.at > FRESH_MS) latest = { at: Date.now(), status: read() };
		return latest.status;
	};
}
