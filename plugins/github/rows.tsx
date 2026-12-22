// A pull request's and an issue's row: a mark for how it stands, its title (a link to its page), the start of its
// description, and its buttons. Merge and Close ask before they act. A button shows its word alone, as each row has its
// own; its number is in its name for who hears it. Only a pull request ready to merge has a filled one.

import { Button, Checkbox, Chip, Link } from "@earendil-works/elanor-react";
import { epochOf } from "@earendil-works/pi-roam/v1";
import type { Location } from "@earendil-works/pi-roam/v1/harness";
import { ConfirmPopover, type Held, useMessages } from "@earendil-works/pi-roam/v1/web";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { TimeAgo } from "@earendil-works/pi-roam/v1/web/sessions";
import type { ReactNode } from "react";
import type { Issue, Panel, Pull, Repo } from "./contract.ts";
import { type Mark, MarkIcon } from "./marks.tsx";
import { messages } from "./messages.ts";
import styles from "./pane.module.css";
import type { Said } from "./pane.tsx";
import { AfterMergePreference, type List } from "./preferences.ts";

type RowProps = {
	readonly at: Location;
	readonly panel: Held<typeof Panel, readonly []>["plain"];
	/** An act is out: the buttons wait, keeping the focus. */
	readonly busy: boolean;
	/** The act that is out was started from this row. */
	readonly starting: boolean;
	readonly onSaid: (said: Said) => void;
	readonly refresh: () => void;
	/** Takes the row out and the focus on. */
	readonly remove: (list: List, number: number) => void;
};

const METHODS = {
	squash: "mergeSquash",
	merge: "mergeCommit",
	rebase: "mergeRebase",
	project: "mergeProject",
} as const;

const REVIEWS = { approved: "positive", changes: "negative", review: "neutral" } as const;

/** Its checks passed, and approved where the repository asks for a review: nothing is left but to merge it. */
const isReady = ({ draft, review, checks }: Pull) =>
	!draft && (review === "approved" || review === "none") && checks === "pass";

/** How its checks stand; without any, whether it is still a draft. */
const markOf = ({ checks, draft }: Pull): Exclude<Mark, "trouble"> =>
	checks !== "none" ? checks : draft ? "draft" : "open";

export function PullRow({
	pull,
	method,
	reviewLabel,
	onReview,
	at,
	panel,
	busy,
	starting,
	onSaid,
	refresh,
	remove,
}: RowProps & {
	readonly pull: Pull;
	readonly method: Repo["method"];
	readonly reviewLabel: string;
	readonly onReview: (() => void) | undefined;
}) {
	const { t } = useMessages(messages);
	const [after] = usePreference(AfterMergePreference);
	const { number, ref, head, review } = pull;
	const ready = isReady(pull);
	const mark = markOf(pull);
	return (
		<Row
			acts={
				<>
					{onReview === undefined ? null : (
						<Button
							aria-label={t("act", reviewLabel, ref)}
							className={styles.button}
							data-github-review={number}
							density="compact"
							disabled={busy}
							focusableWhenDisabled
							hierarchy={ready ? "tertiary" : "secondary"}
							onClick={onReview}
							pending={starting}
						>
							{reviewLabel}
						</Button>
					)}
					<ConfirmPopover
						act={t("merge")}
						data={{ "data-github-confirm": "merge" }}
						onConfirm={async (ctx) => {
							const { state, steps, failed } = await panel.merge({ at, number, head, after }, ctx);
							if (state === "merged") {
								onSaid({ text: `${[t("merged", ref), ...steps].join("; ")}.`, failed });
								remove("pulls", number);
								return;
							}
							onSaid({ text: t(state === "waiting" ? "mergeWaiting" : "mergeUnknown", ref) });
							refresh();
						}}
						text={
							method === ""
								? t("noMethod", ref)
								: `${t(METHODS[method])} ${t(after === "delete" ? "thenDelete" : "thenKeep")}`
						}
						title={t("mergeTitle", ref)}
						trigger={
							<Button
								aria-label={t("act", t("merge"), ref)}
								className={ready ? styles.button : `${styles.button} ${styles.quiet}`}
								data-github-merge={number}
								density="compact"
								disabled={busy}
								focusableWhenDisabled
								hierarchy={ready ? "primary" : "tertiary"}
							>
								{t("merge")}
							</Button>
						}
					/>
				</>
			}
			branch={pull.branch}
			item={pull}
			lead={<MarkIcon label={t(mark)} mark={mark} />}
		>
			{pull.draft ? <State>{t("draft")}</State> : null}
			{review === "none" ? null : <State semantic={REVIEWS[review]}>{t(review)}</State>}
		</Row>
	);
}

