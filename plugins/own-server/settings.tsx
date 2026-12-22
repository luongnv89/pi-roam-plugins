// The own server's Settings part. First what most people want: one button making this device the server, then its link.
// and who to let in (`invite.tsx`). In a sheet of its own, a server elsewhere over SSH: the switch, how it stands, the fields, the web server's configuration.

import { Button, CodeSnippet, CopyButton, Stack } from "@earendil-works/elanor-react";
import {
	ErrorLine,
	InputRow,
	RowHeading,
	RowList,
	RowNote,
	SheetFrame,
	SwitchRow,
	type ThingSettingsProps,
	useAction,
	useMessages,
	useNarrowViewport,
	useSheet,
	useWatch,
	ValueRow,
} from "@earendil-works/pi-roam/v1/web";
import { SettingsDetailSheet } from "@earendil-works/pi-roam/v1/web/things";
import { useState } from "react";
import type { OwnServerKind, Reach, Setup, TunnelStatus } from "./contract.ts";
import { LetIn } from "./invite.tsx";
import { messages } from "./messages.ts";
import { caddySite, hostOf, portOf, targetOf } from "./own.ts";

/** What the part reads: its registration's `read` (`web.tsx`). */
export const SETTINGS_READ = ["on", "relayFirst", "device", "link", "power", "leftover"] as const;

/** The port offered first. */
const PORT = "18790";

export function OwnServerSettings({ held, readOnly }: ThingSettingsProps<typeof OwnServerKind, typeof SETTINGS_READ>) {
	const { on, relayFirst, device } = held.data;
	const { t } = useMessages(messages);
	const sheet = useSheet();
	const Frame = useNarrowViewport() ? SettingsDetailSheet : SheetFrame;
	const sharing = on || device.status === "on";
	return (
		<Stack align="stretch" gap="small" data-own-server="">
			<RowNote>{t("help")}</RowNote>
			<ThisDevice held={held} readOnly={readOnly} />
			{sharing && relayFirst ? <RowNote>{t("relayFirst")}</RowNote> : null}
			{sharing && !readOnly ? <LetIn /> : null}
			{sharing ? <RowNote>{t("more")}</RowNote> : null}
			<Stack align="start">
				<Button data-own-server-elsewhere="" hierarchy="tertiary" onClick={() => sheet.open(ELSEWHERE)}>
					{t("elsewhere")}
				</Button>
			</Stack>
			{sheet.isOpen(ELSEWHERE) ? (
				<Frame onClose={sheet.close} title={t("elsewhere")}>
					<Elsewhere held={held} readOnly={readOnly} />
				</Frame>
			) : null}
		</Stack>
	);
}

/** The sheet of the server elsewhere. */
const ELSEWHERE = "elsewhere";

/** The words for what keeps this device from being the server. */
const DEVICE = {
	missing: "deviceMissing",
	stopped: "deviceStopped",
	noHttps: "deviceNoHttps",
	taken: "deviceTaken",
	unreached: "deviceUnreached",
	failed: "deviceFailed",
} as const;

