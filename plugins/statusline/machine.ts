// This device's load and name.
import os from "node:os";
import type { SystemLoad } from "./contract.ts";

type CpuTimes = { readonly at: number; readonly idle: number; readonly total: number };

function cpuTimes(): CpuTimes {
	let idle = 0;
	let total = 0;
	for (const { times } of os.cpus()) {
		idle += times.idle;
		total += times.user + times.nice + times.sys + times.idle + times.irq;
	}
	return { at: Date.now(), idle, total };
}

/** A host name as people say it: without the `.local` macOS adds. */
export function hostName(name: string): string {
	return name.replace(/\.local$/i, "");
}

/** The busy share between two samples, in percent. */
export function cpuPercent(from: Omit<CpuTimes, "at">, to: Omit<CpuTimes, "at">): number | undefined {
	const total = to.total - from.total;
	if (total <= 0) return undefined;
	return Math.min(100, Math.max(0, (100 * (total - (to.idle - from.idle))) / total));
}

/** How long one measure answers every page, and how old a sample may be to measure from. */
const FRESH_MS = 5_000;
const STALE_MS = 30_000;
const SAMPLE_MS = 500;

/** Reads this device's load, one measure shared by every page that asks. */
export function systemLoad(): () => Promise<SystemLoad> {
	let sample: CpuTimes | undefined;
	let latest: { readonly at: number; readonly load: Promise<SystemLoad> } | undefined;
	const measure = async (): Promise<SystemLoad> => {
		let from = sample;
		if (from === undefined || Date.now() - from.at > STALE_MS) {
			from = cpuTimes();
			await new Promise((resolve) => setTimeout(resolve, SAMPLE_MS));
		}
		sample = cpuTimes();
		const cpu = cpuPercent(from, sample);
		// Not `os.freemem()`: macOS keeps it near zero, counting the cache it would give back as used.
		const memory = 100 * (1 - process.availableMemory() / os.totalmem());
		return cpu === undefined ? { memory } : { cpu, memory };
	};
	return () => {
		if (latest === undefined || Date.now() - latest.at > FRESH_MS) latest = { at: Date.now(), load: measure() };
		return latest.load;
	};
}
