// The pane's settings, in a sheet: the model of the sessions it starts, what becomes of a merged branch, and each
// button's own words. They are the person's preferences, the same in every session and browser of theirs.

import { Button, Stack, TextArea } from "@earendil-works/elanor-react";
import type { Context, SessionId } from "@earendil-works/pi-roam/v1";
import {
	ErrorLine,
	InputRow,
	RowHeading,
	RowList,
	RowNote,
	SheetFrame,
	SwitchRow,
	useAction,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { ModelPicker, useSessionModels } from "@earendil-works/pi-roam/v1/web/providers";
import { useId, useState } from "react";
import { messages } from "./messages.ts";
import { AfterMergePreference, type Buttons, ButtonsPreference, ModelPreference } from "./preferences.ts";
import {
	ACTIONS,
	type Action,
	DEFAULT_LABELS,
	DEFAULT_PROMPTS,
	LABEL_MAX,
	PROMPT_MAX,
	placeholderOf,
	promptFault,
} from "./prompts.ts";

export function PaneSettings({ session, onClose }: { readonly session: SessionId; readonly onClose: () => void }) {
	const { t } = useMessages(messages);
	const offered = useSessionModels(session, "own");
	const [model, setModel] = usePreference(ModelPreference);
	const [after, setAfter] = usePreference(AfterMergePreference);
	const [buttons, setButtons] = usePreference(ButtonsPreference);
	const action = useAction();
	return (
		<SheetFrame onClose={onClose} title={t("settingsTitle")}>
			<Stack align="stretch" data-github-settings-sheet="" gap="small">
				<RowHeading>{t("settingsAgents")}</RowHeading>
				<RowList>
					<ModelPicker
						models={offered.kind === "ready" ? offered.rows : undefined}
						onChange={(choice) => void action.overlap((ctx) => setModel(choice, ctx))}
						value={model}
						variant="rows"
					/>
				</RowList>
				{model === null ? (
					<RowNote>{t("sameModel")}</RowNote>
				) : (
					<Stack align="start">
						<Button hierarchy="tertiary" onClick={() => void action.overlap((ctx) => setModel(null, ctx))}>
							{t("useSameModel")}
						</Button>
					</Stack>
				)}
				<RowHeading>{t("settingsMerge")}</RowHeading>
				<RowList>
					<SwitchRow
						checked={after === "delete"}
						data={{ "data-github-after-merge": after }}
						description={t("deleteBranchHint")}
						label={t("deleteBranch")}
						onChange={(on) => void action.overlap((ctx) => setAfter(on ? "delete" : "keep", ctx))}
					/>
				</RowList>
				<ErrorLine text={action.error} />
				<RowHeading>{t("settingsButtons")}</RowHeading>
				{ACTIONS.map((each) => (
					<ButtonWords
						action={each}
						// New words from elsewhere start the fields anew.
						key={`${each}\n${JSON.stringify(buttons[each])}`}
						onSave={(words, ctx) => setButtons({ ...buttons, [each]: words }, ctx)}
						words={buttons[each]}
					/>
				))}
			</Stack>
		</SheetFrame>
	);
}

/** A button's label and prompt, empty where they are the plugin's own; saved together. */
function ButtonWords({
	action,
	words,
	onSave,
}: {
	readonly action: Action;
	readonly words: Buttons[Action];
	readonly onSave: (words: Buttons[Action], ctx: Context) => Promise<void>;
}) {
	const { t } = useMessages(messages);
	const saving = useAction();
	const [label, setLabel] = useState(words.label);
	const [prompt, setPrompt] = useState(words.prompt);
	const hint = useId();
	const placeholder = placeholderOf(action);
	const kept = prompt.trim();
	const fault = kept === "" ? undefined : promptFault(action, kept);
	const changed = label.trim() !== words.label || kept !== words.prompt;
	return (
		<Stack align="stretch" data-github-button={action} gap="small">
			<RowList>
				<InputRow
					data={{ "data-github-label": action }}
					label={t("buttonLabel", DEFAULT_LABELS[action])}
					onChange={(next) => setLabel(next.slice(0, LABEL_MAX))}
					placeholder={DEFAULT_LABELS[action]}
					value={label}
				/>
			</RowList>
			<TextArea
				aria-describedby={hint}
				aria-invalid={fault !== undefined}
				aria-label={DEFAULT_LABELS[action]}
				data-github-prompt={action}
				onValueChange={(next: string) => setPrompt(next)}
				placeholder={DEFAULT_PROMPTS[action]}
				rows={4}
				value={prompt}
			/>
			<div id={hint}>
				{fault === undefined ? (
					<RowNote>{t("buttonPrompt", placeholder)}</RowNote>
				) : (
					<ErrorLine
						text={fault === "length" ? t("promptTooLong", PROMPT_MAX) : t("needsPlaceholder", placeholder)}
					/>
				)}
			</div>
			<ErrorLine text={saving.error} />
			{changed ? (
				<Stack align="start">
					<Button
						data-github-save={action}
						disabled={fault !== undefined}
						onClick={() => void saving.run((ctx) => onSave({ label: label.trim(), prompt: kept }, ctx))}
						pending={saving.pending}
					>
						{t("save")}
					</Button>
				</Stack>
			) : null}
		</Stack>
	);
}
