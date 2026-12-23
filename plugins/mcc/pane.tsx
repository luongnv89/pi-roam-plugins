// The usage panel, a side entry of a session's view: every account's usage, what is wrong with any, Claude Code's own
// state, and the load of the device Pi runs on.

import { Button, InlineCode, Text } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { ErrorLine, RefreshIcon, useHeld, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { SidePartProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { useState } from "react";
import { type Account, MccUsage } from "./contract.ts";
import { LoadDetails, LoadLine, ServiceMark, ServiceTrouble } from "./device.tsx";
import { dollars, signInCommand, since, until } from "./format.ts";
import { messages } from "./messages.ts";
import { AccountsTable, DetailsTable } from "./table.tsx";
import styles from "./usage.module.css";
import { type Server, STATUS_MS, useHere, usePolled, useUsage } from "./use-usage.ts";

const NOTHING = [] as const;
const NO_PARAMS = {};
const LOAD_MS = 5_000;

export function UsagePane({ session, conversation }: SidePartProps<undefined>) {
	const { t } = useMessages(messages);
	const hold = useHeld(MccUsage, NO_PARAMS, NOTHING);
	switch (hold.kind) {
		case "loading":
			return <Text className={styles.quiet}>{t("loading")}</Text>;
		case "unavailable":
			return <Text className={styles.quiet}>{hold.why ?? t("ownerOnly")}</Text>;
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
	const [Table, DeviceLoad] = details ? [DetailsTable, LoadDetails] : [AccountsTable, LoadLine];
	const looked = since(usage?.refreshedAt ?? "", now);
	return (
		<div className={styles.pane} data-mcc="">
			<div className={styles.head}>
				<span className={styles.title}>{t("title")}</span>
				<ServiceMark status={status} />
				<span className={styles.tools}>
					{looked === "" ? null : <span className={styles.quiet}>{t("updated", looked)}</span>}
					<Button
						aria-label={t(refreshing ? "refreshing" : "refresh")}
						className={styles.button}
						data-mcc-refresh=""
						density="compact"
						hierarchy="secondary"
						iconStart={<RefreshIcon />}
						onClick={refresh}
						pending={refreshing}
						title={t("refresh")}
					>
						{t("refreshShort")}
					</Button>
					<Button
						aria-pressed={details}
						className={styles.button}
						data-mcc-details=""
						density="compact"
						hierarchy="tertiary"
						onClick={() => setDetails(!details)}
					>
						{t("details")}
					</Button>
				</span>
			</div>
			<ServiceTrouble status={status} />
			<DeviceLoad load={load} />
			{usage === undefined ? <Text className={styles.quiet}>{t("loading")}</Text> : null}
			<ErrorLine text={usage?.problem || undefined} />
			{usage !== undefined && usage.problem === "" && usage.accounts.length === 0 ? (
				<Text className={styles.quiet}>{t("noAccounts")}</Text>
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
