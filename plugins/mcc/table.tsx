// Every account on a line, as `mcc usage` numbers them: how much of its two limits is used, and when each starts over.
// For the details, a table: its models' own limits, when it was last used, when its login ends, how old its numbers are and when its limits
// start over on the clock.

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

/** One column per model some account has a limit for. */
function modelsOf(accounts: readonly Account[]): readonly string[] {
	return [...new Set(accounts.flatMap((account) => account.models.map(({ name }) => name)))];
}

/** `brief`: only what the sidebar has room for, a long name cut. */
export function AccountsTable({ accounts, here, now, brief = false }: TableProps & { readonly brief?: boolean }) {
	const { t } = useMessages(messages);
	const models = brief ? [] : modelsOf(accounts);
	return (
		<table className={styles.accounts} data-brief={brief || undefined} data-mcc-table="accounts">
			<thead className={styles.hidden}>
				<tr>
					<th scope="col">{t("number")}</th>
					<th scope="col">{t("account")}</th>
					<th scope="col">{t("first")}</th>
					<th scope="col">{t("firstResets")}</th>
					<th scope="col">{t("week")}</th>
					<th scope="col">{t("weekResets")}</th>
					{models.map((name) => (
						<th className={styles.extra} key={name} scope="col">
							{name}
						</th>
					))}
					{brief ? null : (
						<th className={styles.extra} scope="col">
							{t("read")}
						</th>
					)}
				</tr>
			</thead>
			<tbody>
				{accounts.map((account, index) => (
					<tr data-mcc-account={account.name} key={account.name}>
						<td className={styles.number}>
							<Here account={account} here={here} />
							{index + 1}
						</td>
						<Name account={account} />
						{account.apiKey ? (
							<td colSpan={4}>
								<Spend account={account} brief={brief} />
							</td>
						) : (
							<>
								<LimitCells daily={account.provider === "devin"} limit={account.first} now={now} />
								<LimitCells limit={account.week} now={now} />
							</>
						)}
						{models.map((name) => (
							<td className={styles.extra} key={name}>
								{account.models.some((model) => model.name === name) ? (
									<>
										<span className={styles.quiet}>{name}</span>{" "}
										<Model account={account} name={name} now={now} />
									</>
								) : null}
							</td>
						))}
						{brief ? null : (
							<td className={styles.extra}>
								{account.apiKey ? null : <Age iso={account.updatedAt} now={now} />}
							</td>
						)}
					</tr>
				))}
			</tbody>
		</table>
	);
}

/** In a panel too narrow for its columns, each account's figures stand under its name, after their `data-label`. */
export function DetailsTable({ accounts, here, now }: TableProps) {
	const { t, locale } = useMessages(messages);
	const ago = (iso: string) => since(iso, now) || "–";
	const models = modelsOf(accounts);
	return (
		<table className={styles.details} data-mcc-table="details">
			<thead>
				<tr>
					<th scope="col">{t("account")}</th>
					{models.map((name) => (
						<th key={name} scope="col">
							{name}
						</th>
					))}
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
					const daily = account.provider === "devin";
					return (
						<tr data-mcc-account={account.name} key={account.name}>
							<th scope="row">
								<span className={styles.mark}>
									<Here account={account} here={here} />
								</span>
								<NameWords account={account} />
							</th>
							{models.map((name) => (
								<td data-label={name} key={name}>
									<Model account={account} name={name} now={now} />
								</td>
							))}
							<td data-label={t("used")}>{ago(account.lastActivity)}</td>
							<td data-label={t("login")} data-level={account.loginWarning ? "warning" : undefined}>
								{left === "now" ? (
									t("ended")
								) : left === "" ? (
									"–"
								) : account.loginWarning ? (
									left
								) : (
									<Units time={left} />
								)}
							</td>
							<td data-label={t("read")} data-level={isOld(account.updatedAt, now) ? "warning" : undefined}>
								{ago(account.updatedAt)}
							</td>
							<td data-label={t(daily ? "resets" : "firstResets")}>
								{daily && firstResets !== "" ? <span className={styles.quiet}>{t("daily")} </span> : null}
								{firstResets || "–"}
							</td>
							<td data-label={t("weekResets")}>{clock(account.week?.resetsAt ?? "", now, locale) || "–"}</td>
						</tr>
					);
				})}
			</tbody>
		</table>
	);
}

