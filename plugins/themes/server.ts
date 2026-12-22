import { defineFacet } from "@earendil-works/pi-roam/v1";
import { PageHeadScripts } from "@earendil-works/pi-roam/v1/server";
import { Preferences } from "@earendil-works/pi-roam/v1/server/preferences";
import { ThemesPreference } from "./preference.ts";
import { HEAD_SCRIPT } from "./remembered.ts";

export default defineFacet((_host, self) => {
	// The server keeps only the preferences it knows.
	self.contribute(Preferences, [ThemesPreference]);
	self.contribute(PageHeadScripts, { source: HEAD_SCRIPT, when: "always" });
});
