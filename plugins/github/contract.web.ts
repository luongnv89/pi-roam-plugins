// The page contract: the side entry's token, so another part of the page can open the pane beside a conversation.

import { plugin } from "@earendil-works/pi-roam/v1/web";

export const GithubPaneToken = plugin("montimage.github").sidePart<undefined>("pane");
