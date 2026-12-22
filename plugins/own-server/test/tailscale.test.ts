// The tailnet address with a stand-in for Tailscale: made once, moved with the Pi's port, never over someone else's or
// a public one, and taken away only while it is still this plugin's.
import assert from "node:assert/strict";
import { it } from "node:test";
import { type Run, serve, type TailscaleError, unserve } from "../tailscale.ts";

const NAME = "mac.tail.ts.net";
const never = new AbortController().signal;

/** Tailscale serving `web` (port to proxy), `funnel` the public ports; what was run besides reading. */
function tailscale(web: Record<number, string>, status: object = {}, funnel: number[] = []) {
	const ran: string[] = [];
	const run: Run = async (args) => {
		if (args[0] === "status")
			return JSON.stringify({
				BackendState: "Running",
				Self: { DNSName: `${NAME}.` },
				CertDomains: [NAME],
				...status,
			});
		if (args[1] === "status")
			return JSON.stringify({
				TCP: Object.fromEntries(Object.keys(web).map((port) => [port, { HTTPS: true }])),
				Web: Object.fromEntries(
					Object.entries(web).map(([port, to]) => [`${NAME}:${port}`, { Handlers: { "/": { Proxy: to } } }]),
				),
				AllowFunnel: Object.fromEntries(funnel.map((port) => [`${NAME}:${port}`, true])),
			});
		ran.push(args.join(" "));
		return "";
	};
	return { run, ran };
}
const PI = "http://127.0.0.1:8799";

it("makes the address, and leaves one that is right already", async () => {
	const fresh = tailscale({});
	assert.deepEqual(await serve(8799, null, never, fresh.run), { host: NAME, proxy: PI });
	assert.deepEqual(fresh.ran, [`serve --bg --https=443 ${PI}`]);
	const there = tailscale({ 443: PI });
	await serve(8799, null, never, there.run);
	assert.deepEqual(there.ran, []);
});

it("follows the Pi's port, and goes beside what others serve", async () => {
	const moved = tailscale({ 443: "http://127.0.0.1:1111" });
	await serve(8799, { host: NAME, proxy: "http://127.0.0.1:1111" }, never, moved.run);
	assert.deepEqual(moved.ran, [`serve --bg --https=443 ${PI}`]);
	const others = tailscale({ 443: "http://127.0.0.1:3000" });
	assert.equal((await serve(8799, null, never, others.run)).host, `${NAME}:8443`);
	const open = tailscale({ 443: PI }, {}, [443]);
	assert.equal((await serve(8799, null, never, open.run)).host, `${NAME}:8443`, "never a public one");
});

it("says what is missing in Tailscale", async () => {
	const problem = (status: object) =>
		serve(8799, null, never, tailscale({}, status).run).then(
			() => "none",
			(error: TailscaleError) => error.problem,
		);
	assert.equal(await problem({ BackendState: "NeedsLogin" }), "stopped");
	assert.equal(await problem({ CertDomains: null }), "noHttps");
});

it("takes away its own address only", async () => {
	const own = tailscale({ 443: PI });
	await unserve({ host: NAME, proxy: PI }, never, own.run);
	assert.deepEqual(own.ran, ["serve --https=443 off"]);
	const others = tailscale({ 443: "http://127.0.0.1:3000" });
	await unserve({ host: NAME, proxy: PI }, never, others.run);
	assert.deepEqual(others.ran, []);
});
