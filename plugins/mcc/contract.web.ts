// The page contract: the side entry's token, so another part of the page can open the panel beside a conversation, and
// what the plugin's own parts share.

import { bool, nul, type SessionId, union } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { plugin, type SlotValue } from "@earendil-works/pi-roam/v1/web";
import type { Usage } from "./contract.ts";

const mccWeb = plugin("luongnv89.mcc");

export const UsagePaneToken = mccWeb.sidePart<undefined>("pane");

/** What the page's last live lookup answered, shown at once by the sidebar and every panel; `null`: none yet. */
export const Refreshed = mccWeb.pageSlot<{ readonly at: number; readonly usage: Usage } | null>("refreshed", {
	initial: null,
});

/** The conversation on the page, for the sidebar, which isn't told; `null`: none. */
export const OnPage = mccWeb.pageSlot<{ readonly session: SessionId; readonly conversation: ConversationKey } | null>(
	"on-page",
	{ initial: null },
);

/** Whether the panel is open, in every session; `null`: nobody opened or closed it yet. */
export const PanelShown = mccWeb.pageSlot<boolean | null>("panel-shown", {
	initial: null,
	stored: { version: 1, schema: union([bool(), nul()]) },
});

/** The last answer to each thing asked again and again, so that the panel of the next session shows it at once. */
export const Polled = mccWeb.pageSlot<SlotValue>("polled", { initial: null });
