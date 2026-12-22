// The statusline on the page: the figures in every session's composer, and its row in the person's own settings.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import {
	PreferenceChoice,
	type PreferenceControlProps,
	preferenceView,
	usePreference,
} from "@earendil-works/pi-roam/v1/web/preferences";
import { composerPart } from "@earendil-works/pi-roam/v1/web/transcript";
import { Statusline } from "./line.tsx";
import { messages } from "./messages.ts";
import { statuslinePlugin } from "./plugin.ts";
import { SHOWN, ShownPreference } from "./preference.ts";

export default defineFacet((_host, self) => {
	composerPart(self, { slot: "footer", part: statuslinePlugin.id("line"), component: Statusline });
	preferenceView(self, {
		preference: ShownPreference,
		title: messages.message("preference"),
		group: messages.message("group"),
		description: messages.message("preferenceHint"),
		component: ShownPicker,
	});
	self.contribute(Translations, messages.translations);
});

function ShownPicker(named: PreferenceControlProps) {
	const [shown, set] = usePreference(ShownPreference);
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
