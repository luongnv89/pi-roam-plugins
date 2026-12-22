// Letting a device in, two ways kept well apart: "Invite someone" (a new person, one session, watching unless chosen
// otherwise, by a link for one use and one day) and "Add my own device" (a one-time sign-in as the person on the page).

import { Button, CodeSnippet, CopyButton, Stack } from "@earendil-works/elanor-react";
import { PI_WORKSPACE, RolePlaces, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	ErrorLine,
	PickRow,
	RowHeading,
	RowList,
	RowNote,
	useAction,
	useHeld,
	useMessages,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { SignInAnotherDevice } from "@earendil-works/pi-roam/v1/web/sign-in";
import { QrCode } from "@earendil-works/pi-roam/v1/web/things";
import { useMemo, useState } from "react";
import { messages } from "./messages.ts";

/** How long an invite link is valid. */
const DAY_MS = 24 * 60 * 60 * 1000;

/** The two ways, one open at a time; closed, neither makes a link. */
export function LetIn() {
	const { t } = useMessages(messages);
	const [open, setOpen] = useState<"invite" | "device">();
	return (
		<>
			<RowHeading>{t("add")}</RowHeading>
			<Stack direction="row" gap="small">
				<Button
					aria-expanded={open === "invite"}
					data-own-server-invite=""
					hierarchy={open === "invite" ? "primary" : "secondary"}
					onClick={() => setOpen(open === "invite" ? undefined : "invite")}
				>
					{t("inviteSomeone")}
				</Button>
				<Button
					aria-expanded={open === "device"}
					data-own-server-device=""
					hierarchy={open === "device" ? "primary" : "secondary"}
					onClick={() => setOpen(open === "device" ? undefined : "device")}
				>
					{t("ownDevice")}
				</Button>
			</Stack>
			{open === "invite" ? <InviteSomeone /> : null}
			{open === "device" ? (
				<>
					<RowNote>{t("ownDeviceWarning")}</RowNote>
					<SignInAnotherDevice start="link" />
				</>
			) : null}
		</>
	);
}

/** Every session of the person's, with when it was last used. */
const SESSIONS = {
	under: PI_WORKSPACE,
	kind: SessionWorkspace.name,
	containers: false,
	makes: "",
	activity: true,
} as const;
const LIST = ["list"] as const;
const NO_READ = [] as const;

type Role = "viewer" | "participant";

/** One session, one role, one link. Nothing is chosen for the person but the lesser role. */
function InviteSomeone() {
	const { t } = useMessages(messages);
	const listed = useHeld(RolePlaces, SESSIONS, LIST);
	// None to begin with: whom to show what is a choice, never a guess.
	const [session, setSession] = useState<WorkspaceId | "">("");
	const [role, setRole] = useState<Role>("viewer");
	const [url, setUrl] = useState<string>();
	const chosen = useWorkspace(session === "" ? undefined : session, NO_READ);
	const share = chosen.kind === "ready" ? chosen.held.can.share : undefined;
	const action = useAction(share);
	const rows = listed.kind === "ready" ? listed.held.data.list.rows : undefined;
	// Only where the person may share, the last used first.
	const options = useMemo(
		() =>
			(rows ?? [])
				.filter((row) => row.role === "admin")
				.sort((a, b) => (b.activity?.touchedAt ?? 0) - (a.activity?.touchedAt ?? 0))
				.map((row): { value: WorkspaceId | ""; label: string } => ({ value: row.workspace, label: row.name })),
		[rows],
	);
	if (listed.kind === "failed") return <ErrorLine text={listed.error} />;
	if (rows === undefined) return null;
	if (options.length === 0) return <RowNote>{t("noSession")}</RowNote>;
	if (url !== undefined)
		return (
			<>
				<RowNote>{t("inviteReady")}</RowNote>
				<CodeSnippet data-own-server-invite-link="" variant="line">
					{url}
				</CodeSnippet>
				<Stack align="start">
					<CopyButton copiedLabel={t("copied")} value={url}>
						{t("copy")}
					</CopyButton>
				</Stack>
				<QrCode label={t("inviteQr")} text={url} />
				<RowNote>{t("inviteNeeds")}</RowNote>
				<Stack align="start">
					<Button hierarchy="secondary" onClick={() => setUrl(undefined)}>
						{t("another")}
					</Button>
				</Stack>
			</>
		);
	const make = async () => {
		if (share === undefined || action.pending) return;
		const made = await action.run((ctx) => share.invite({ role, uses: 1, expires: DAY_MS }, ctx));
		if (made.kind === "done") setUrl(new URL(made.value.url, location.origin).href);
	};
	return (
		<>
			<RowNote>{t("inviteHint")}</RowNote>
			<RowList>
				<PickRow
					data={{ "data-own-server-session": session }}
					label={t("inviteSession")}
					onPick={setSession}
					options={[{ value: "", label: t("chooseSession") }, ...options]}
					pending={action.pending}
					presentation="dropdown"
					value={session}
				/>
				<PickRow
					data={{ "data-own-server-role": role }}
					label={t("inviteRole")}
					onPick={setRole}
					options={[
						{ value: "viewer", label: t("canWatch") },
						{ value: "participant", label: t("canTakePart") },
					]}
					pending={action.pending}
					presentation="dropdown"
					value={role}
				/>
			</RowList>
			<RowNote data={{ "data-own-server-means": role }}>
				{t(role === "viewer" ? "watchMeans" : "takePartMeans")}
			</RowNote>
			<Stack align="start">
				<Button
					data-own-server-invite-make=""
					disabled={share === undefined}
					onClick={() => void make()}
					pending={action.pending}
				>
					{t("makeInvite")}
				</Button>
			</Stack>
			<ErrorLine text={action.error} />
		</>
	);
}
