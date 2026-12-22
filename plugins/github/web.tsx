// The pane on the page: a side entry of every session's view, kept while another tab shows so a merge under way and the
// checked issues aren't lost.

import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { CallSplitIcon } from "@earendil-works/pi-roam/v1/web";
import { SessionParts, sidePart } from "@earendil-works/pi-roam/v1/web/transcript";
import { GithubPaneToken } from "./contract.web.ts";
import { messages } from "./messages.ts";
import { GithubPane } from "./pane.tsx";

export default defineFacet((_host, self) => {
	self.contribute(SessionParts, [
		sidePart({
			token: GithubPaneToken,
			title: messages.message("title"),
			icon: CallSplitIcon,
			component: GithubPane,
			keepMounted: true,
		}),
	]);
	self.contribute(Translations, messages.translations);
});
