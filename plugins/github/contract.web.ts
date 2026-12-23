// The page contract: the side entry's token, so another part of the page can open the pane beside a conversation, and
// what the plugin's own parts share.

import { bool, nul, union } from "@earendil-works/pi-roam/v1";
import { plugin } from "@earendil-works/pi-roam/v1/web";
import { Panel, type RepoRead } from "./contract.ts";

const githubWeb = plugin("luongnv89.github");

export const GithubPaneToken = githubWeb.sidePart<undefined>("pane");

/** Whether the pane is open in a project's sessions, by project; `null`: nobody opened or closed it there yet. */
export const ShownInProject = githubWeb.pageSlot<boolean | null>("shown-in-project", {
	initial: null,
	stored: { version: 1, schema: union([bool(), nul()]) },
});

/**
 * What was last read of a folder's repository, by machine and folder: shown at once in the project's next session. An
 * open page keeps it through an update of the plugin, so each version of the answer has a slot of its own.
 */
export const LastRead = githubWeb.pageSlot<Extract<RepoRead, { kind: "ready" }> | null>(`last-read-${Panel.version}`, {
	initial: null,
});
