// "Color theme…" in the command menu: every theme by name, the one on the page checked; a pick uses it.

import { rankLabel } from "@earendil-works/pi-roam/v1/mentions";
import {
	AutoAwesomeIcon,
	CheckIcon,
	type Command,
	useAction,
	useCommand,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import { CommandGroup, CommandItem, useCommandMenuQuery } from "@earendil-works/pi-roam/v1/web/commands";
import { modeOf } from "./css.ts";
import { messages } from "./messages.ts";
import { themesPlugin } from "./plugin.ts";
import { useThemes } from "./use-themes.ts";

export const PickTheme: Command = {
	id: themesPlugin.id("pick"),
	title: messages.message("command"),
	icon: AutoAwesomeIcon,
};

/** The page's hold: the command runs from everywhere. */
export function PickThemeHold() {
	useCommand(PickTheme, () => ({ page: <ThemesPage /> }));
	return null;
}

function ThemesPage() {
	const { t } = useMessages(messages);
	const query = useCommandMenuQuery();
	const themes = useThemes();
	const action = useAction();
	return (
		<CommandGroup title={messages.message("title")}>
			{themes.all
				.filter((theme) => rankLabel(query, theme.name) > 0)
				.map((theme) => (
					<CommandItem
						hint={t(modeOf(theme.colors))}
						icon={theme.id === themes.shown ? CheckIcon : undefined}
						key={theme.id}
						onPick={() => action.run((ctx) => themes.pick(theme, ctx))}
						title={theme.name}
					/>
				))}
		</CommandGroup>
	);
}
