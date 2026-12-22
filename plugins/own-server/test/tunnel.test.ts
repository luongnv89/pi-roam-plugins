// The tunnel's process with a stand-in for ssh (a script first in PATH): online only once the server listens, ssh's
// words turned into a problem, and ssh gone when the tunnel is stopped or the process holding it is killed.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { caddySite, hostOf, portOf, targetOf } from "../own.ts";
import { reachOf } from "../reach.ts";
import { problemOf, runTunnel, tunnelArguments } from "../tunnel.ts";

const SETUP = { target: "me@server", port: 18790 };
const never = () => new AbortController().signal;

let folder: string;
const path = process.env.PATH;
beforeEach(() => {
	folder = mkdtempSync(join(tmpdir(), "own-server-"));
	process.env.PATH = `${folder}:${path}`;
});
afterEach(() => {
	process.env.PATH = path;
	rmSync(folder, { recursive: true, force: true });
});

/** Puts `script` in ssh's place. */
function ssh(script: string): void {
	writeFileSync(join(folder, "ssh"), `#!/bin/sh\n${script}\n`);
	chmodSync(join(folder, "ssh"), 0o755);
}

const PID = () => join(folder, "pid");
const LISTENS = `echo $$ > "$(dirname "$0")/pid"
echo "debug1: remote forward success for: listen 127.0.0.1:18790, connect 127.0.0.1:1" >&2
exec sleep 60`;

function alive(pid: number): boolean {
	try {
		process.kill(pid, 0);
		return true;
	} catch {
		return false;
	}
}

async function until(done: () => boolean, what: string): Promise<void> {
	for (let i = 0; i < 200; i++) {
		if (done()) return;
		await sleep(25);
	}
	assert.fail(`never: ${what}`);
}

describe("the tunnel", () => {
	it("is online once the server listens, and takes ssh along when stopped", async () => {
		ssh(LISTENS);
		const stop = new AbortController();
		let online = false;
		const listening = () => {
			online = true;
		};
		const running = runTunnel(SETUP, 1, listening, stop.signal);
		await until(() => online, "online");
		const pid = Number(readFileSync(PID(), "utf8"));
		assert.ok(alive(pid));
		stop.abort();
		await running;
		await until(() => !alive(pid), "ssh gone");
	});

	it("says what ssh said when it fails, without its debug lines", async () => {
		ssh(`echo "debug1: Connecting" >&2; echo "me@server: Permission denied (publickey)." >&2; exit 255`);
		const end = await runTunnel(SETUP, 1, () => assert.fail("not online"), never());
		assert.deepEqual(end, { problem: "auth", details: "me@server: Permission denied (publickey)." });
	});

	it("leaves no ssh behind when the process holding it is killed", async () => {
		ssh(LISTENS);
		const code = `import { runTunnel } from ${JSON.stringify(new URL("../tunnel.ts", import.meta.url).href)};
			await runTunnel(${JSON.stringify(SETUP)}, 1, () => {}, new AbortController().signal);`;
		const holder = spawn(process.execPath, ["--input-type=module", "-e", code], { stdio: "ignore" });
		await until(() => existsSync(PID()) && readFileSync(PID(), "utf8").trim() !== "", "ssh runs");
		const pid = Number(readFileSync(PID(), "utf8"));
		holder.kill("SIGKILL");
		await until(() => !alive(pid), "ssh gone");
	});

	it("listens on the server's loopback only, and ends the options before the destination", () => {
		const args = tunnelArguments(SETUP, 8799);
		assert.equal(args[args.indexOf("-R") + 1], "127.0.0.1:18790:127.0.0.1:8799");
		assert.deepEqual(args.slice(-2), ["--", "me@server"]);
	});

	it("knows ssh's failures", () => {
		assert.equal(problemOf("Host key verification failed."), "hostKey");
		assert.equal(problemOf("Error: remote port forwarding failed for listen port 18790"), "portTaken");
		assert.equal(problemOf("ssh: Could not resolve hostname x: nodename nor servname provided"), "unreachable");
		assert.equal(problemOf("something new"), "other");
	});
});

describe("the fields", () => {
	it("take an SSH destination, never an option", () => {
		assert.equal(targetOf(" me@server.example.com "), "me@server.example.com");
		assert.equal(targetOf("my-alias"), "my-alias");
		for (const bad of ["", "-oProxyCommand=x", "me@-x", "a b", "a;b", "me@"]) assert.equal(targetOf(bad), undefined);
	});

	it("take a host name as a browser sends it, and a port", () => {
		assert.equal(hostOf("https://Pi.Example.com/x"), "pi.example.com");
		assert.equal(hostOf("pi.example.com:8443"), "pi.example.com:8443");
		for (const bad of ["", "localhost", "a b.c", "pi.example.com{"]) assert.equal(hostOf(bad), undefined);
		assert.equal(portOf("18790"), 18790);
		for (const bad of ["80", "70000", "1e4", ""]) assert.equal(portOf(bad), undefined);
	});

	it("make the Caddy site", () => {
		assert.equal(
			caddySite({ host: "pi.example.com", port: 18790 }),
			"pi.example.com {\n\treverse_proxy 127.0.0.1:18790\n}",
		);
	});
});

describe("the reach check", () => {
	const asked = (answer: () => Response) =>
		reachOf("pi.example.com", "/x", "word", never(), (async () => answer()) as typeof fetch);

	it("passes only this Pi's own word", async () => {
		assert.deepEqual(await asked(() => Response.json({ word: "word" })), { reach: "ok" });
		assert.equal(((await asked(() => Response.json({ word: "else" }))) as { problem: string }).problem, "other");
		assert.equal(((await asked(() => new Response("<html>"))) as { problem: string }).problem, "other");
	});

	it("tells a proxy without its tunnel from a refused Host and no network", async () => {
		assert.equal(((await asked(() => new Response("", { status: 502 }))) as { problem: string }).problem, "gateway");
		assert.equal(((await asked(() => new Response("", { status: 403 }))) as { problem: string }).problem, "refused");
		const failed = await asked(() => {
			throw new TypeError("fetch failed", { cause: new Error("getaddrinfo ENOTFOUND pi.example.com") });
		});
		assert.deepEqual(failed, {
			reach: "failed",
			problem: "network",
			details: "getaddrinfo ENOTFOUND pi.example.com",
		});
	});
});
