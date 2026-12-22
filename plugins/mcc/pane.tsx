// The usage panel, a side entry of a session's view: every account's usage, what is wrong with any, Claude Code's own
// state, and the load of the device Pi runs on.

import { Button, IconButton, InlineCode, Text } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { ErrorLine, RefreshIcon, useHeld, useMessages } from "@earendil-works/pi-roam/v1/web";
import { useConversationLocation } from "@earendil-works/pi-roam/v1/web/sessions";
import type { SidePartProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { useState } from "react";
import { type Account, type Load, MccUsage, type ServiceStatus } from "./contract.ts";
import { amountText, bytesText, dollars, levelOf, signInCommand, since, until } from "./format.ts";
import { messages } from "./messages.ts";
import { DetailsTable, UsageTable } from "./table.tsx";
import styles from "./usage.module.css";
import { READ_MS, type Server, usePolled, useUsage } from "./use-usage.ts";

const NOTHING = [] as const;
const NO_PARAMS = {};
const LOAD_MS = 5_000;
const STATUS_MS = 60_000;

export function UsagePane({ session, conversation }: SidePartProps<undefined>) {
	const { t } = useMessages(messages);
	const hold = useHeld(MccUsage, NO_PARAMS, NOTHING);
	switch (hold.kind) {
		case "loading":
			return <Text className={styles.note}>{t("loading")}</Text>;
		case "unavailable":
			return <Text className={styles.note}>{hold.why ?? t("ownerOnly")}</Text>;
		case "failed":
			return <ErrorLine text={hold.error} />;
		case "ready":
			return <Panel conversation={conversation} server={hold.held.plain} session={session} />;
	}
}

function Panel({
	server,
	session,
	conversation,
}: {
	readonly server: Server;
	readonly session: SessionId;
	readonly conversation: ConversationKey;
}) {
	const { t } = useMessages(messages);
	const { usage, refresh, refreshing, error } = useUsage(server);
	const here = useHere(server, session, conversation);
	const status = usePolled("status", STATUS_MS, (ctx) => server.status({}, ctx));
	const load = usePolled("load", LOAD_MS, (ctx) => server.load({}, ctx));
	const [details, setDetails] = useState(false);
	const now = Date.now();
	const Table = details ? DetailsTable : UsageTable;
	const looked = since(usage?.refreshedAt ?? "", now);
	return (
		<div className={styles.pane} data-mcc="">
			<div className={styles.head}>
				{status === undefined ? null : <Service status={status} />}
				<span className={styles.tools}>
					{looked === "" ? null : <span className={styles.quiet}>{t("updated", looked)}</span>}
					<Button
						aria-pressed={details}
						data-mcc-details=""
						density="compact"
						hierarchy="tertiary"
						onClick={() => setDetails(!details)}
					>
						{t("details")}
					</Button>
					<IconButton
						aria-label={t(refreshing ? "refreshing" : "refresh")}
						data-mcc-refresh=""
						disabled={refreshing}
						focusableWhenDisabled
						onClick={refresh}
						title={t("refresh")}
					>
						<RefreshIcon />
					</IconButton>
				</span>
			</div>
			{load === undefined ? null : <DeviceLoad load={load} />}
			{usage === undefined ? <Text className={styles.note}>{t("loading")}</Text> : null}
			<ErrorLine text={usage?.problem || undefined} />
			{usage !== undefined && usage.problem === "" && usage.accounts.length === 0 ? (
				<Text className={styles.note}>{t("noAccounts")}</Text>
			) : null}
			{usage === undefined || usage.accounts.length === 0 ? null : (
				<Table accounts={usage.accounts} here={here} now={now} />
			)}
			<ErrorLine text={error} />
			{usage?.accounts.map((account) => (
				<Trouble account={account} key={account.name} now={now} />
			))}
		</div>
	);
}

/** The account of the folder the conversation works in; `""`: none, or a folder of another device. */
function useHere(server: Server, session: SessionId, conversation: ConversationKey): string {
	const where = useConversationLocation(session, conversation);
	const at = where.kind === "ready" ? where.chosen : null;
	const subject = at === null ? undefined : `${at.machine}\n${at.folder}`;
	return usePolled(subject, READ_MS, (ctx) => server.here({ machine: at!.machine, folder: at!.folder }, ctx)) ?? "";
}

const MARKS = {
	operational: ["●", "good"],
	degraded_performance: ["▲", "warning"],
	partial_outage: ["✕", "bad"],
	major_outage: ["✕", "bad"],
	under_maintenance: ["◆", "warning"],
	unknown: ["?", "quiet"],
} as const;

function Service({ status }: { readonly status: ServiceStatus }) {
	const { t } = useMessages(messages);
	const [mark, level] = MARKS[status];
	return (
		<span data-level={level} data-mcc-status={status}>
			<span aria-hidden>{mark}</span> {t(status)}
		</span>
	);
}

const REASONS = [
	"not_logged_in",
	"token_expired",
	"unauthorized",
	"rate_limited",
	"network",
	"http_error",
	"parse_error",
	"disabled",
	"no_data",
] as const;

/** What is wrong with an account, with the command that fixes its login; nothing for one that is fine. */
function Trouble({ account, now }: { readonly account: Account; readonly now: number }) {
	const { t } = useMessages(messages);
	const { name, reason, loginWarning, loginEndsAt, overage } = account;
	const known = REASONS.find((each) => each === reason);
	const why =
		known !== undefined
			? t(`reason_${known}`)
			: reason !== ""
				? reason.replaceAll("_", " ")
				: loginWarning
					? t("loginEnds", until(loginEndsAt, now))
					: undefined;
	const command = signInCommand(account);
	return (
		<>
			{why === undefined ? null : (
				<p className={styles.trouble} data-level="warning" data-mcc-trouble={name}>
					{command === undefined ? t("wrong", name, why) : t("signIn", name, why)}
					{command === undefined ? null : (
						<>
							{" "}
							<InlineCode>{command}</InlineCode>
						</>
					)}
				</p>
			)}
			{overage > 0 ? <p className={styles.trouble}>{t("overage", name, dollars(overage))}</p> : null}
		</>
	);
}

function DeviceLoad({ load }: { readonly load: Load }) {
	const { t } = useMessages(messages);
	const { cpu, memory, disk, network, storage, online } = load;
	const percentOf = (amount: Load["memory"]) => (amount === null ? null : (100 * amount.used) / amount.total);
	const figure = (percent: number | null, words: string | null) =>
		percent === null || words === null ? (
			<span className={styles.quiet}>{t("unavailable")}</span>
		) : (
			<span data-level={levelOf(Math.round(percent))}>{words}</span>
		);
	const whole = (percent: number | null) => (percent === null ? null : `${Math.round(percent)}%`);
	const [memoryPercent, diskPercent] = [percentOf(memory), percentOf(disk)];
	const speeds = (words: string | null) => words ?? <span className={styles.quiet}>{t("unavailable")}</span>;
	return (
		<dl aria-label={t("device")} className={styles.load} data-mcc-load="">
			<div>
				<dt>{t("cpu")}</dt>
				<dd>{figure(cpu, whole(cpu))}</dd>
			</div>
			<div>
				<dt>{t("memory")}</dt>
				<dd>{figure(memoryPercent, memory && `${amountText(memory)} · ${whole(memoryPercent)}`)}</dd>
			</div>
			<div>
				<dt>{t("disk")}</dt>
				<dd>{figure(diskPercent, disk && `${amountText(disk)} · ${whole(diskPercent)}`)}</dd>
			</div>
			<div>
				<dt>{t("network")}</dt>
				<dd>
					{online ? (
						speeds(network && `↓ ${bytesText(network.received)}/s · ↑ ${bytesText(network.sent)}/s`)
					) : (
						<span data-level="bad">{t("offline")}</span>
					)}
				</dd>
			</div>
			<div>
				<dt>{t("storage")}</dt>
				<dd>{speeds(storage && `r ${bytesText(storage.read)}/s · w ${bytesText(storage.written)}/s`)}</dd>
			</div>
		</dl>
	);
}
