// This device's load, one measure shared by every page that asks: processor, memory, disk space, and how fast its
// network and disks move bytes. From the system's own programs on macOS and `/proc` on Linux; what can't be read is
// `null`. Ported from rex-extensions' mcc panel.

import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile, statfs } from "node:fs/promises";
import os from "node:os";
import type { Load } from "./contract.ts";
import { type Bytes, diskstats, ioreg, meminfo, netDev, netstat, vmStat } from "./system.ts";

const FRESH_MS = 4_000;
/** Older counters would average over a long pause. */
const STALE_MS = 30_000;
const SAMPLE_MS = 500;
const TIMEOUT_MS = 4_000;

type Sample = {
	readonly at: number;
	readonly cpu: Bytes;
	readonly memory: Load["memory"];
	readonly disk: Load["disk"];
	readonly network: Bytes | null;
	readonly storage: Bytes | null;
};

export function deviceLoad(): () => Promise<Load> {
	let sample: Sample | undefined;
	let latest: { readonly at: number; readonly load: Promise<Load> } | undefined;
	const measure = async (): Promise<Load> => {
		let from = sample;
		if (from === undefined || Date.now() - from.at > STALE_MS) {
			from = await take();
			await new Promise((resolve) => setTimeout(resolve, SAMPLE_MS));
		}
		const to = await take();
		sample = to;
		const [busy, idle] = rate(from.cpu, to.cpu, 1_000);
		const seconds = to.at - from.at;
		const network = from.network && to.network ? rate(from.network, to.network, seconds) : null;
		const storage = from.storage && to.storage ? rate(from.storage, to.storage, seconds) : null;
		return {
			cpu: busy + idle > 0 ? (100 * busy) / (busy + idle) : null,
			memory: to.memory,
			disk: to.disk,
			network: network && { received: network[0], sent: network[1] },
			storage: storage && { read: storage[0], written: storage[1] },
			online: online(),
		};
	};
	return () => {
		if (latest === undefined || Date.now() - latest.at > FRESH_MS) latest = { at: Date.now(), load: measure() };
		return latest.load;
	};
}

/** What was added to each counter per second over `ms`; one that went back (a disk gone) added nothing. */
export function rate(from: Bytes, to: Bytes, ms: number): Bytes {
	const each = (index: 0 | 1) => (ms <= 0 ? 0 : (Math.max(0, to[index] - from[index]) * 1_000) / ms);
	return [each(0), each(1)];
}

async function take(): Promise<Sample> {
	const [memory, network, storage] = process.platform === "darwin" ? await onMac() : await onLinux();
	const disk = await diskSpace();
	let idle = 0;
	let busy = 0;
	for (const { times } of os.cpus()) {
		idle += times.idle;
		busy += times.user + times.nice + times.sys + times.irq;
	}
	return { at: Date.now(), cpu: [busy, idle], memory, disk, network, storage };
}

type Measured = readonly [memory: Load["memory"], network: Bytes | null, storage: Bytes | null];

async function onMac(): Promise<Measured> {
	const [pages, interfaces, disks] = await Promise.all([
		output("/usr/bin/vm_stat", []),
		output("/usr/sbin/netstat", ["-ibn"]),
		output("/usr/sbin/ioreg", ["-r", "-c", "IOBlockStorageDevice", "-l", "-w0", "-d2"]),
	]);
	return [vmStat(pages, os.totalmem()), netstat(interfaces), ioreg(disks)];
}

async function onLinux(): Promise<Measured> {
	const text = (file: string) => readFile(file, "utf8").catch(() => "");
	const [memory, interfaces, disks] = await Promise.all([
		text("/proc/meminfo"),
		text("/proc/net/dev"),
		text("/proc/diskstats"),
	]);
	const virtual = (name: string) => existsSync(`/sys/devices/virtual/net/${name}`);
	return [meminfo(memory), netDev(interfaces, virtual), diskstats(disks)];
}

function output(program: string, args: readonly string[]): Promise<string> {
	return new Promise((resolve) => {
		execFile(program, [...args], { timeout: TIMEOUT_MS, maxBuffer: 8 * 1024 * 1024 }, (error, stdout) =>
			resolve(error === null ? stdout : ""),
		);
	});
}

/** The disk the system runs from; on macOS the whole container, as Finder counts it. */
async function diskSpace(): Promise<Load["disk"]> {
	try {
		const { bsize, blocks, bfree } = await statfs("/");
		return blocks > 0 ? { used: (blocks - bfree) * bsize, total: blocks * bsize } : null;
	} catch {
		return null;
	}
}

/** Whether this device is on a network: it has an address other than its own loopback and link-local ones. Asks nobody. */
function online(): boolean {
	return Object.values(os.networkInterfaces()).some((addresses) =>
		(addresses ?? []).some(({ internal, address }) => !internal && !/^(169\.254\.|fe[89ab])/i.test(address)),
	);
}
