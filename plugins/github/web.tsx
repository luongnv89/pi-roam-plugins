// The pane on the page: a side entry of every session's view, opened and closed for a whole project (`project.tsx`), and
// kept while another tab shows so a merge under way and the checked issues aren't lost.

import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { CallSplitIcon } from "@earendil-works/pi-roam/v1/web";
import { SessionParts, sidePart } from "@earendil-works/pi-roam/v1/web/transcript";
import { GithubPaneToken } from "./contract.web.ts";
import { messages } from "./messages.ts";
import { GithubPane } from "./pane.tsx";
import { FollowProject, OpenTab } from "./project.tsx";

export default defineFacet((_host, self) => {
	self.contribute(SessionParts, [
		sidePart({
			token: GithubPaneToken,
			title: messages.message("title"),
			icon: CallSplitIcon,
			component: GithubPane,
			keepMounted: true,
			// It has no commands and no name of its own: these are what a session's view mounts with it, and with its tab.
			commands: FollowProject,
			tabName: OpenTab,
			// No piece of its own; a tab's name asks for a shape.
			route: { parse: () => ({ value: undefined, inner: [] }), format: () => [] },
		}),
	]);
	self.contribute(Translations, messages.translations);
});
