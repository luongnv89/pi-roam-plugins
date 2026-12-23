// Where a session works, on a line under its composer (`ComposerParts`' `below` slot): the machine, the project and the
// folder. The footer's row has no room for it beside the figures (line.tsx).
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { fromHome } from "@earendil-works/pi-roam/v1";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";
import { Files } from "@earendil-works/pi-roam/v1/files";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { Popover, useHeld, useLocate, useMessages, useNames } from "@earendil-works/pi-roam/v1/web";
import { useMachines } from "@earendil-works/pi-roam/v1/web/environments";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { useConversationLocation } from "@earendil-works/pi-roam/v1/web/sessions";
import type { ComposerButtonProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { Status } from "./contract.ts";
import { messages } from "./messages.ts";
import { usePolled } from "./polled.ts";
import { ShownPreference } from "./preference.ts";
import styles from "./where.module.css";

const HOSTNAME_MS = 600_000;

/** How long the line waits for the machine, and then for its name, before it shows what it has. */
const NAME_WAIT_MS = 3_000;

/** The name Pi Roam gives the device it runs on: it says nothing to someone with several, or on their phone. */
const UNNAMED = "This device";

const HOME = ["home"] as const;
const NOTHING = [] as const;

/** The line, in a session only and unless the person turned the statusline off. */
export function Where({ where }: ComposerButtonProps) {
	const [shown] = usePreference(ShownPreference);
	const { session, conversation } = where;
	if (session === undefined || conversation === undefined || shown === "off") return null;
	return <Place conversation={conversation} key={conversation} session={session} />;
}

function Place({ session, conversation }: { readonly session: SessionId; readonly conversation: ConversationKey }) {
	const { t } = useMessages(messages);
	const location = useConversationLocation(session, conversation);
	const chosen = location.kind === "ready" ? location.chosen : null;
	const machine = useMachineName(session, location);
	const project = useProjectName(session);
	const folder = useFolder(session, chosen?.machine, chosen?.folder);
	// An empty line of the same height: a name replaced or added would move the rest of the centred line.
	if (machine === null)
		return (
			<div aria-hidden className={styles.where} data-statusline-where-pending="">
				{"\u00a0"}
			</div>
		);
	if (machine === undefined && project === undefined && folder === undefined) return null;
	return (
		<section aria-label={t("where")} className={styles.where} data-statusline-where="">
			{machine === undefined ? null : <Label name="machine" text={machine} title={t("machine", machine)} />}
			{project === undefined ? null : <Label name="project" text={project} title={t("project", project)} />}
			{folder === undefined ? null : <Folder path={chosen!.folder} text={folder} />}
		</section>
	);
}

type LabelProps = { readonly name: "machine" | "project"; readonly text: string; readonly title: string };

/** One name, maybe cut: assistive technology reads `title` in its place (an image's label stands for all it holds). */
function Label({ name, text, title }: LabelProps) {
	return (
		<span aria-label={title} className={styles.part} data-statusline-where-part={name} role="img" title={title}>
			<Text>{text}</Text>
		</span>
	);
}

/** The folder, the part most often cut: a press shows the whole path, where a touch screen has no tooltip. */
function Folder({ path, text }: { readonly path: string; readonly text: string }) {
	const { t } = useMessages(messages);
	const title = t("folder", path);
	return (
		<span className={styles.part} data-statusline-where-part="folder">
			<Popover.Root>
				<Popover.Trigger aria-label={title} className={styles.press} title={title}>
					<Text>{text}</Text>
				</Popover.Trigger>
				<Popover.Portal>
					<Popover.Positioner side="top" sideOffset={4}>
						<Popover.Popup data-statusline-where-path="">
							<Popover.Title>{t("folderTitle")}</Popover.Title>
							<Popover.Description className={styles.path}>
								<bdi>{path}</bdi>
							</Popover.Description>
						</Popover.Popup>
					</Popover.Positioner>
				</Popover.Portal>
			</Popover.Root>
		</span>
	);
}

function Text({ children }: { readonly children: ReactNode }) {
	return (
		<span className={styles.text}>
			<bdi>{children}</bdi>
		</span>
	);
}

/**
 * The machine by the name people gave it, the device Pi runs on by its host name while it has none. `null` while that
 * is still to come, for `NAME_WAIT_MS` at most; "This device" only where the host name is refused, failed or late.
 */
function useMachineName(
	session: SessionId,
	location: ReturnType<typeof useConversationLocation>,
): string | null | undefined {
	const machine = location.kind === "ready" ? location.chosen?.machine : undefined;
	const machines = useMachines(session);
	const name = machines.kind === "ready" ? machines.rows.find((row) => row.machine === machine)?.name : undefined;
	const hold = useHeld(Status, { session }, NOTHING);
	const status = hold.kind === "ready" ? hold.held.plain : undefined;
	const asked = status !== undefined && name === UNNAMED ? machine : undefined;
	const hostname = usePolled(asked, HOSTNAME_MS, (ctx) => status!.hostname({ machine: machine! }, ctx), null);
	const answering = hold.kind === "loading" || hold.kind === "ready";
	// Two waits, each with the whole time: a machine slow to load must not use up its host name's.
	const pending =
		location.kind === "loading" || (machine !== undefined && machines.kind === "loading")
			? "machine"
			: name === UNNAMED && hostname === undefined && answering
				? "name"
				: undefined;
	const late = useLasting(pending, NAME_WAIT_MS);
	return pending !== undefined && !late ? null : hostname || name;
}

/** Whether `what`, if any, has been the same for `ms`. */
function useLasting(what: string | undefined, ms: number): boolean {
	const [lasting, setLasting] = useState<string>();
	useEffect(() => {
		if (what === undefined) return;
		const timer = setTimeout(() => setLasting(what), ms);
		return () => {
			clearTimeout(timer);
			setLasting(undefined);
		};
	}, [what, ms]);
	return what !== undefined && lasting === what;
}

/** The place the session is in: its project, or Global. */
function useProjectName(session: SessionId): string | undefined {
	const names = useNames();
	const target = useMemo(() => ({ kind: "workspace", workspace: session }) as const, [session]);
	const located = useLocate(target);
	const place = located.kind === "ready" ? located.path.at(-2) : undefined;
	return place === undefined ? undefined : names.place(place.kind, place.name);
}

/** The folder as `~/…` below its machine's home once that is known, else its full path. */
function useFolder(session: SessionId, machine: MachineId | undefined, folder: string | undefined): string | undefined {
	const files = useHeld(Files, machine === undefined ? undefined : { workspace: session, machine }, HOME);
	const home = files.kind === "ready" ? files.held.data.home : undefined;
	if (folder === undefined) return undefined;
	return (home?.kind === "found" ? fromHome(folder, home.home) : undefined) ?? folder;
}
