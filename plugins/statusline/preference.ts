// Whether the person sees the figures.
import { oneOf } from "@earendil-works/pi-roam/v1";
import { statuslinePlugin } from "./plugin.ts";

export const SHOWN = ["on", "off"] as const;

export const ShownPreference = statuslinePlugin.preference<(typeof SHOWN)[number]>("shown", {
	version: 1,
	schema: oneOf(...SHOWN),
	default: "on",
});