/** This device as the server: one button, then the link, kept in sight while the address is brought back. */
function ThisDevice({ held, readOnly }: PartProps) {
	const { device, link, power, leftover } = held.data;
	const manage = readOnly ? undefined : held.can.manage;
	const { t } = useMessages(messages);
	const action = useAction(held);
	const turn = (on: boolean) => void action.run((ctx) => manage?.setDevice({ on }, ctx) ?? Promise.resolve(null));
	return (
		<>
			{link === null ? null : (
				<>
					<RowHeading>{t("link")}</RowHeading>
					<CodeSnippet data-own-server-link="" variant="line">
						{link}
					</CodeSnippet>
					<Stack align="start">
						<CopyButton copiedLabel={t("copied")} value={link}>
							{t("copy")}
						</CopyButton>
					</Stack>
					<RowNote>{t(device.status === "on" ? "linkHint" : "reconnecting")}</RowNote>
				</>
			)}
			{device.status === "starting" && link === null ? <RowNote>{t("starting")}</RowNote> : null}
			{device.status === "problem" ? <Problem text={t(DEVICE[device.problem])} details={device.details} /> : null}
			{device.status !== "off" && power === "battery" ? <ErrorLine text={t("onBattery")} /> : null}
			{device.status === "off" && leftover ? <ErrorLine text={t("leftover")} /> : null}
			{manage === undefined ? null : (
				<Stack align="start">
					{device.status === "off" ? (
						<Button data-own-server-make="" onClick={() => turn(true)} pending={action.pending}>
							{t("makeServer")}
						</Button>
					) : (
						<Button
							data-own-server-stop=""
							hierarchy="secondary"
							onClick={() => turn(false)}
							pending={action.pending}
						>
							{t("stopServer")}
						</Button>
					)}
				</Stack>
			)}
			<ErrorLine text={action.error} />
		</>
	);
}

/** A server elsewhere, over SSH: its switch, how it stands, its fields and its web server's configuration. */
function Elsewhere({ held, readOnly }: PartProps) {
	const { on } = held.data;
	const read = held.can.manage;
	// Read here only: the sheet is rarely open, and the page need not follow what it doesn't show.
	const setup = useWatch(read?.setup);
	const status = useWatch(read?.status);
	const reach = useWatch(read?.reach);
	const manage = readOnly ? undefined : read;
	const { t } = useMessages(messages);
	const turning = useAction(held);
	if (setup === undefined || status === undefined || reach === undefined) return null;
	return (
		<Stack align="stretch" gap="small">
			<RowNote>{t("elsewhereHelp")}</RowNote>
			<RowList>
				<SwitchRow
					checked={on}
					data={{ "data-own-server-on": "" }}
					description={setup === null ? t("setupFirst") : t("switchHint")}
					disabled={turning.pending}
					label={t("switch")}
					onChange={
						manage === undefined || setup === null
							? undefined
							: (next) => void turning.run((ctx) => manage.setOn({ on: next }, ctx))
					}
				/>
			</RowList>
			<ErrorLine text={turning.error} />
			{on ? <Standing held={held} readOnly={readOnly} reach={reach} setup={setup} status={status} /> : null}
			<Fields key={JSON.stringify(setup)} held={held} readOnly={readOnly} setup={setup} />
			{setup === null ? null : <WebServer setup={setup} />}
		</Stack>
	);
}

/** What the parts below take of the whole's props. */
type PartProps = Pick<ThingSettingsProps<typeof OwnServerKind, typeof SETTINGS_READ>, "held" | "readOnly">;

/** The words for a check that failed. */
const REACH = { network: "network", gateway: "gateway", refused: "refused", other: "otherAnswer" } as const;

/** How the tunnel and the public address stand. */
function Standing({
	held,
	readOnly,
	status,
	reach,
	setup,
}: PartProps & { readonly status: TunnelStatus; readonly reach: Reach; readonly setup: Setup | null }) {
	const manage = readOnly ? undefined : held.can.manage;
	const { t } = useMessages(messages);
	const checking = useAction(held);
	return (
		<>
			<RowHeading>{t("state")}</RowHeading>
			<RowList>
				<ValueRow data={{ "data-own-server-tunnel": status.status }} label={t("tunnel")} value={t(status.status)} />
				<ValueRow
					data={{ "data-own-server-reach": reach.reach }}
					description={setup === null ? undefined : `https://${setup.host}`}
					label={t("address")}
					value={t(reachWords(reach))}
				/>
			</RowList>
			{status.status === "offline" ? <Problem text={t(status.problem)} details={status.details} /> : null}
			{reach.reach === "failed" ? <Problem text={t(REACH[reach.problem])} details={reach.details} /> : null}
			{manage !== undefined && status.status === "online" ? (
				<Stack align="start">
					<Button
						hierarchy="secondary"
						onClick={() => void checking.run((ctx) => manage.check(ctx))}
						pending={checking.pending}
					>
						{t("check")}
					</Button>
				</Stack>
			) : null}
			<ErrorLine text={checking.error} />
		</>
	);
}

