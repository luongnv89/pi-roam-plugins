// The accounts in the coding app's sidebar, under the places: each with its two percents, or folded to the highest ones.
// Nothing at all, no heading either, for anyone but an owner, where mcc isn't installed, or once turned off.

import { IconButton } from "@earendil-works/elanor-react";
import {
	ErrorLine,
	ExpandLessIcon,
	ExpandMoreIcon,
	RefreshIcon,
	useAction,
	useHeld,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { useId } from "react";
import { type Account, type Limit, MccUsage } from "./contract.ts";
import { dollars, levelOf, peakOf, percentText, spentPercent, until } from "./format.ts";
import { messages } from "./messages.ts";
import { SidebarPreference } from "./preference.ts";
import { DefaultMark } from "./table.tsx";
import styles from "./usage.module.css";
import { useUsage } from "./use-usage.ts";

const NOTHING = [] as const;
const NO_PARAMS = {};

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
	const { usage, refresh, refreshing, error } = useUsage(hold.kind === "ready" ? hold.held.plain : undefined);
	if (usage === undefined || usage.missing || (usage.accounts.length === 0 && usage.problem === "")) return null;
	const { accounts } = usage;
	const peak = (limit: "first" | "week") => {
		const percent = peakOf(accounts, limit);
		return percent === undefined ? "–" : percentText(percent);
	};
	return (
		<section aria-labelledby={label} className={styles.section} data-mcc-sidebar="">
			<div className={styles.sectionHead}>
				<span className={styles.sectionTitle} id={label}>
					{t(folded ? "short" : "title")}
				</span>
				{folded ? <span className={styles.quiet}>{t("peak", peak("first"), peak("week"))}</span> : null}
				<IconButton
					aria-label={t(refreshing ? "refreshing" : "refresh")}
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
			</div>
			<ErrorLine text={error} />
			{usage.problem === "" ? null : <p className={styles.trouble}>{usage.problem}</p>}
			{folded ? null : (
				<ul className={styles.accounts}>
					{accounts.map((account) => (
						<AccountLine account={account} key={account.name} />
					))}
				</ul>
			)}
		</section>
	);
}

function AccountLine({ account }: { readonly account: Account }) {
	const { t } = useMessages(messages);
	const { name, apiKey, first, week, cost, isDefault, provider, reason, loginWarning } = account;
	const spent = spentPercent(account);
	return (
		<li data-mcc-line={name}>
			<span className={styles.lineName}>
				<span className={styles.lineText}>{name}</span>
				{isDefault ? <DefaultMark /> : null}
				{reason !== "" || loginWarning ? <span data-level="warning">⚠</span> : null}
			</span>
			{apiKey ? (
				<span data-level={spent === undefined ? undefined : levelOf(Math.round(spent))} title={t("spend")}>
					{cost === null ? t("noCost") : t("cost", dollars(cost))}
				</span>
			) : (
				<>
					<Percent label={provider === "devin" ? "1d" : "5h"} limit={first} />
					<Percent label="wk" limit={week} />
				</>
			)}
		</li>
	);
}

function Percent({ label, limit }: { readonly label: string; readonly limit: Limit | null }) {
	const { t } = useMessages(messages);
	const left = until(limit?.resetsAt ?? "", Date.now());
	return (
		<span title={left === "" ? undefined : t("resetsIn", left)}>
			<span className={styles.quiet}>{label}</span>{" "}
			{limit === null ? (
				"–"
			) : (
				<span data-level={levelOf(Math.round(limit.percent))}>{percentText(limit.percent)}</span>
			)}
		</span>
	);
}
