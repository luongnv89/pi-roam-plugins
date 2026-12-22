// The GitHub pane: the repository the conversation works in, with what is open in it. Its head names the repository and
// GitHub's own state; under it the pull requests or the issues, each with its buttons. One act runs at a time.

import { announce, Button, IconButton, Link, SegmentedControl, Text } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey, Location, ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { ConversationChoice } from "@earendil-works/pi-roam/v1/sessions";
import {
	ErrorLine,
	type Held,
	NotAvailable,
	RefreshIcon,
	SettingsIcon,
	useAction,
	useHeld,
	useLinks,
	useMessages,
	useSheet,
} from "@earendil-works/pi-roam/v1/web";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { useSessionModels } from "@earendil-works/pi-roam/v1/web/providers";
import { useConversationLocation } from "@earendil-works/pi-roam/v1/web/sessions";
import type { SidePartProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { useEffect, useRef, useState } from "react";
import { type Issue, Panel, type Pull, type Repo, type SiteStatus } from "./contract.ts";
import { messages } from "./messages.ts";
import styles from "./pane.module.css";
import { ButtonsPreference, LISTS, type List, ListPreference, ModelPreference } from "./preferences.ts";
import { type Action, DEFAULT_LABELS, DEFAULT_PROMPTS } from "./prompts.ts";
import { IssueRow, PullRow } from "./rows.tsx";
import { PaneSettings } from "./settings.tsx";
import { useRepo } from "./use-repo.ts";

const NOTHING = [] as const;
const MODEL = ["model"] as const;
const SETTINGS = "settings";
const STATUS_MS = 60_000;

export function GithubPane({ session, conversation }: SidePartProps<undefined>) {
	const { t } = useMessages(messages);
	const where = useConversationLocation(session, conversation);
	const hold = useHeld(Panel, { session }, NOTHING);
	if (where.kind === "failed") return <ErrorLine text={where.error} />;
	if (hold.kind === "failed") return <ErrorLine text={hold.error} />;
	if (hold.kind === "unavailable") return <Text className={styles.note}>{hold.why ?? t("notHere")}</Text>;
	if (where.kind === "unavailable") return <NotAvailable />;
	if (where.kind === "loading" || hold.kind === "loading") return <Text className={styles.note}>{t("loading")}</Text>;
	if (where.chosen === null) return <Text className={styles.note}>{t("nowhere")}</Text>;
	return (
		<Repository
			at={where.chosen}
			conversation={conversation}
			key={`${where.chosen.machine}\n${where.chosen.folder}`}
			panel={hold.held.plain}
			session={session}
		/>
	);
}

type PanelNow = Held<typeof Panel, typeof NOTHING>["plain"];

/** What the last act did, over the list until the next one: the list alone scrolls, so it stays in view. */
export type Said = { readonly text: string; readonly failed?: boolean; readonly session?: SessionId };

function Repository({
	at,
	session,
	conversation,
	panel,
}: {
	readonly at: Location;
	readonly session: SessionId;
	readonly conversation: ConversationKey;
	readonly panel: PanelNow;
}) {
	const { t } = useMessages(messages);
	const shown = useRepo(`${at.machine}\n${at.folder}`, (ctx) => panel.read({ at }, ctx));
	const { read, reading, refresh } = shown;
	const sheet = useSheet();
	const repo = read?.kind === "ready" ? read.repo : undefined;
	const status = useSiteStatus(panel, repo?.dotCom ?? (read?.kind === "failed" && read.dotCom));
	return (
		<div className={styles.pane} data-github="">
			<div className={styles.head}>
				{repo === undefined ? (
					<span className={styles.name}>{t("repository")}</span>
				) : (
					<Link
						className={styles.name}
						data-github-repo=""
						href={repo.url || undefined}
						rel="noreferrer"
						target="_blank"
					>
						{repo.name}
					</Link>
				)}
				{status === undefined ? null : <Site status={status} />}
				<span className={styles.tools}>
					<IconButton
						aria-label={t("refresh")}
						data-github-refresh=""
						disabled={reading}
						focusableWhenDisabled
						onClick={refresh}
						title={t("refresh")}
					>
						<RefreshIcon />
					</IconButton>
					<IconButton
						aria-label={t("settings")}
						data-github-settings=""
						onClick={() => sheet.open(SETTINGS)}
						title={t("settings")}
					>
						<SettingsIcon />
					</IconButton>
				</span>
			</div>
			{read === undefined ? (
				shown.error === undefined ? (
					<Text className={styles.note}>{t("loading")}</Text>
				) : null
			) : read.kind === "none" ? (
				<Text className={styles.note}>{t(read.why === "remote" ? "noRemote" : "noRepository")}</Text>
			) : read.kind === "failed" ? (
				<ErrorLine text={`${t("cantRead")} ${read.details}`} />
			) : (
				<>
					<ErrorLine text={shown.problem === undefined ? undefined : `${t("cantRead")} ${shown.problem}`} />
					<Lists
						at={at}
						conversation={conversation}
						panel={panel}
						remove={shown.remove}
						refresh={refresh}
						repo={read.repo}
						session={session}
					/>
				</>
			)}
			<ErrorLine text={shown.error} />
			{sheet.isOpen(SETTINGS) ? <PaneSettings onClose={sheet.close} session={session} /> : null}
		</div>
	);
}

/** GitHub's own state while the repository is on github.com, asked again each minute. */
function useSiteStatus(panel: PanelNow, wanted: boolean): SiteStatus | undefined {
	const action = useAction();
	const { overlap } = action;
	const [status, setStatus] = useState<SiteStatus>();
	useEffect(() => {
		if (!wanted) return;
		let gone = false;
		const ask = async () => {
			if (document.hidden) return;
			const result = await overlap((ctx) => panel.status({}, ctx));
			if (!gone && result.kind === "done") setStatus(result.value);
		};
		void ask();
		const timer = setInterval(ask, STATUS_MS);
		return () => {
			gone = true;
			clearInterval(timer);
		};
	}, [wanted, panel, overlap]);
	return wanted ? status : undefined;
}

const SITE = {
	none: ["●", "statusNone", "good"],
	minor: ["▲", "statusMinor", "warning"],
	major: ["✕", "statusOutage", "bad"],
	critical: ["✕", "statusOutage", "bad"],
	maintenance: ["◆", "statusMaintenance", "warning"],
	unknown: ["?", "statusUnknown", "quiet"],
} as const;

function Site({ status }: { readonly status: SiteStatus }) {
	const { t } = useMessages(messages);
	const [mark, words, level] = SITE[status];
	return (
		<span className={styles.site} data-github-site={status} data-level={level} title={t(words)}>
			<span aria-hidden>{mark}</span>
			<span className={styles.siteWords}>{t(words)}</span>
		</span>
	);
}

/** The model a started session uses: the person's choice where it is offered here, else this conversation's. */
function useStartModel(session: SessionId, conversation: ConversationKey): ModelChoice | undefined {
	const [chosen] = usePreference(ModelPreference);
	const own = useHeld(ConversationChoice, { session, conversation }, MODEL);
	const offered = useSessionModels(session, "own");
	const rows = offered.kind === "ready" ? offered.rows : [];
	if (chosen !== null) {
		const provider = rows.find((row) => row.provider === chosen.provider);
		if (provider?.models.some((row) => row.model === chosen.model)) return chosen;
	}
	return (own.kind === "ready" ? own.held.data.model : null) ?? undefined;
}

function Lists({
	at,
	session,
	conversation,
	panel,
	repo,
	refresh,
	remove,
}: {
	readonly at: Location;
	readonly session: SessionId;
	readonly conversation: ConversationKey;
	readonly panel: PanelNow;
	readonly repo: Repo;
	readonly refresh: () => void;
	readonly remove: ReturnType<typeof useRepo>["remove"];
}) {
	const { t } = useMessages(messages);
	const [list, setList] = usePreference(ListPreference);
	const [buttons] = usePreference(ButtonsPreference);
	const model = useStartModel(session, conversation);
	const choosing = useAction();
	const acting = useAction();
	const [said, setSaid] = useState<Said>();
	/** The row whose button started the session on its way. */
	const [starting, setStarting] = useState<number>();
	const bar = useRef<HTMLDivElement>(null);
	const pickBar = useRef<HTMLDivElement>(null);
	const rows = useRef<HTMLUListElement>(null);
	// The issues checked for Auto-pilot; `undefined`: not picking any.
	const [checked, setChecked] = useState<ReadonlySet<number>>();
	const github = repo.forge === "github";
	const picking = checked !== undefined && list === "issues" && github;
	const labelOf = (action: Action) => buttons[action].label.trim() || DEFAULT_LABELS[action];
	// In the list's order, and only what is still open.
	const picked = repo.issues.map(({ number }) => number).filter((number) => checked?.has(number));

	/** Ends the picking. A focus in its bar, which goes, moves to the button that opened it. */
	const stopPicking = () => {
		if (pickBar.current?.contains(document.activeElement))
			bar.current?.querySelector<HTMLElement>("[data-github-autopilot]")?.focus();
		setChecked(undefined);
	};
	const start = async (action: Action, numbers: readonly number[]) => {
		if (model === undefined) return setSaid({ text: t("noModel"), failed: true });
		setSaid(undefined);
		setStarting(action === "autopilot" ? undefined : numbers[0]);
		const result = await acting.run((ctx) =>
			panel.start(
				{
					at,
					action,
					numbers: [...numbers],
					label: labelOf(action),
					template: buttons[action].prompt.trim() || DEFAULT_PROMPTS[action],
					model,
				},
				ctx,
			),
		);
		if (result.kind !== "done") return;
		stopPicking();
		setSaid({ text: t("started"), session: result.value.session });
	};
	/** Says what a confirmed act did, aloud too: its question, still open, hides the line from a screen reader. */
	const say = (next: Said) => {
		setSaid(next);
		if (bar.current !== null) announce(next.text, bar.current);
	};
	/** Takes a row out, moving a focus that would go with it (in the row or its question) to the row beside it. */
	const take = (from: List, number: number) => {
		const gone = rows.current?.querySelector(`[data-github-item="${number}"]`);
		const { activeElement, body } = document;
		const goes =
			activeElement === null ||
			activeElement === body ||
			gone?.contains(activeElement) ||
			activeElement.closest("[data-github-confirm]") !== null;
		if (gone && goes) {
			const beside = (gone.nextElementSibling ?? gone.previousElementSibling)?.querySelector<HTMLElement>(
				"[data-github-merge], [data-github-close]",
			);
			(beside ?? bar.current?.querySelector<HTMLElement>(`[data-github-list="${from}"]`))?.focus();
		}
		remove(from, number);
	};
	const row = { busy: acting.pending, panel, at, onSaid: say, refresh, remove: take };
	const isStarting = (number: number) => acting.pending && starting === number;
	const items: readonly (Pull | Issue)[] = list === "pulls" ? repo.pulls : repo.issues;
	const listError = list === "pulls" ? repo.pullsError : repo.issuesError;
	return (
		<>
			<div className={styles.bar} ref={bar}>
				<SegmentedControl.Root<(typeof LISTS)[number]>
					aria-label={t("title")}
					density="compact"
					onValueChange={([next]) => {
						if (next !== undefined) void choosing.overlap((ctx) => setList(next, ctx));
					}}
					value={[list]}
				>
					{LISTS.map((each) => (
						<SegmentedControl.Item data-github-list={each} key={each} value={each}>
							{t(each === "issues" ? "issues" : github ? "pulls" : "mergeRequests")} {repo[each].length}
						</SegmentedControl.Item>
					))}
				</SegmentedControl.Root>
				{list === "issues" && github && repo.issues.length > 0 ? (
					<Button
						aria-pressed={picking}
						data-github-autopilot=""
						density="compact"
						hierarchy="tertiary"
						onClick={() => setChecked(picking ? undefined : new Set())}
					>
						{labelOf("autopilot")}
					</Button>
				) : null}
			</div>
			{picking ? (
				<div className={styles.picking} ref={pickBar}>
					<Text className={styles.note}>{t("autopilotPick")}</Text>
					<Button
						data-github-start=""
						density="compact"
						disabled={picked.length === 0}
						onClick={() => void start("autopilot", picked)}
						pending={acting.pending}
					>
						{picked.length === 0 ? t("start") : t("startCount", picked.length)}
					</Button>
					<Button data-github-cancel="" density="compact" hierarchy="tertiary" onClick={stopPicking}>
						{t("cancel")}
					</Button>
				</div>
			) : null}
			<SaidLine said={acting.pending ? { text: t("working") } : said} />
			<ErrorLine text={acting.error ?? choosing.error} />
			<ErrorLine text={listError === "" ? undefined : listError} />
			{items.length === 0 && listError === "" ? (
				<Text className={styles.note}>{t(list === "pulls" ? "noPulls" : "noIssues")}</Text>
			) : null}
			<ul className={styles.list} data-github-rows={list} ref={rows}>
				{list === "pulls"
					? repo.pulls.map((pull) => (
							<PullRow
								key={pull.number}
								{...row}
								method={repo.method}
								onReview={github ? () => void start("review", [pull.number]) : undefined}
								pull={pull}
								reviewLabel={labelOf("review")}
								starting={isStarting(pull.number)}
							/>
						))
					: repo.issues.map((issue) => (
							<IssueRow
								key={issue.number}
								{...row}
								check={
									picking
										? {
												on: checked.has(issue.number),
												set: (on) =>
													setChecked((now) => {
														const next = new Set(now);
														if (on) next.add(issue.number);
														else next.delete(issue.number);
														return next;
													}),
											}
										: undefined
								}
								issue={issue}
								onResolve={github ? () => void start("resolve", [issue.number]) : undefined}
								resolveLabel={labelOf("resolve")}
								starting={isStarting(issue.number)}
							/>
						))}
			</ul>
		</>
	);
}

function SaidLine({ said }: { readonly said: Said | undefined }) {
	const links = useLinks();
	const session = said?.session;
	return (
		<output className={styles.said} data-github-said="" data-level={said?.failed ? "warning" : "good"}>
			{said?.text}
			{session === undefined ? null : (
				<SessionLink
					href={links.href({ kind: "workspace", workspace: session })}
					open={() => links.open({ kind: "workspace", workspace: session })}
				/>
			)}
		</output>
	);
}

function SessionLink({ href, open }: { readonly href: string; readonly open: () => void }) {
	const { t } = useMessages(messages);
	return (
		<Link
			data-github-started=""
			href={href}
			onClick={(event) => {
				// A new tab or window stays the browser's.
				if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
				event.preventDefault();
				open();
			}}
		>
			{t("openSession")}
		</Link>
	);
}
