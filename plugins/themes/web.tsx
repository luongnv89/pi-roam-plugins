// The themes on the page: drawn everywhere, picked and edited in the person's settings, picked in the command menu.

import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { AutoAwesomeIcon, command, pageHold } from "@earendil-works/pi-roam/v1/web";
import { preferenceSection } from "@earendil-works/pi-roam/v1/web/preferences";
import { PickTheme, PickThemeHold } from "./command.tsx";
import { ThemesSection } from "./gallery.tsx";
import { messages } from "./messages.ts";
import { ThemesHold } from "./painter.tsx";

export default defineFacet((_host, self) => {
	pageHold(self, ThemesHold);
	pageHold(self, PickThemeHold);
	command(self, PickTheme);
	preferenceSection(self, {
		name: "themes",
		title: messages.message("title"),
		icon: AutoAwesomeIcon,
		component: ThemesSection,
	});
	self.contribute(Translations, messages.translations);
});
