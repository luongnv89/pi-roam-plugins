// A pull request's and an issue's row: its title (a link to its page), the start of its description, how it stands, and
// its buttons. Merge and Close ask before they act.

import { Button, Checkbox, Chip, Link } from "@earendil-works/elanor-react";
import { epochOf } from "@earendil-works/pi-roam/v1";
import type { Location } from "@earendil-works/pi-roam/v1/harness";
import { ConfirmPopover, type Held, useMessages } from "@earendil-works/pi-roam/v1/web";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { TimeAgo } from "@earendil-works/pi-roam/v1/web/sessions";
import type { ReactNode } from "react";
import type { Issue, Panel, Pull, Repo } from "./contract.ts";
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
const CHECKS = { pass: ["✓", "good"], pending: ["●", "warning"], fail: ["✕", "bad"] } as const;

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
	const { number, ref, head, review, checks } = pull;
	return (
		<Row
			acts={
				<>
					{onReview === undefined ? null : (
						<Button
							data-github-review={number}
							density="compact"
							disabled={busy}
							focusableWhenDisabled
							hierarchy="secondary"
							onClick={onReview}
							pending={starting}
						>
							{t("act", reviewLabel, ref)}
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
								data-github-merge={number}
								density="compact"
								disabled={busy}
								focusableWhenDisabled
								hierarchy="secondary"
							>
								{t("act", t("merge"), ref)}
							</Button>
						}
					/>
				</>
			}
			item={pull}
		>
			<span className={styles.branch}>{pull.branch}</span>
			{pull.draft ? <State>{t("draft")}</State> : null}
			{review === "none" ? null : <State semantic={REVIEWS[review]}>{t(review)}</State>}
			{checks === "none" ? null : (
				<span aria-label={t(checks)} data-level={CHECKS[checks][1]} role="img" title={t(checks)}>
					{CHECKS[checks][0]}
				</span>
			)}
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
						{onResolve === undefined ? null : (
							<Button
								data-github-resolve={number}
								density="compact"
								disabled={busy}
								focusableWhenDisabled
								hierarchy="secondary"
								onClick={onResolve}
								pending={starting}
							>
								{t("act", resolveLabel, ref)}
							</Button>
						)}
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
									data-github-close={number}
									density="compact"
									disabled={busy}
									focusableWhenDisabled
									hierarchy="secondary"
								>
									{t("act", t("close"), ref)}
								</Button>
							}
						/>
					</>
				) : null
			}
			before={
				check === undefined ? null : (
					<Checkbox.Root
						aria-label={t("check", ref)}
						checked={check.on}
						data-github-check={number}
						onCheckedChange={(on) => check.set(on)}
					>
						<Checkbox.Indicator />
					</Checkbox.Root>
				)
			}
			item={issue}
		>
			{issue.labels.slice(0, 3).map(({ name, color }) => (
				<span className={styles.label} key={name}>
					<span
						aria-hidden
						className={styles.dot}
						style={color === "" ? undefined : { backgroundColor: `#${color}` }}
					/>
					{name}
				</span>
			))}
		</Row>
	);
}

function Row({
	item,
	before,
	children,
	acts,
}: {
	readonly item: Pull | Issue;
	readonly before?: ReactNode;
	readonly children: ReactNode;
	readonly acts: ReactNode;
}) {
	const { ref, title, body, author, updatedAt, url } = item;
	const at = Date.parse(updatedAt);
	return (
		<li className={styles.row} data-github-item={item.number}>
			{before}
			<div className={styles.words}>
				<Link className={styles.title} href={url || undefined} rel="noreferrer" target="_blank" variant="inherit">
					{title}
				</Link>
				{body === "" ? null : <p className={styles.body}>{body}</p>}
				<div className={styles.meta}>
					<span>{ref}</span>
					{author === "" ? null : <span>{author}</span>}
					{children}
					{Number.isNaN(at) ? null : <TimeAgo at={epochOf(at)} />}
				</div>
				{acts === null ? null : <div className={styles.acts}>{acts}</div>}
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
		<Chip.Root density="compact" semantic={semantic} variant="soft">
			<Chip.Label>{children}</Chip.Label>
		</Chip.Root>
	);
}
