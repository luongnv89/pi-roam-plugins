// The own server on the page: its kind's title and icon, and its Settings part, where everything of it is.

import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { PublicIcon, thingPage } from "@earendil-works/pi-roam/v1/web";
import { OwnServerKind } from "./contract.ts";
import { messages } from "./messages.ts";
import { OwnServerSettings, SETTINGS_READ } from "./settings.tsx";

export default defineFacet((_host, self) => {
	thingPage(self, OwnServerKind, {
		title: messages.message("kindTitle"),
		icon: PublicIcon,
		views: [],
		configuration: true,
		settings: { component: OwnServerSettings, read: SETTINGS_READ },
	});
	self.contribute(Translations, messages.translations);
});
