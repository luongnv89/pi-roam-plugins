// Whether the person sees the accounts in the sidebar.

import { oneOf } from "@earendil-works/pi-roam/v1";
import { mccPlugin } from "./plugin.ts";

export const SHOWN = ["open", "folded", "off"] as const;
export type Shown = (typeof SHOWN)[number];

export const SidebarPreference = mccPlugin.preference<Shown>("sidebar", {
	version: 1,
	schema: oneOf(...SHOWN),
	default: "open",
});
