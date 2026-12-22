// Your settings → Themes: every theme as a card in its own colours; a press uses it. Customize opens the editor on a copy.

import { Button } from "@earendil-works/elanor-react";
import { uuidv7 } from "@earendil-works/pi-roam/v1";
import {
	CheckIcon,
	ErrorLine,
	RowHeading,
	RowNote,
	useAction,
	useMessages,
	usePageSlot,
} from "@earendil-works/pi-roam/v1/web";
import { modeOf } from "./css.ts";
import { Draft } from "./draft.ts";
import { ThemeEditor } from "./editor.tsx";
import { messages } from "./messages.ts";
import type { ColorTheme } from "./palettes.ts";
import { NAME_MAX } from "./preference.ts";
import styles from "./themes.module.css";
import { useThemes } from "./use-themes.ts";

export function ThemesSection() {
	const { t } = useMessages(messages);
	const themes = useThemes();
	const action = useAction();
	const [editing, setEditing] = usePageSlot(Draft);
	const copy = ({ name, colors }: ColorTheme): ColorTheme => ({
		id: `custom-${uuidv7()}`,
		name: t("copyOf", name).slice(0, NAME_MAX),
		colors,
	});
	if (editing !== undefined)
		return (
			<ThemeEditor
				key={editing.id}
				onChange={(change) => setEditing((before) => before && { ...before, ...change(before) })}
				onClose={() => setEditing(undefined)}
				onCopy={themes.isCustom(editing) ? () => setEditing(copy(editing)) : undefined}
				onRemove={themes.isCustom(editing) ? (ctx) => themes.remove(editing, ctx) : undefined}
				onSave={themes.save}
				theme={editing}
			/>
		);
	const card = (theme: ColorTheme) => {
		const custom = themes.isCustom(theme);
		const waiting = theme.id === themes.waiting;
		return (
			<li className={styles.card} data-theme-card={theme.id} key={theme.id}>
				<button
					aria-pressed={theme.id === themes.shown}
					className={styles.pick}
					disabled={!themes.ready}
					onClick={() => void action.overlap((ctx) => themes.pick(theme, ctx))}
					type="button"
				>
					<Swatch theme={theme} />
					<span className={styles.name}>
						{theme.name}
						{theme.id === themes.shown ? <CheckIcon /> : null}
					</span>
				</button>
				<div className={styles.foot}>
					<Button
						aria-label={t(custom ? "editNamed" : "customizeNamed", theme.name)}
						density="compact"
						disabled={!themes.ready}
						hierarchy="tertiary"
						onClick={() => setEditing(custom ? theme : copy(theme))}
					>
						{t(custom ? "edit" : "customize")}
					</Button>
					{waiting ? (
						<span className={styles.waiting}>
							{t(modeOf(theme.colors) === "dark" ? "waitingDark" : "waitingLight")}
						</span>
					) : null}
				</div>
			</li>
		);
	};
	const custom = themes.all.filter(themes.isCustom);
	const groups = [
		{ title: t("yours"), list: custom },
		...(["dark", "light"] as const).map((mode) => ({
			title: t(mode),
			list: themes.all.filter((theme) => !themes.isCustom(theme) && modeOf(theme.colors) === mode),
		})),
	];
	return (
		<div className={styles.section} data-themes="">
			<RowNote>{t("help")}</RowNote>
			{action.error === undefined ? null : <ErrorLine text={action.error} />}
			{groups.map(({ title, list }) =>
				list.length === 0 ? null : (
					<section key={title}>
						<RowHeading>{title}</RowHeading>
						<ul className={styles.cards}>{list.map(card)}</ul>
					</section>
				),
			)}
		</div>
	);
}

/** A theme at a glance: its text on its background beside a panel, and its colours. */
function Swatch({ theme: { colors } }: { readonly theme: ColorTheme }) {
	return (
		<span
			aria-hidden="true"
			className={styles.swatch}
			style={{ background: colors.background, borderColor: colors.border, color: colors.text }}
		>
			<span className={styles.panel} style={{ background: colors.surface, borderColor: colors.border }} />
			<span className={styles.sample}>
				Aa <span style={{ color: colors.muted }}>Aa</span>
			</span>
			<span className={styles.dots}>
				{([colors.accent, colors.link, colors.success, colors.warning, colors.error, colors.keyword] as const).map(
					(color, at) => (
						// biome-ignore lint/suspicious/noArrayIndexKey: a fixed row of places, two of which may share a colour.
						<span className={styles.dot} key={at} style={{ background: color }} />
					),
				)}
			</span>
		</span>
	);
}
