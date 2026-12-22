// The accounts in the coding app's sidebar, under the places: each with how much of its limits is used and when they
// start over, under the device's load; or folded to the highest percents. Nothing at all, no heading either, for anyone
// but an owner, where mcc isn't installed, or once turned off.

import { IconButton } from "@earendil-works/elanor-react";
import {
	ErrorLine,
	ExpandLessIcon,
	ExpandMoreIcon,
	RefreshIcon,
	useAction,
	useHeld,
	useMessages,
	usePageSlot,
} from "@earendil-works/pi-roam/v1/web";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import type { SideCommandsProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { useEffect, useId } from "react";
import { type Account, MccUsage } from "./contract.ts";
import { OnPage } from "./contract.web.ts";
import { LoadLine, ServiceMark, ServiceTrouble } from "./device.tsx";
import { peakOf, percentText, since } from "./format.ts";
import { messages } from "./messages.ts";
import { SidebarPreference } from "./preference.ts";
import { AccountsTable } from "./table.tsx";
import styles from "./usage.module.css";
import { type Server, STATUS_MS, useHere, usePolled, useUsage } from "./use-usage.ts";

const NOTHING = [] as const;
const NO_PARAMS = {};
/** Slower than the panel's: the sidebar is always there. */
const LOAD_MS = 10_000;

export function UsageSection() {
	const [shown] = usePreference(SidebarPreference);
	return shown === "off" ? null : <Accounts folded={shown === "folded"} />;
}

function Accounts({ folded }: { readonly folded: boolean }) {
	const { t } = useMessages(messages);
	const label = useId();
	const [, setShown] = usePreference(SidebarPreference);
	const folding = useAction();
	const hold = useHeld(MccUsage, NO_PARAMS, NOTHING);
	const server = hold.kind === "ready" ? hold.held.plain : undefined;
	const { usage, refresh, refreshing, error } = useUsage(server);
	if (server === undefined || usage === undefined || usage.missing) return null;
	if (usage.accounts.length === 0 && usage.problem === "") return null;
	const { accounts } = usage;
	const looked = since(usage.refreshedAt, Date.now());
	const peak = (limit: "first" | "week") => {
		const percent = peakOf(accounts, limit);
		return percent === undefined ? "–" : percentText(percent);
	};
	return (
		<section aria-labelledby={label} className={styles.section} data-mcc-sidebar="">
			<div className={styles.head}>
				<span className={styles.title} id={label}>
					{t(folded ? "short" : "title")}
				</span>
				{folded ? null : <Service server={server} />}
				<span className={styles.tools}>
					{folded ? <span className={styles.quiet}>{t("peak", peak("first"), peak("week"))}</span> : null}
					{folded || looked === "" ? null : <span className={styles.quiet}>{t("updated", looked)}</span>}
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
					<IconButton
						aria-expanded={!folded}
						aria-label={t(folded ? "unfold" : "fold")}
						data-mcc-fold=""
						onClick={() => void folding.overlap((ctx) => setShown(folded ? "open" : "folded", ctx))}
					>
						{folded ? <ExpandMoreIcon /> : <ExpandLessIcon />}
					</IconButton>
				</span>
			</div>
			{folded ? null : <Device server={server} />}
			<ErrorLine text={error} />
			{usage.problem === "" ? null : <p className={styles.trouble}>{usage.problem}</p>}
			{folded || accounts.length === 0 ? null : <Table accounts={accounts} server={server} />}
		</section>
	);
}

function Service({ server }: { readonly server: Server }) {
	return <ServiceMark status={useStatus(server)} />;
}

function useStatus(server: Server) {
	return usePolled("status", STATUS_MS, (ctx) => server.status({}, ctx));
}

function Device({ server }: { readonly server: Server }) {
	const load = usePolled("load", LOAD_MS, (ctx) => server.load({}, ctx));
	return (
		<>
			<ServiceTrouble status={useStatus(server)} />
			<LoadLine load={load} />
		</>
	);
}

type Conversation = Pick<SideCommandsProps<undefined>, "session" | "conversation">;
type Shown = { readonly accounts: readonly Account[]; readonly server: Server };

/** The accounts, with the one of the conversation on the page marked. */
function Table({ accounts, server }: Shown) {
	const [on] = usePageSlot(OnPage);
	return on === null ? (
		<AccountsTable accounts={accounts} brief here="" now={Date.now()} />
	) : (
		<TableOn accounts={accounts} server={server} {...on} />
	);
}

function TableOn({ accounts, server, session, conversation }: Shown & Conversation) {
	const here = useHere(server, session, conversation);
	return <AccountsTable accounts={accounts} brief here={here} now={Date.now()} />;
}

/** In every session's view, drawing nothing: tells the sidebar which conversation is on the page. */
export function TellSidebar({ session, conversation }: SideCommandsProps<undefined>) {
	const [, setOn] = usePageSlot(OnPage);
	useEffect(() => {
		const on = { session, conversation };
		setOn(on);
		// Another session's may have come before this one goes.
		return () => setOn((now) => (now === on ? null : now));
	}, [session, conversation, setOn]);
	return null;
}
