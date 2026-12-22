// The own server on the server: who may read it, and that an Admin who is no owner changes nothing.
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, until } from "@earendil-works/pi-roam/v1";
import { type KindServer, kindServer, refused, within } from "@earendil-works/pi-roam/v1/testing";
import { OwnServerKind } from "../contract.ts";
import { ownServerPlugin } from "../plugin.ts";
import server from "../server.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const SETUP = { target: "me@server", port: 18790, host: "pi.example.com" };

let k: KindServer<typeof OwnServerKind>;
beforeEach(async () => {
	k = await kindServer({ name: ownServerPlugin.name, root: ROOT, server }, OwnServerKind, context);
});
afterEach(() => k.close());

it("gives an Editor nothing: the server's details are the Admins'", async () => {
	const ann = await k.person("Ann");
	await refused(k.granted(ann, k.pi, await k.thingIn(k.pi)), "forbidden", "notGiven");
});

it("shows an Admin who is no owner how it stands, and refuses every change", async () => {
	const ann = await k.person("Ann");
	const thing = await k.thingIn(k.pi);
	await k.role(k.pi, thing, { kind: "person", person: ann.person }, "admin");
	await k.holding(ann, k.pi, thing, async (ref, ctx) => {
		await until(ref.on!, (on) => on === false, within("off", ctx));
		await refused(ref.save!(SETUP, ctx), undefined, "ownerOnly");
		await refused(ref.setOn!({ on: true }, ctx), undefined, "ownerOnly");
		await refused(ref.check!(ctx), undefined, "ownerOnly");
	});
});
