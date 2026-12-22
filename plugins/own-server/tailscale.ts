// Tailscale's command line on this device: whether it is connected and under which name, and one https address of the
// tailnet forwarding to the Pi (`tailscale serve`). Never Funnel, which would be the public internet, and never over an
// address somebody already serves something else on.

import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { delimiter, join } from "node:path";
import type { DeviceProblem } from "./contract.ts";

/** Where Tailscale's program is when it is not in `PATH`: an app started from the Dock has a short one. */
const PROGRAMS = [
	"/Applications/Tailscale.app/Contents/MacOS/Tailscale",
	"/opt/homebrew/bin/tailscale",
	"/usr/local/bin/tailscale",
	"/usr/bin/tailscale",
];

/** The https ports tried, in order; the first makes the shortest address. */
const PORTS = [443, 8443, 10443] as const;

const TIMEOUT_MS = 20_000;

/** Why this device can't be reached over Tailscale, with Tailscale's own words. */
export class TailscaleError extends Error {
	readonly problem: DeviceProblem;
	constructor(problem: DeviceProblem, details = "") {
		super(details);
		this.problem = problem;
	}
}

/** Runs Tailscale with the arguments given; its output. */
export type Run = (args: readonly string[], signal: AbortSignal) => Promise<string>;

/** Runs the Tailscale installed here. */
export const runTailscale: Run = (args, signal) => {
	const program = [...inPath(process.env.PATH ?? ""), ...PROGRAMS].find((path) => existsSync(path));
	if (program === undefined) return Promise.reject(new TailscaleError("missing"));
	return new Promise((resolve, reject) => {
		execFile(
			program,
			[...args],
			// The macOS app's program opens its window instead without this.
			{ env: { ...process.env, TAILSCALE_BE_CLI: "1" }, timeout: TIMEOUT_MS, signal, maxBuffer: 32 * 1024 * 1024 },
			(error, stdout, stderr) =>
				error === null
					? resolve(stdout)
					: reject(new TailscaleError("failed", `${stderr}\n${stdout}`.trim().slice(0, 2_000) || error.message)),
		);
	});
};

/** `tailscale` in each folder of `path`. */
function inPath(path: string): string[] {
	return path
		.split(delimiter)
		.filter((folder) => folder !== "")
		.map((folder) => join(folder, "tailscale"));
}

type Status = {
	readonly BackendState?: string;
	readonly Self?: { readonly DNSName?: string };
	readonly CertDomains?: readonly string[] | null;
};

type Serve = {
	readonly TCP?: Readonly<Record<string, unknown>>;
	readonly Web?: Readonly<
		Record<string, { readonly Handlers?: Readonly<Record<string, { readonly Proxy?: string }>> }>
	>;
	readonly AllowFunnel?: Readonly<Record<string, boolean>>;
};

/** An address this plugin made: its host name as a browser sends it, and what it forwards to. */
export type Served = { readonly host: string; readonly proxy: string };

/**
 * Makes sure an https address of the tailnet forwards to `port` here, and answers it. `last`: the one made before,
 * which is this plugin's to change when the Pi's port did.
 */
export async function serve(port: number, last: Served | null, signal: AbortSignal, run: Run): Promise<Served> {
	const status = read<Status>(await run(["status", "--json"], signal));
	if (status.BackendState !== "Running") throw new TailscaleError("stopped", status.BackendState ?? "");
	const name = status.Self?.DNSName?.replace(/\.$/, "").toLowerCase();
	if (!name || !status.CertDomains?.some((domain) => domain.toLowerCase() === name))
		throw new TailscaleError("noHttps");
	const now = read<Serve>(await run(["serve", "status", "--json"], signal));
	const proxy = `http://127.0.0.1:${port}`;
	const hostAt = (https: number) => (https === 443 ? name : `${name}:${https}`);
	const free = PORTS.find((https) => {
		if (now.AllowFunnel?.[`${name}:${https}`]) return false;
		if (now.TCP?.[https] === undefined) return true;
		const at = proxyAt(now, `${name}:${https}`);
		return at !== undefined && (at === proxy || (last !== null && last.host === hostAt(https) && last.proxy === at));
	});
	if (free === undefined) throw new TailscaleError("taken");
	if (proxyAt(now, `${name}:${free}`) !== proxy) await run(["serve", "--bg", `--https=${free}`, proxy], signal);
	return { host: hostAt(free), proxy };
}

/** Takes `served` away again, if it still forwards where this plugin made it forward. */
export async function unserve(served: Served, signal: AbortSignal, run: Run): Promise<void> {
	const now = read<Serve>(await run(["serve", "status", "--json"], signal));
	const [name, https = "443"] = served.host.split(":");
	if (proxyAt(now, `${name}:${https}`) !== served.proxy) return;
	await run(["serve", `--https=${https}`, "off"], signal);
}

/** Where the address `at` forwards to, when that is all it serves. */
function proxyAt(serve: Serve, at: string): string | undefined {
	const handlers = serve.Web?.[at]?.Handlers ?? {};
	return Object.keys(handlers).length === 1 ? handlers["/"]?.Proxy : undefined;
}

function read<T>(text: string): T {
	try {
		return (JSON.parse(text) ?? {}) as T;
	} catch {
		throw new TailscaleError("failed", text.slice(0, 500));
	}
}
