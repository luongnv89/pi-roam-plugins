// The figures in the row under a session's message box (`ComposerParts`' `footer` slot), between the model picker and Pi
// Roam's own figures (line.module.css): CPU and memory, the context's zone, the response speed.
import type { SessionId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { AgentConversation, ConversationChoice } from "@earendil-works/pi-roam/v1/sessions";
import { type ConversationView, type LiveState, useHeld, useMessages } from "@earendil-works/pi-roam/v1/web";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { useSessionModels } from "@earendil-works/pi-roam/v1/web/providers";
import { useConversationLocation } from "@earendil-works/pi-roam/v1/web/sessions";
import type { ComposerButtonProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { useMemo } from "react";
import { Status } from "./contract.ts";
import { contextTokens, loadLevel, speedLevel, speedOf, speedText, zoneOf } from "./figures.ts";
import styles from "./line.module.css";
import { messages } from "./messages.ts";
import { usePolled } from "./polled.ts";
import { ShownPreference } from "./preference.ts";

const SYSTEM_MS = 10_000;

const VIEW = ["view"] as const;
const MODEL = ["model"] as const;
const NOTHING = [] as const;

type At = { readonly session: SessionId; readonly conversation: ConversationKey };

/** The figures, in a session only (a start screen's composer has none) and unless the person turned them off. */
export function Statusline({ where }: ComposerButtonProps) {
	const [shown] = usePreference(ShownPreference);
	const { t } = useMessages(messages);
	const { session, conversation } = where;
	if (session === undefined || conversation === undefined || shown === "off") return null;
	return (
		<section aria-label={t("line")} className={styles.line} data-statusline="" key={conversation}>
			<System conversation={conversation} session={session} />
			<Model conversation={conversation} session={session} />
		</section>
	);
}

function System({ session, conversation }: At) {
	const { t } = useMessages(messages);
	const place = useConversationLocation(session, conversation);
	const machine = place.kind === "ready" ? place.chosen?.machine : undefined;
	const hold = useHeld(Status, { session }, NOTHING);
	const status = hold.kind === "ready" ? hold.held.plain : undefined;
	const load = usePolled(status === undefined ? undefined : machine, SYSTEM_MS, (ctx) =>
		status!.system({ machine: machine! }, ctx),
	);
	if (load === undefined || load === null) return null;
	return (
		<span className={styles.figure} data-statusline-figure="system" title={t("system")}>
			{load.cpu === undefined ? null : <span data-level={loadLevel(load.cpu)}>CPU {Math.round(load.cpu)}%</span>}
			<span data-level={loadLevel(load.memory)}>MEM {Math.round(load.memory)}%</span>
		</span>
	);
}

/** The context's zone (its tokens in the tooltip: the row says them already) and the speed. */
function Model({ session, conversation }: At) {
	const { t } = useMessages(messages);
	const feed = useHeld(AgentConversation, { session, conversation }, VIEW);
	const view = feed.kind === "ready" ? (feed.held.data.view as ConversationView | null) : null;
	const choice = useHeld(ConversationChoice, { session, conversation }, MODEL);
	const offered = useSessionModels(session, "own");
	const entries = view?.entries;
	const before = view?.before;
	const used = useMemo(
		() =>
			entries === undefined ? undefined : contextTokens({ entries, ...(before === undefined ? {} : { before }) }),
		[entries, before],
	);
	const model = choice.kind === "ready" ? choice.held.data.model : null;
	if (view === null || model === null) return null;
	const rows = offered.kind === "ready" ? offered.rows : [];
	const info = rows.find((row) => row.provider === model.provider)?.models.find((row) => row.model === model.model);
	const size = info?.contextWindow ?? 0;
	const generation = (view.docs["pi.live"] as LiveState | undefined)?.generation;
	const speed = speedOf(view.entries, model.model, generation?.message, Date.now());
	const zone = used === undefined || size <= 0 ? undefined : zoneOf(used, size);
	const left = Math.max(0, size - (used ?? 0));
	return (
		<>
			{zone === undefined ? null : (
				<span
					className={styles.figure}
					data-level={zone.level}
					data-statusline-figure="context"
					title={t("context", left.toLocaleString(), ((100 * left) / size).toFixed(1))}
				>
					<span aria-hidden>{zone.icon}</span>
					<span>{zone.name}</span>
				</span>
			)}
			<span
				className={styles.figure}
				data-level={speedLevel(speed)}
				data-statusline-figure="speed"
				title={t("speed")}
			>
				{speedText(speed)} tps{generation === undefined ? "" : "…"}
			</span>
		</>
	);
}
