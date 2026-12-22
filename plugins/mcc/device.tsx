// What stands over the accounts: Claude Code's own state, and the load of the device Pi runs on, on one line or, for the
// details, with every figure.

import { useMessages } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import type { Load, ServiceStatus } from "./contract.ts";
import { amountText, bytesText, levelOf } from "./format.ts";
import { messages } from "./messages.ts";
import styles from "./usage.module.css";

const MARKS = {
	operational: ["●", "good"],
	degraded_performance: ["▲", "warning"],
	partial_outage: ["✕", "bad"],
	major_outage: ["✕", "bad"],
	under_maintenance: ["◆", "warning"],
	unknown: ["?", "quiet"],
} as const;

export function ServiceMark({ status }: { readonly status: ServiceStatus | undefined }) {
	const { t } = useMessages(messages);
	if (status === undefined) return null;
	const [mark, level] = MARKS[status];
	return (
		<span aria-label={t(status)} data-level={level} data-mcc-status={status} role="img" title={t(status)}>
			{mark}
		</span>
	);
}

/** What is wrong with Claude Code, in words; nothing while all is well or nobody knows. */
export function ServiceTrouble({ status }: { readonly status: ServiceStatus | undefined }) {
	const { t } = useMessages(messages);
	if (status === undefined || status === "operational" || status === "unknown") return null;
	return (
		<p className={styles.trouble} data-level={MARKS[status][1]}>
			{t(status)}
		</p>
	);
}

const percentOf = (amount: Load["memory"]) => (amount === null ? null : (100 * amount.used) / amount.total);
const whole = (percent: number | null) => (percent === null ? null : `${Math.round(percent)}%`);
const networkText = ({ network }: Load) =>
	network && `↓ ${bytesText(network.received)}/s · ↑ ${bytesText(network.sent)}/s`;
const storageText = ({ storage }: Load) =>
	storage && `r ${bytesText(storage.read)}/s · w ${bytesText(storage.written)}/s`;

/** `cpu 36% · mem 78% · disk 95% · net ● · io ●`, each figure whole where the pointer rests. */
export function LoadLine({ load }: { readonly load: Load | undefined }) {
	const { t } = useMessages(messages);
	if (load === undefined) return null;
	const { cpu, memory, disk, storage, online } = load;
	const busy = storage !== null && storage.read + storage.written > 0;
	const figure = (name: string, percent: number | null, amount: Load["memory"] = null) => (
		<span title={percent === null ? t("unavailable") : amount === null ? undefined : amountText(amount)}>
			{name}{" "}
			<span data-level={percent === null ? undefined : levelOf(Math.round(percent))}>{whole(percent) ?? "–"}</span>
		</span>
	);
	const dot = (name: string, level: string, says: string, speeds: string | null, mark = "●") => (
		<span title={speeds === null ? says : `${says}: ${speeds}`}>
			{name}{" "}
			<span aria-label={says} data-level={level} role="img">
				{mark}
			</span>
		</span>
	);
	return (
		<p className={styles.load} data-mcc-load="" title={t("device")}>
			{figure(t("cpuShort"), cpu)}
			{figure(t("memoryShort"), percentOf(memory), memory)}
			{figure(t("diskShort"), percentOf(disk), disk)}
			{online
				? dot(t("networkShort"), "good", t("online"), networkText(load))
				: dot(t("networkShort"), "bad", t("offline"), null, "○")}
			{storage === null
				? dot(t("storageShort"), "quiet", t("unavailable"), null)
				: dot(t("storageShort"), busy ? "good" : "quiet", t(busy ? "busy" : "idle"), storageText(load))}
		</p>
	);
}

/** The same with its amounts and speeds. */
export function LoadDetails({ load }: { readonly load: Load | undefined }) {
	const { t } = useMessages(messages);
	if (load === undefined) return null;
	const { cpu, memory, disk, online } = load;
	const [memoryPercent, diskPercent] = [percentOf(memory), percentOf(disk)];
	const missing = <span className={styles.quiet}>{t("unavailable")}</span>;
	const figure = (percent: number | null, words: string | null) =>
		percent === null ? missing : <span data-level={levelOf(Math.round(percent))}>{words}</span>;
	const row = (name: string, value: ReactNode) => (
		<div>
			<dt>{name}</dt>
			<dd>{value}</dd>
		</div>
	);
	return (
		<dl aria-label={t("device")} className={styles.loadDetails} data-mcc-load="details">
			{row(t("cpu"), figure(cpu, whole(cpu)))}
			{row(t("memory"), figure(memoryPercent, memory && `${amountText(memory)} · ${whole(memoryPercent)}`))}
			{row(t("disk"), figure(diskPercent, disk && `${amountText(disk)} · ${whole(diskPercent)}`))}
			{row(t("network"), online ? (networkText(load) ?? missing) : <span data-level="bad">{t("offline")}</span>)}
			{row(t("storage"), storageText(load) ?? missing)}
		</dl>
	);
}
