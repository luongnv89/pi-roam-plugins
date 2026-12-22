// The address the reach check asks, and the word it expects: public, since it asks signed out; one random word a run.

import { randomBytes } from "node:crypto";
import { contribute, type FacetHost, type PiRoamPrincipal } from "@earendil-works/pi-roam/v1";
import { Http } from "@earendil-works/pi-roam/v1/server";
import { ownServerPlugin } from "./plugin.ts";

export const PROBE = ownServerPlugin.route("reach");
export const WORD = randomBytes(16).toString("hex");

/** Serves the word on `host`. */
export function serveProbe(host: FacetHost<PiRoamPrincipal>): void {
	contribute(host, ownServerPlugin.id("probe"), (self) => {
		self.contribute(Http, {
			routes: {
				[`GET ${PROBE}`]: { public: true, handler: async () => ({ kind: "json", value: { word: WORD } }) },
			},
		});
	});
}
