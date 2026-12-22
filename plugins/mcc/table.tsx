// Every account as a row: how much of its limits is used, with the time each starts over; or, for the details, when it
// was last used, when its login ends, how old its numbers are and when its limits start over on the clock.

import { useMessages } from "@earendil-works/pi-roam/v1/web";
import type { Account, Limit } from "./contract.ts";
import { clock, dollars, isOld, levelOf, percentText, since, spentPercent, until } from "./format.ts";
import { messages } from "./messages.ts";
import styles from "./usage.module.css";

type TableProps = {
	readonly accounts: readonly Account[];
	/** The account the session's folder uses; `""`: none. */
	readonly here: string;
	readonly now: number;
};

export function UsageTable({ accounts, here, now }: TableProps) {
	const { t } = useMessages(messages);
	// One column per model some account has a limit for.
	const models = [...new Set(accounts.flatMap((account) => account.models.map(({ name }) => name)))];
	return (
		<table className={styles.table} data-mcc-table="usage">
			<thead>
				<tr>
					<th scope="col">{t("account")}</th>
					<th scope="col">{t("first")}</th>
					<th scope="col">{t("week")}</th>
					{models.map((name) => (
						<th key={name} scope="col">
							{name}
						</th>
					))}
				</tr>
			</thead>
			<tbody>
				{accounts.map((account) => (
					<tr data-mcc-account={account.name} key={account.name}>
						<Name account={account} here={here} />
						{account.apiKey ? (
							<td colSpan={2 + models.length}>
								<Spend account={account} />
							</td>
						) : (
							<>
								<td>
									<Daily account={account} />
									<LimitCell limit={account.first} now={now} />
								</td>
								<td>
									<LimitCell limit={account.week} now={now} />
									<Age iso={account.updatedAt} now={now} />
								</td>
								{models.map((name) => {
									const model = account.models.find((each) => each.name === name);
									return (
										<td key={name}>
											{/* It starts over with the week. */}
											<LimitCell limit={model && { percent: model.percent, resetsAt: "" }} now={now} />
											{model === undefined ? null : <Age iso={account.modelsUpdatedAt} now={now} />}
										</td>
									);
								})}
							</>
						)}
					</tr>
				))}
			</tbody>
		</table>
	);
}

export function DetailsTable({ accounts, here, now }: TableProps) {
	const { t, locale } = useMessages(messages);
	const ago = (iso: string) => since(iso, now) || "–";
	return (
		<table className={styles.table} data-mcc-table="details">
			<thead>
				<tr>
					<th scope="col">{t("account")}</th>
					<th scope="col">{t("used")}</th>
					<th scope="col">{t("login")}</th>
					<th scope="col">{t("read")}</th>
					<th scope="col">{t("firstResets")}</th>
					<th scope="col">{t("weekResets")}</th>
				</tr>
			</thead>
			<tbody>
				{accounts.map((account) => {
					const left = until(account.loginEndsAt, now);
					const firstResets = clock(account.first?.resetsAt ?? "", now, locale);
					return (
						<tr data-mcc-account={account.name} key={account.name}>
							<Name account={account} here={here} />
							<td>{ago(account.lastActivity)}</td>
							<td data-level={account.loginWarning ? "warning" : undefined}>
								{left === "now" ? t("ended") : left || "–"}
							</td>
							<td data-level={isOld(account.updatedAt, now) ? "warning" : undefined}>
								{ago(account.updatedAt)}
							</td>
							<td>
								{firstResets === "" ? null : <Daily account={account} />}
								{firstResets || "–"}
							</td>
							<td>{clock(account.week?.resetsAt ?? "", now, locale) || "–"}</td>
						</tr>
					);
				})}
			</tbody>
		</table>
	);
}

function Name({ account, here }: { readonly account: Account; readonly here: string }) {
	const { t } = useMessages(messages);
	const mark = here !== "" && account.name === here;
	return (
		<th scope="row">
			<span>
				<span className={styles.here}>
					{mark ? (
						<span aria-label={t("here")} data-mcc-here="" role="img" title={t("here")}>
							►
						</span>
					) : null}
				</span>
				{account.name}
				{account.isDefault ? (
					<>
						{" "}
						<DefaultMark />
					</>
				) : null}
			</span>
		</th>
	);
}

/** After the name of the account mcc uses where nothing else is set. */
export function DefaultMark() {
	const { t } = useMessages(messages);
	return (
		<span aria-label={t("usual")} className={styles.quiet} data-mcc-default="" role="img" title={t("usual")}>
			★
		</span>
	);
}

/** Before a limit under "5 hours" that is Devin's daily one. */
function Daily({ account }: { readonly account: Account }) {
	const { t } = useMessages(messages);
	return account.provider === "devin" ? <span className={styles.quiet}>{t("daily")} </span> : null;
}

/** After numbers more than an hour old. */
function Age({ iso, now }: { readonly iso: string; readonly now: number }) {
	const { t } = useMessages(messages);
	return isOld(iso, now) ? <span className={styles.old}> {t("old", since(iso, now))}</span> : null;
}

function LimitCell({ limit, now }: { readonly limit: Limit | null | undefined; readonly now: number }) {
	const { t } = useMessages(messages);
	if (limit === null || limit === undefined) return <span className={styles.quiet}>–</span>;
	const left = until(limit.resetsAt, now);
	return (
		<span className={styles.limit} title={left === "" ? undefined : t("resetsIn", left)}>
			<Bar percent={limit.percent} />
			<span data-level={levelOf(Math.round(limit.percent))}>{percentText(limit.percent)}</span>
			{left === "" ? null : <span className={styles.left}>{left}</span>}
		</span>
	);
}

function Spend({ account }: { readonly account: Account }) {
	const { t } = useMessages(messages);
	const { cost, budget } = account;
	const percent = spentPercent(account);
	const words =
		cost === null
			? budget === null
				? t("noCost")
				: t("noCostOf", dollars(budget))
			: budget === null
				? t("cost", dollars(cost))
				: t("costOf", dollars(cost), dollars(budget));
	return (
		<span className={styles.limit} title={t("spend")}>
			{percent === undefined ? null : <Bar percent={percent} />}
			<span>{words}</span>
			{percent === undefined ? null : <span data-level={levelOf(Math.round(percent))}>{percentText(percent)}</span>}
		</span>
	);
}

/** Its percent is written beside it. */
function Bar({ percent }: { readonly percent: number }) {
	return (
		<span aria-hidden className={styles.bar} data-level={levelOf(Math.round(percent))}>
			<span style={{ inlineSize: `${Math.min(100, Math.max(0, percent))}%` }} />
		</span>
	);
}