/** The text key for `reach`. */
function reachWords({ reach }: Reach) {
	return reach === "ok" ? "reachOk" : reach === "failed" ? "reachFailed" : reach;
}

/** A problem in words, with what ssh or the network said under it. */
function Problem({ text, details }: { readonly text: string; readonly details: string }) {
	return (
		<>
			<ErrorLine text={text} />
			{details === "" ? null : <CodeSnippet>{details}</CodeSnippet>}
		</>
	);
}

/** The three fields and Save, which keeps them together. New ones from elsewhere start it anew (its `key`). */
function Fields({ held, readOnly, setup }: PartProps & { readonly setup: Setup | null }) {
	const manage = readOnly ? undefined : held.can.manage;
	const { t } = useMessages(messages);
	const saving = useAction(held);
	const [target, setTarget] = useState(setup?.target ?? "");
	const [host, setHost] = useState(setup?.host ?? "");
	const [port, setPort] = useState(setup === null ? PORT : String(setup.port));
	const [problem, setProblem] = useState<string>();
	if (manage === undefined)
		return setup === null ? null : (
			<>
				<RowHeading>{t("setup")}</RowHeading>
				<RowList>
					<ValueRow label={t("target")} value={setup.target} />
					<ValueRow label={t("host")} value={setup.host} />
					<ValueRow label={t("port")} value={String(setup.port)} />
				</RowList>
			</>
		);
	const changed = setup === null || target !== setup.target || host !== setup.host || port !== String(setup.port);
	const typed = (set: (value: string) => void) => (value: string) => {
		set(value);
		setProblem(undefined);
	};
	const save = () => {
		if (!changed || saving.pending) return;
		const next = { target: targetOf(target), host: hostOf(host), port: portOf(port) };
		if (next.target === undefined) return setProblem(t("badTarget"));
		if (next.host === undefined) return setProblem(t("badHost"));
		if (next.port === undefined) return setProblem(t("badPort"));
		const setupNow: Setup = { target: next.target, host: next.host, port: next.port };
		void saving.run((ctx) => manage.save(setupNow, ctx));
	};
	return (
		<>
			<RowHeading>{t("setup")}</RowHeading>
			<RowList>
				<InputRow
					data={{ "data-own-server-target": "" }}
					description={t("targetHint")}
					label={t("target")}
					onChange={typed(setTarget)}
					onSubmit={save}
					placeholder="me@server.example.com"
					value={target}
				/>
				<InputRow
					data={{ "data-own-server-host": "" }}
					description={t("hostHint")}
					label={t("host")}
					onChange={typed(setHost)}
					onSubmit={save}
					placeholder="pi.example.com"
					value={host}
				/>
				<InputRow
					data={{ "data-own-server-port": "" }}
					description={t("portHint")}
					label={t("port")}
					onChange={typed(setPort)}
					onSubmit={save}
					placeholder={PORT}
					value={port}
				/>
			</RowList>
			<ErrorLine text={problem ?? saving.error} />
			<Stack align="start">
				<Button
					data-own-server-save=""
					disabled={!changed || target.trim() === "" || host.trim() === ""}
					onClick={save}
					pending={saving.pending}
				>
					{t("save")}
				</Button>
			</Stack>
		</>
	);
}

/** The web server's configuration for `setup`, to copy. */
function WebServer({ setup }: { readonly setup: Setup }) {
	const { t } = useMessages(messages);
	const site = caddySite(setup);
	return (
		<>
			<RowHeading>{t("web")}</RowHeading>
			<RowNote>{t("webHelp")}</RowNote>
			<CodeSnippet
				actions={<CopyButton aria-label={t("copy")} copiedLabel={t("copied")} value={site} />}
				data-own-server-caddy=""
			>
				{site}
			</CodeSnippet>
		</>
	);
}
