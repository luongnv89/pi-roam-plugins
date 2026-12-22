// The whole way with a real sshd and a real Pi: the owner turns it on, the host name is answered through the tunnel
// and an invite link opens there; turned off, the tunnel is gone and the host name is refused.
import assert from "node:assert/strict";
import { type ChildProcess, execFileSync, spawn } from "node:child_process";
import { chmodSync, copyFileSync, existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { get } from "node:http";
import { createServer } from "node:net";
import { tmpdir, userInfo } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import {
	BACKGROUND_CONTEXT as context,
	PI_WORKSPACE,
	until,
	Workspace,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { OneThing } from "@earendil-works/pi-roam/v1/server";
import { owner as machineOwner, type TestServer, testServer, within } from "@earendil-works/pi-roam/v1/testing";
import { type OwnServerId, OwnServerKind } from "../contract.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const SSHD = "/usr/sbin/sshd";
const HOST = "pi.own-server.invalid";

let folder: string;
let sshd: ChildProcess;
let t: TestServer;
const path = process.env.PATH;

/** A port nobody listens on now. */
async function freePort(): Promise<number> {
	const server = createServer();
	await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
	const { port } = server.address() as { port: number };
	await new Promise((resolve) => server.close(resolve));
	return port;
}

/** The status and body of `GET path` at `port` with `Host: host`; `undefined` when nothing listens. */
function ask(port: number, host: string, path: string): Promise<{ status: number; body: string } | undefined> {
	return new Promise((resolve) => {
		get({ host: "127.0.0.1", port, path, headers: { host }, agent: false }, (response) => {
			let body = "";
			response.setEncoding("utf8");
			response.on("data", (chunk: string) => {
				body += chunk;
			});
			response.on("end", () => resolve({ status: response.statusCode ?? 0, body }));
			response.on("error", () => resolve(undefined));
		}).on("error", () => resolve(undefined));
	});
}

const skip = existsSync(SSHD) ? false : "no sshd here";

beforeEach(async () => {
	if (skip) return;
	folder = mkdtempSync(join(tmpdir(), "own-server-e2e-"));
	const at = (name: string) => join(folder, name);
	const sshPort = await freePort();
	for (const key of ["host", "me"])
		execFileSync("ssh-keygen", ["-q", "-t", "ed25519", "-N", "", "-f", at(key)], { stdio: "ignore" });
	copyFileSync(at("me.pub"), at("authorized"));
	writeFileSync(
		at("sshd_config"),
		`Port ${sshPort}\nListenAddress 127.0.0.1\nHostKey "${at("host")}"\nAuthorizedKeysFile "${at("authorized")}"\nStrictModes no\nPidFile none\nUsePAM no\nPasswordAuthentication no\n`,
	);
	writeFileSync(
		at("ssh_config"),
		`Host mine\n  HostName 127.0.0.1\n  Port ${sshPort}\n  User ${userInfo().username}\n  IdentityFile "${at("me")}"\n  IdentitiesOnly yes\n  IdentityAgent none\n  StrictHostKeyChecking accept-new\n  UserKnownHostsFile "${at("known")}"\n`,
	);
	writeFileSync(at("ssh"), `#!/bin/sh\nexec /usr/bin/ssh -F "${at("ssh_config")}" "$@"\n`);
	chmodSync(at("ssh"), 0o755);
	process.env.PATH = `${folder}:${path}`;
	sshd = spawn(SSHD, ["-D", "-e", "-f", at("sshd_config")], { stdio: "ignore" });
	t = await testServer({ plugins: [ROOT] }, context);
});
afterEach(async () => {
	if (skip) return;
	await t?.close(context);
	process.env.PATH = path;
	sshd?.kill();
	rmSync(folder, { recursive: true, force: true });
});

it("shares the Pi at the owner's host name through a real tunnel, and stops", { skip }, async () => {
	const owner = await machineOwner(t, context);
	const port = await freePort();
	const probe = "/x/luongnv89.own-server/reach";
	const page = await t.client(owner, context);
	const thing = await t.host.root(async (ctx) => {
		const one = await ctx.get(OneThing, { kind: OwnServerKind.name });
		await until(one.thing, (id) => id !== "", within("the seeded thing", ctx));
		return one.thing.value as OwnServerId;
	}, context);
	await page.root(async (ctx) => {
		const pi = await ctx.get(Workspace, { workspace: PI_WORKSPACE });
		await until(pi.info!, (info) => info.present, within("the Pi", ctx));
		const workspace = (pi.info!.value as { workspace: WorkspaceId }).workspace;
		const mine = await ctx.get(OwnServerKind.contract, { workspace, thing });
		await assert.rejects(mine.setOn!({ on: true }, ctx), "nothing to turn on yet");
		await assert.rejects(mine.save!({ target: "-oProxyCommand=x", host: HOST, port }, ctx), "an option");
		await mine.save!({ target: "mine", host: HOST, port }, ctx);
		assert.notEqual((await ask(t.port, HOST, probe))?.status, 200, "off: the host name is refused");

		await mine.setOn!({ on: true }, ctx);
		await until(mine.status!, (now) => now.status === "online", within("online", ctx));
		const through = await ask(port, HOST, probe);
		assert.equal(through?.status, 200);
		assert.match(through?.body ?? "", /"word"/);
		assert.notEqual((await ask(port, "evil.example.com", probe))?.status, 200, "no other name gets in");
		await until(mine.reach!, (now) => now.reach === "failed", within("the check's answer", ctx));

		const { url } = await pi.invite!({ role: "viewer", uses: 1 }, ctx);
		assert.ok(url.startsWith(`https://${HOST}/_pi-roam/invite/`), url);

		await mine.setOn!({ on: false }, ctx);
		await until(mine.status!, (now) => now.status === "off", within("off", ctx));
		for (let i = 0; i < 100 && (await ask(port, HOST, probe)) !== undefined; i++) await sleep(50);
		assert.equal(await ask(port, HOST, probe), undefined, "the tunnel is gone");
		assert.notEqual((await ask(t.port, HOST, probe))?.status, 200, "the host name is refused again");
	}, context);
	assert.deepEqual(t.errors, []);
});