export function IssueRow({
	issue,
	resolveLabel,
	onResolve,
	check,
	at,
	panel,
	busy,
	starting,
	onSaid,
	remove,
}: RowProps & {
	readonly issue: Issue;
	readonly resolveLabel: string;
	readonly onResolve: (() => void) | undefined;
	/** While picking for Auto-pilot: a checkbox in place of the buttons. */
	readonly check: { readonly on: boolean; readonly set: (on: boolean) => void } | undefined;
}) {
	const { t } = useMessages(messages);
	const { number, ref } = issue;
	return (
		<Row
			acts={
				check === undefined ? (
					<>
						<ConfirmPopover
							act={t("close")}
							data={{ "data-github-confirm": "close" }}
							onConfirm={async (ctx) => {
								await panel.close({ at, number }, ctx);
								onSaid({ text: `${t("closed", ref)}.` });
								remove("issues", number);
							}}
							text={t("closeText")}
							title={t("closeTitle", ref)}
							trigger={
								<Button
									aria-label={t("act", t("close"), ref)}
									className={`${styles.button} ${styles.quiet}`}
									data-github-close={number}
									density="compact"
									disabled={busy}
									focusableWhenDisabled
									hierarchy="tertiary"
								>
									{t("close")}
								</Button>
							}
						/>
						{onResolve === undefined ? null : (
							<Button
								aria-label={t("act", resolveLabel, ref)}
								className={styles.button}
								data-github-resolve={number}
								density="compact"
								disabled={busy}
								focusableWhenDisabled
								hierarchy="secondary"
								onClick={onResolve}
								pending={starting}
							>
								{resolveLabel}
							</Button>
						)}
					</>
				) : null
			}
			item={issue}
			lead={
				check === undefined ? (
					<MarkIcon label={t("open")} mark="open" />
				) : (
					<Checkbox.Root
						aria-label={t("check", ref)}
						checked={check.on}
						className={styles.check}
						data-github-check={number}
						onCheckedChange={(on) => check.set(on)}
					>
						<Checkbox.Indicator />
					</Checkbox.Root>
				)
			}
			picked={check?.on}
		>
			{issue.labels.slice(0, 3).map(({ name, color }) => (
				<Chip.Root className={styles.chip} density="compact" key={name} variant="soft">
					<span
						aria-hidden
						className={styles.dot}
						style={color === "" ? undefined : { backgroundColor: `#${color}` }}
					/>
					<Chip.Label>{name}</Chip.Label>
				</Chip.Root>
			))}
		</Row>
	);
}

function Row({
	item,
	lead,
	branch,
	picked = false,
	children,
	acts,
}: {
	readonly item: Pull | Issue;
	/** Its mark, or its checkbox. */
	readonly lead: ReactNode;
	readonly branch?: string;
	readonly picked?: boolean | undefined;
	/** Its chips. */
	readonly children: ReactNode;
	readonly acts: ReactNode;
}) {
	const { ref, title, body, author, updatedAt, url } = item;
	const at = Date.parse(updatedAt);
	return (
		<li className={styles.row} data-github-item={item.number} data-picked={picked ? "" : undefined}>
			{lead}
			<div className={styles.words}>
				<Link className={styles.title} href={url || undefined} rel="noreferrer" target="_blank" variant="inherit">
					{title}
				</Link>
				{body === "" ? null : <p className={styles.body}>{body}</p>}
				<div className={styles.meta}>
					<span>{ref}</span>
					{author === "" ? null : <span>{author}</span>}
					{branch === undefined ? null : <span className={styles.branch}>{branch}</span>}
					{Number.isNaN(at) ? null : <TimeAgo at={epochOf(at)} />}
				</div>
				<div className={styles.foot}>
					{children}
					{acts === null ? null : <div className={styles.acts}>{acts}</div>}
				</div>
			</div>
		</li>
	);
}

function State({
	semantic = "neutral",
	children,
}: {
	readonly semantic?: "neutral" | "positive" | "negative";
	readonly children: ReactNode;
}) {
	return (
		<Chip.Root className={styles.chip} density="compact" semantic={semantic} variant="soft">
			<Chip.Label>{children}</Chip.Label>
		</Chip.Root>
	);
}
