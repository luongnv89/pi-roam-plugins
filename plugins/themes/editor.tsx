// The editor of one theme: its name and every colour, the page drawn in them as they change. Save keeps and uses it;
// Cancel drops the draft.

import { Button, Input } from "@earendil-works/elanor-react";
import type { Context } from "@earendil-works/pi-roam/v1";
import { ErrorLine, RowHeading, RowNote, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import { useId, useLayoutEffect, useState } from "react";
import { contrast } from "./css.ts";
import { messages } from "./messages.ts";
import { showPreview } from "./painter.tsx";
import { COLOR_GROUPS, type ColorName, type ColorTheme } from "./palettes.ts";
import { NAME_MAX } from "./preference.ts";
import styles from "./themes.module.css";

/** Contrast below which small text is hard to read (WCAG AA). */
const READABLE = 4.5;

export function ThemeEditor(props: {
	readonly theme: ColorTheme;
	/** Changes the draft, given it as it is now. */
	readonly onChange: (change: (before: ColorTheme) => Partial<ColorTheme>) => void;
	readonly onSave: (theme: ColorTheme, ctx: Context) => Promise<void>;
	readonly onCopy: (() => void) | undefined;
	readonly onRemove: ((ctx: Context) => Promise<void>) | undefined;
	readonly onClose: () => void;
}) {
	const { theme, onChange, onSave, onCopy, onRemove, onClose } = props;
	const { t } = useMessages(messages);
	const action = useAction();
	const { name, colors } = theme;
	const [sure, setSure] = useState(false);
	const nameId = useId();
	useLayoutEffect(() => showPreview(colors), [colors]);
	useLayoutEffect(() => () => showPreview(undefined), []);
	const run = async (call: (ctx: Context) => Promise<void>) => {
		if ((await action.run(call)).kind === "done") onClose();
	};
	const hard = [colors.text, colors.muted].some((text) => contrast(text, colors.background) < READABLE);
	const trimmed = name.trim();
	return (
		<form
			className={styles.section}
			data-theme-editor=""
			onSubmit={(event) => {
				event.preventDefault();
				if (trimmed !== "") void run((ctx) => onSave({ id: theme.id, name: trimmed, colors }, ctx));
			}}
		>
			<RowNote>{t("basedOn")}</RowNote>
			<div className={styles.nameField}>
				<label htmlFor={nameId}>{t("name")}</label>
				<Input
					id={nameId}
					maxLength={NAME_MAX}
					onChange={(event) => onChange(() => ({ name: event.target.value }))}
					value={name}
				/>
			</div>
			{(Object.keys(COLOR_GROUPS) as (keyof typeof COLOR_GROUPS)[]).map((group) => (
				<section key={group}>
					<RowHeading>{t(group)}</RowHeading>
					<div className={styles.colors}>
						{COLOR_GROUPS[group].map((color) => (
							<ColorField
								color={color}
								key={color}
								onChange={(value) => onChange((before) => ({ colors: { ...before.colors, [color]: value } }))}
								value={colors[color]}
							/>
						))}
					</div>
				</section>
			))}
			<div className={styles.actions}>
				{hard ? <p className={styles.hard}>{t("hard")}</p> : null}
				{action.error === undefined ? null : <ErrorLine text={action.error} />}
				<div className={styles.buttons}>
					<Button disabled={trimmed === ""} pending={action.pending} type="submit">
						{t("save")}
					</Button>
					<Button hierarchy="secondary" onClick={onClose}>
						{t("cancel")}
					</Button>
					{onCopy === undefined ? null : (
						<Button hierarchy="tertiary" onClick={onCopy}>
							{t("copy")}
						</Button>
					)}
					{onRemove === undefined ? null : (
						<Button
							hierarchy="tertiary"
							onClick={() => (sure ? void run(onRemove) : setSure(true))}
							semantic="negative"
						>
							{t(sure ? "removeSure" : "remove")}
						</Button>
					)}
				</div>
			</div>
		</form>
	);
}

/** One colour: the browser's picker, and its hex to type or paste. A half-typed one changes nothing yet. */
function ColorField(props: {
	readonly color: ColorName;
	readonly value: string;
	readonly onChange: (value: string) => void;
}) {
	const { color, value, onChange } = props;
	const { t } = useMessages(messages);
	const [typed, setTyped] = useState<string>();
	return (
		<div className={styles.color} data-theme-color={color}>
			<label className={styles.label}>
				<input
					className={styles.picker}
					onChange={(event) => {
						setTyped(undefined);
						onChange(event.target.value);
					}}
					type="color"
					value={value}
				/>
				{t(color)}
			</label>
			<input
				aria-label={t("hex", t(color))}
				className={styles.hex}
				maxLength={7}
				onBlur={() => setTyped(undefined)}
				onChange={(event) => {
					const text = event.target.value.trim();
					setTyped(text);
					const hex = /^#?([0-9a-f]{6})$/i.exec(text)?.[1];
					if (hex !== undefined) onChange(`#${hex.toLowerCase()}`);
				}}
				spellCheck={false}
				value={typed ?? value}
			/>
		</div>
	);
}
