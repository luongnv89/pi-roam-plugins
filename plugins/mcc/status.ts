// Claude Code's own state (status.claude.com), one answer a minute for every page. The request carries nothing of
// anyone's.

import type { ServiceStatus } from "./contract.ts";

const ADDRESS = "https://status.claude.com/api/v2/components.json";
const COMPONENT = "claude code";
const FRESH_MS = 60_000;
const TIMEOUT_MS = 10_000;
const KNOWN: readonly ServiceStatus[] = [
	"operational",
	"degraded_performance",
	"partial_outage",
	"major_outage",
	"under_maintenance",
];

export function serviceStatus(): () => Promise<ServiceStatus> {
	let latest: { readonly at: number; readonly status: Promise<ServiceStatus> } | undefined;
	const read = async (): Promise<ServiceStatus> => {
		try {
			const answer = await fetch(ADDRESS, { signal: AbortSignal.timeout(TIMEOUT_MS) });
			if (!answer.ok) return "unknown";
			const said = (await answer.json()) as { readonly components?: unknown } | null;
			const components = Array.isArray(said?.components) ? said.components : [];
			const ours = components.find(
				({ name }) => typeof name === "string" && name.trim().toLowerCase() === COMPONENT,
			);
			return KNOWN.find((known) => known === ours?.status) ?? "unknown";
		} catch {
			return "unknown";
		}
	};
	return () => {
		if (latest === undefined || Date.now() - latest.at > FRESH_MS) latest = { at: Date.now(), status: read() };
		return latest.status;
	};
}