/** Before the account `mcc run` would start here. */
function Here({ account, here }: { readonly account: Account; readonly here: string }) {
	const { t } = useMessages(messages);
	if (here === "" || account.name !== here) return null;
	return (
		<span aria-label={t("here")} className={styles.here} data-mcc-here="" role="img" title={t("here")}>
			►
		</span>
	);
}

function Name({ account }: { readonly account: Account }) {
	const { t } = useMessages(messages);
	return (
		<th scope="row">
			<span className={styles.name}>
				<NameWords account={account} />
				{account.reason !== "" || account.loginWarning ? (
					<span aria-label={t("trouble")} data-level="warning" role="img" title={t("trouble")}>
						⚠
					</span>
				) : null}
			</span>
		</th>
	);
}

/** mcc's default account in a color of its own, as mcc prints it, and in words for who can't see that. */
function NameWords({ account: { name, isDefault } }: { readonly account: Account }) {
	const { t } = useMessages(messages);
	return (
		<span className={styles.nameWords} data-usual={isDefault || undefined} title={isDefault ? t("usual") : undefined}>
			{name}
			{isDefault ? (
				<span className={styles.hidden} data-mcc-default="">
					{" "}
					({t("usual")})
				</span>
			) : null}
		</span>
	);
}

/** After numbers more than an hour old. */
function Age({ iso, now }: { readonly iso: string; readonly now: number }) {
	const { t } = useMessages(messages);
	return isOld(iso, now) ? <span className={styles.quiet}>{t("old", since(iso, now))}</span> : null;
}

/** A limit's percent, and how long until it starts over. `daily`: Devin's, where the others have five hours. */
function LimitCells({
	limit,
	daily = false,
	now,
}: {
	readonly limit: Limit | null;
	readonly daily?: boolean;
	readonly now: number;
}) {
	const { t } = useMessages(messages);
	return (
		<>
			<td className={styles.percent}>
				{daily ? (
					<span className={styles.quiet} title={t("daily")}>
						1d{" "}
					</span>
				) : null}
				{limit === null ? <span className={styles.quiet}>–</span> : <Percent percent={limit.percent} />}
			</td>
			<td>{limit === null ? null : <Left iso={limit.resetsAt} now={now} />}</td>
		</>
	);
}

function Percent({ percent }: { readonly percent: number }) {
	return <span data-level={levelOf(Math.round(percent))}>{percentText(percent)}</span>;
}

function Left({ iso, now }: { readonly iso: string; readonly now: number }) {
	const { t } = useMessages(messages);
	const left = until(iso, now);
	if (left === "") return null;
	return (
		<span title={t("resetsIn", left)}>
			<Units time={left} />
		</span>
	);
}

/** `3d17h`, its days, hours and minutes each in a color of its own, so that `5d16h` and `16h05` don't look alike. */
function Units({ time }: { readonly time: string }) {
	return (time.match(/\d+[dhm]?/g) ?? [time]).map((part) => (
		<span data-unit={part.endsWith("d") ? "days" : part.endsWith("h") ? "hours" : "minutes"} key={part}>
			{part}
		</span>
	));
}

/** A model's own weekly limit. It starts over with the week. */
function Model({ account, name, now }: { readonly account: Account; readonly name: string; readonly now: number }) {
	const model = account.models.find((each) => each.name === name);
	if (model === undefined) return <span className={styles.quiet}>–</span>;
	return (
		<>
			<Percent percent={model.percent} /> <Age iso={account.modelsUpdatedAt} now={now} />
		</>
	);
}

function Spend({ account, brief }: { readonly account: Account; readonly brief: boolean }) {
	const { t } = useMessages(messages);
	const { cost, budget } = account;
	const percent = spentPercent(account);
	const words =
		cost === null
			? budget === null || brief
				? t("noCost")
				: t("noCostOf", dollars(budget))
			: budget === null || brief
				? t("cost", dollars(cost))
				: t("costOf", dollars(cost), dollars(budget));
	return (
		<span title={t("spend")}>
			{words} {percent === undefined ? null : <Percent percent={percent} />}
		</span>
	);
}
