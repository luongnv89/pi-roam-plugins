// The accounts on the page: under the places in the coding app's sidebar, whole in a side entry of every session's view,
// and the sidebar's setting in the person's own.

import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { MonitoringIcon, useMessages } from "@earendil-works/pi-roam/v1/web";
import { CodingRailSections } from "@earendil-works/pi-roam/v1/web/coding";
import {
	PreferenceChoice,
	type PreferenceControlProps,
	preferenceView,
	usePreference,
} from "@earendil-works/pi-roam/v1/web/preferences";
import { SessionParts, sidePart } from "@earendil-works/pi-roam/v1/web/transcript";
import { UsagePaneToken } from "./contract.web.ts";
import { messages } from "./messages.ts";
import { UsagePane } from "./pane.tsx";
import { mccPlugin } from "./plugin.ts";
import { SHOWN, SidebarPreference } from "./preference.ts";
import { TellSidebar, UsageSection } from "./sidebar.tsx";

/** After the places (50). */
const LAST = 90;

export default defineFacet((_host, self) => {
	self.contribute(SessionParts, [
		sidePart({
			token: UsagePaneToken,
			title: messages.message("title"),
			icon: MonitoringIcon,
			component: UsagePane,
			// It has no commands: this is what a session's view mounts whether the entry is open or not.
			commands: TellSidebar,
		}),
	]);
	self.contribute(CodingRailSections, [
		{ slot: "body", part: mccPlugin.id("accounts"), order: LAST, component: UsageSection },
	]);
	preferenceView(self, {
		preference: SidebarPreference,
		title: messages.message("preference"),
		group: messages.message("group"),
		description: messages.message("preferenceHint"),
		component: SidebarPicker,
	});
	self.contribute(Translations, messages.translations);
});

function SidebarPicker(named: PreferenceControlProps) {
	const [shown, set] = usePreference(SidebarPreference);
	const { t } = useMessages(messages);
	return (
		<PreferenceChoice
			onPick={set}
			options={SHOWN.map((value) => ({ value, label: t(value) }))}
			value={shown}
			{...named}
		/>
	);
}
