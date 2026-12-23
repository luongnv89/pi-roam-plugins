// The pane on a real server, in a real git repository, with stand-ins for gh and glab on the PATH and for githubstatus.com:
// who is answered, a session started with its first message, and (when browser tests are asked for) the whole pane.
import "./own-repositories.ts";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
	chmodSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	realpathSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { afterEach, beforeEach, it, mock } from "node:test";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type FolderPath,
	type PiRoamPrincipal,
	type SessionId,
	sessionOf,
	until,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import type { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { makeWorkspace, OneThing, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionControl, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	BROWSER_SKIP,
	ids,
	owner as machineOwner,
	type OpenedPage,
	openPage,
	type PagePerson,
	person,
	TEST_MODEL_PROVIDER,
	type TestServer,
	testModelProvider,
	testServer,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import { LIST_MAX, Panel } from "../contract.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const plugins = [TEST_MODEL_PROVIDER, ROOT];
const HEAD = "c".repeat(40);

/** Holds a stand-in back while the file `$1` is beside it. */
const HOLD = `held() { while [ -e "$here/$1" ]; do sleep 0.05; done; }`;

/** Answers from files beside it, and writes down what it was asked; reads wait while `hold-gh` is there, acts `hold-act`. */
const GH = `#!/bin/sh
here="$(dirname "$0")"
${HOLD}
echo "$PWD|$*" >> "$here/asked"
if [ -e "$here/offline" ]; then echo "error connecting to api.github.com" >&2; exit 1; fi
case "$1 $2" in
	"repo view") held hold-gh; cat "$here/repo.json" ;;
	"pr list") cat "$here/pulls.json" ;;
	"issue list") cat "$here/issues.json" ;;
	"pr view") if [ -e "$here/merged" ]; then cat "$here/after.json"; else cat "$here/before.json"; fi ;;
	"pr merge") held hold-act; touch "$here/merged"; echo '[]' > "$here/pulls.json" ;;
	"issue close") held hold-act
		if [ "$3" = 9 ]; then echo "GraphQL: no rights to close it" >&2; exit 1; fi ;;
	"api --hostname") echo '{"object":{"sha":"${HEAD}"}}' ;;
	*) echo "unknown $*" >&2; exit 1 ;;
esac
`;

/** Prints the file named after its command; an empty one for an empty list, for which glab prints nothing. */
const GLAB = `#!/bin/sh
here="$(dirname "$0")"
echo "$PWD|glab $*" >> "$here/asked"
cat "$here/glab-$1.json"
`;

const pull = {
	number: 34,
	title: "Keep the session when a tab closes",
	body: "Closing a tab dropped its **session**. It now stays until the window goes.",
	author: { login: "ann" },
	isDraft: false,
	headRefName: "keep-session",
	headRefOid: HEAD,
	updatedAt: "2026-12-20T10:00:00Z",
	url: "https://github.com/acme/app/pull/34",
	reviewDecision: "APPROVED",
	statusCheckRollup: [{ status: "COMPLETED", conclusion: "SUCCESS" }],
};
const pullRequest = (number: number) => ({ ...pull, number, title: `Pull request ${number}` });
/** Items 1 to `count`, the newest first, as the sites list them. */
const upTo = <T>(count: number, item: (number: number) => T) =>
	Array.from({ length: count }, (_, at) => item(count - at));
const issue = (number: number, title = `Issue ${number}`) => ({
	number,
	title,
	body: "Steps to see it: open two windows, then close the first.",
	author: { login: "bo" },
	labels: [{ name: "bug", color: "d73a4a" }],
	updatedAt: "2026-12-21T10:00:00Z",
	url: `https://github.com/acme/app/issues/${number}`,
});

let root: string;
let folder: FolderPath;
let bin: string;
let t: TestServer | undefined;
let page: OpenedPage | undefined;
const path = process.env.PATH;

const asked = () => (existsSync(join(bin, "asked")) ? readFileSync(join(bin, "asked"), "utf8").trim().split("\n") : []);
const say = (name: string, json: unknown) => writeFileSync(join(bin, `${name}.json`), JSON.stringify(json));

beforeEach(() => {
	root = realpathSync(mkdtempSync(join(tmpdir(), "github-panel-")));
	folder = ids.folder(join(root, "app"));
	bin = join(root, "bin");
	mkdirSync(join(folder, "src"), { recursive: true });
	mkdirSync(bin);
	const git = (...args: string[]) => execFileSync("git", args, { cwd: folder, stdio: "pipe" });
	git("init", "-b", "main");
	git("remote", "add", "origin", "https://github.com/acme/app.git");
	writeFileSync(join(bin, "gh"), GH);
	chmodSync(join(bin, "gh"), 0o755);
	say("repo", {
		nameWithOwner: "acme/app",
		url: "https://github.com/acme/app",
		squashMergeAllowed: true,
		deleteBranchOnMerge: false,
		defaultBranchRef: { name: "main" },
	});
	say("pulls", [pull]);
	say("issues", [issue(12, "The second window forgets its theme"), issue(9, "Search misses accents")]);
	const facts = { headRefName: "keep-session", baseRefName: "main", isCrossRepository: false };
	say("before", { ...facts, state: "OPEN" });
	say("after", { ...facts, state: "MERGED" });
	process.env.PATH = `${bin}${delimiter}${path}`;
	// The temporary folder may itself be in a repository.
	process.env.GIT_CEILING_DIRECTORIES = dirname(root);
	const real = globalThis.fetch;
	mock.method(globalThis, "fetch", (input: string | URL | Request, init?: RequestInit) => {
		const url = new URL(input instanceof Request ? input.url : input);
		if (url.host !== "www.githubstatus.com") return real(input, init);
		return Promise.resolve(Response.json({ status: { indicator: "minor" } }));
	});
});
afterEach(async () => {
	await page?.close(context);
	await t?.close(context);
	page = undefined;
	t = undefined;
	mock.restoreAll();
	process.env.PATH = path;
	delete process.env.GIT_CEILING_DIRECTORIES;
	rmSync(root, { recursive: true, force: true });
});

type Started = {
	readonly session: SessionId;
	readonly project: WorkspaceId;
	readonly machine: MachineId;
	readonly path: string;
	readonly model: ModelChoice;
};

/** A session of `owner`'s in a project working in the repository. */
async function startSession(on: TestServer, owner: PagePerson): Promise<Started> {
	const asServer = <T>(fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>) => on.host.root(fn, context);
	const by = { kind: "person", person: owner.person } as const;
	const project = await asServer(async (ctx) => {
		const things = await ctx.get(Things, {});
		const pi = await things.pi({}, ctx);
		return (await makeWorkspace(things, Project, { workspace: pi, name: "Work", input: { folder }, by }, ctx))
			.workspace;
	});
	const provider = await testModelProvider(on, { workspace: project, by: owner, script: ["On it."] }, context);
	const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
	return asServer(async (ctx) => {
		const things = await ctx.get(Things, {});
		const made = await makeWorkspace(
			things,
			SessionWorkspace,
			{ workspace: project, name: "Try", input: { model }, by },
			ctx,
		);
		const device = await ctx.get(OneThing, { kind: ThisDevice.name });
		const machine = await until(device.thing, (id) => id !== null, within("this device", ctx));
		const pi = await things.pi({}, ctx);
		return {
			session: sessionOf(made.workspace),
			project,
			model,
			machine: machine as MachineId,
			path: `/w/${pi}/${project}/${made.workspace}`,
		};
	});
}

/** Another session in `project`, or in a new one, and its address. */
async function another(on: TestServer, owner: PagePerson, project?: WorkspaceId): Promise<string> {
	return on.host.root(async (ctx) => {
		const by = { kind: "person", person: owner.person } as const;
		const things = await ctx.get(Things, {});
		const pi = await things.pi({}, ctx);
		const place =
			project ??
			(await makeWorkspace(things, Project, { workspace: pi, name: "Other", input: { folder }, by }, ctx)).workspace;
		const { workspace } = await makeWorkspace(
			things,
			SessionWorkspace,
			{ workspace: place, name: "Another", input: {}, by },
			ctx,
		);
		return `/w/${pi}/${place}/${workspace}`;
	}, context);
}

/** Puts the repository on a GitLab, at `remote`, with what glab says of it: one merge request and one issue. */
function onGitlab(remote: string, site: string): void {
	execFileSync("git", ["remote", "set-url", "origin", remote], { cwd: folder, stdio: "pipe" });
	writeFileSync(join(bin, "glab"), GLAB);
	chmodSync(join(bin, "glab"), 0o755);
	const url = `${site}/acme/app`;
	say("glab-repo", { path_with_namespace: "acme/app", web_url: url, default_branch: "main" });
	say("glab-mr", [mergeRequest(3, url)]);
	say("glab-issue", [gitlabIssue(4, url)]);
	say("glab-label", [{ name: "bug", color: "#d73a4a" }]);
}
const mergeRequest = (iid: number, url = "https://gitlab.com/acme/app") => ({
	iid,
	title: `Merge request ${iid}`,
	description: "Why it is needed.",
	author: { username: "ann" },
	source_branch: `change-${iid}`,
	sha: HEAD,
	draft: false,
	detailed_merge_status: "mergeable",
	updated_at: "2026-12-20T10:00:00Z",
	web_url: `${url}/-/merge_requests/${iid}`,
});
const gitlabIssue = (iid: number, url = "https://gitlab.com/acme/app") => ({
	iid,
	title: `Issue ${iid}`,
	description: "",
	author: { username: "bo" },
	labels: ["bug"],
	updated_at: "2026-12-21T10:00:00Z",
	web_url: `${url}/-/issues/${iid}`,
});

/** `fn` with `who`'s panel of `session`. */
async function withPanel<T>(
	who: PagePerson,
	session: SessionId,
	fn: (panel: Awaited<ReturnType<typeof hold>>, ctx: Ctx) => Promise<T>,
): Promise<T> {
	return (await t!.client(who, context)).root(async (ctx) => fn(await hold(ctx, session), ctx), context);
}
const hold = (ctx: Ctx, session: SessionId) => ctx.get(Panel, { session });

it("reads the repository for who may use its machine, from any folder in it, and nobody else", async () => {
	t = await testServer({ plugins }, context);
	const owner = await machineOwner(t, context);
	const { session, project, machine } = await startSession(t, owner);
	await withPanel(owner, session, async (panel, ctx) => {
		const read = await panel.read({ at: { machine, folder: join(folder, "src") } }, ctx);
		assert.ok(read.kind === "ready");
		assert.deepEqual([read.repo.name, read.repo.method, read.repo.dotCom], ["acme/app", "squash", true]);
		assert.deepEqual([read.repo.pulls[0]?.ref, read.repo.issues.map(({ number }) => number)], ["#34", [12, 9]]);
		assert.equal(await panel.status({}, ctx), "minor");
		assert.deepEqual(await panel.read({ at: { machine, folder: root } }, ctx), { kind: "none", why: "repository" });
	});
	assert.ok(
		asked().every((line) => line.startsWith(`${folder}|`)),
		"gh runs in the repository's top folder",
	);
	const before = asked().length;
	const viewer = await person(t, { name: "Bo", in: [project], role: "viewer" }, context);
	const stranger = await person(t, { name: "Cy" }, context);
	for (const who of [viewer, stranger])
		await assert.rejects(withPanel(who, session, (panel, ctx) => panel.read({ at: { machine, folder } }, ctx)));
	assert.equal(asked().length, before, "no program ran for them");
});

it("says why a site can't be read, and an issue can't be closed", async () => {
	t = await testServer({ plugins }, context);
	const owner = await machineOwner(t, context);
	const { session, machine } = await startSession(t, owner);
	await withPanel(owner, session, async (panel, ctx) => {
		const at = { machine, folder };
		await assert.rejects(panel.close({ at, number: 9 }, ctx), /no rights to close it/);
		await panel.close({ at, number: 12 }, ctx);
		assert.equal(asked().at(-1), `${folder}|issue close 12`);
		writeFileSync(join(bin, "gh"), "#!/bin/sh\necho 'To get started, run: gh auth login' >&2\nexit 4\n");
		const read = await panel.read({ at }, ctx);
		assert.deepEqual(read, { kind: "failed", details: "To get started, run: gh auth login", dotCom: true });
	});
});

it("starts a session beside this one, in the repository, with the prompt as the person's message", async () => {
	t = await testServer({ plugins }, context);
	const owner = await machineOwner(t, context);
	const { session, project, machine, model } = await startSession(t, owner);
	const ask = {
		model,
		at: { machine, folder: join(folder, "src") },
		action: "resolve" as const,
		numbers: [12],
		label: "Fix",
		template: "Fix issue #{number}.",
	};
	const started = await withPanel(owner, session, async (panel, ctx) => {
		await assert.rejects(panel.start({ ...ask, template: "Fix it." }, ctx));
		const { session: made } = await panel.start(ask, ctx);
		const { info } = withTicks(await ctx.get(Workspace, { workspace: made }), "rename")!;
		assert.deepEqual([info.value.name, info.value.parent], ["Fix #12", project]);
		return made;
	});
	await t.host.root(
		async (ctx) => {
			const control = await ctx.get(SessionControl, { session: started });
			for (;;) {
				const { state, answers } = await control.answer({ entries: 20 }, ctx);
				if (state === "idle" && answers.length > 0) {
					assert.deepEqual(answers.at(-1)?.author, { kind: "person", person: owner.person, name: owner.name });
					break;
				}
				await new Promise((next) => setTimeout(next, 50));
			}
		},
		within("the answer", context),
	);
});

it("reads a repository on GitLab, also one with nothing open and one whose host names no site", async () => {
	t = await testServer({ plugins }, context);
	const owner = await machineOwner(t, context);
	const { session, machine } = await startSession(t, owner);
	await withPanel(owner, session, async (panel, ctx) => {
		const read = async () => {
			const answer = await panel.read({ at: { machine, folder } }, ctx);
			assert.ok(answer.kind === "ready", JSON.stringify(answer));
			return answer.repo;
		};
		onGitlab("git@gitlab.com:acme/app.git", "https://gitlab.com");
		const { pulls, issues, ...repo } = await read();
		assert.deepEqual(
			[repo.forge, repo.name, repo.url, repo.method, repo.dotCom, repo.pullsError, repo.issuesError],
			["gitlab", "acme/app", "https://gitlab.com/acme/app", "project", false, "", ""],
		);
		assert.deepEqual(
			pulls.map(({ ref, branch, url }) => [ref, branch, url]),
			[["!3", "change-3", "https://gitlab.com/acme/app/-/merge_requests/3"]],
		);
		assert.deepEqual(
			issues.map(({ ref, labels }) => [ref, labels]),
			[["#4", [{ name: "bug", color: "d73a4a" }]]],
		);
		assert.ok(
			asked().every((line) => line.startsWith(`${folder}|glab `)),
			"only glab is asked, in the repository's top folder",
		);

		for (const list of ["mr", "issue"]) writeFileSync(join(bin, `glab-${list}.json`), "");
		const empty = await read();
		assert.deepEqual([empty.pulls, empty.pullsError, empty.issues, empty.issuesError], [[], "", [], ""]);

		// gh is asked first, and doesn't know the host.
		onGitlab("ssh://git@code.acme.test:2222/acme/app.git", "https://code.acme.test");
		writeFileSync(join(bin, "offline"), "");
		const own = await read();
		assert.deepEqual([own.forge, own.url, own.pulls.length], ["gitlab", "https://code.acme.test/acme/app", 1]);
		assert.ok(asked().some((line) => line.startsWith(`${folder}|repo view`)));
	});
});

it("says that a list was cut, on either site, and never of a whole one", async () => {
	t = await testServer({ plugins }, context);
	const owner = await machineOwner(t, context);
	const { session, machine } = await startSession(t, owner);
	await withPanel(owner, session, async (panel, ctx) => {
		const read = async () => {
			const answer = await panel.read({ at: { machine, folder } }, ctx);
			assert.ok(answer.kind === "ready", JSON.stringify(answer));
			const { pulls, pullsMore, issues, issuesMore } = answer.repo;
			return [pulls.length, pullsMore, issues.length, issuesMore];
		};
		say("pulls", upTo(LIST_MAX + 1, pullRequest));
		say("issues", upTo(LIST_MAX, issue));
		assert.deepEqual(await read(), [LIST_MAX, true, LIST_MAX, false]);
		onGitlab("https://gitlab.com/acme/app.git", "https://gitlab.com");
		say("glab-mr", upTo(LIST_MAX, mergeRequest));
		say("glab-issue", upTo(LIST_MAX + 1, gitlabIssue));
		assert.deepEqual(await read(), [LIST_MAX, false, LIST_MAX, true]);
	});
	// Each site prints no more than it is asked for.
	for (const list of [
		"|pr list --limit",
		"|issue list --limit",
		"|glab mr list --per-page",
		"|glab issue list --per-page",
	])
		assert.ok(
			asked().some((line) => line.includes(`${list} ${LIST_MAX + 1} `)),
			list,
		);
});

it("starts no session for who may use the machine but not make one here, nor on GitLab", async () => {
	t = await testServer({ plugins }, context);
	const owner = await machineOwner(t, context);
	const { session, machine, model } = await startSession(t, owner);
	const at = { machine, folder };
	const ask = {
		at,
		model,
		action: "resolve" as const,
		numbers: [12],
		label: "Fix",
		template: "Fix issue #{number}.",
	};
	const refusal = (key: string) => ({ details: { message: { namespace: "luongnv89.github", key, params: [] } } });
	// An Editor of the session alone: Use of its machine goes by the role there, making a session beside it by the project's.
	const guest = await person(t, { name: "Bo", in: [session], role: "editor" }, context);
	await withPanel(guest, session, async (panel, ctx) => {
		assert.equal((await panel.read({ at }, ctx)).kind, "ready", "may use the machine");
		await assert.rejects(panel.start(ask, ctx), refusal("mayNotStart"));
	});
	onGitlab("https://gitlab.com/acme/app.git", "https://gitlab.com");
	await withPanel(owner, session, async (panel, ctx) => {
		await assert.rejects(panel.start(ask, ctx), refusal("githubOnly"));
	});
});

/** The page puts the focus in the message box once it is there, which closes a menu opened before. */
const WRITING = `document.activeElement?.matches('[role="textbox"]')`;
const there = (selector: string) => `document.querySelector(${JSON.stringify(selector)}) !== null`;
const focused = (selector: string) => `document.activeElement?.matches(${JSON.stringify(selector)})`;
/** Puts `text` in place of all that a field holds, as if selected and typed over. */
const retype = (selector: string, text: string) =>
	`(() => { const it = document.querySelector(${JSON.stringify(selector)}); it.focus(); it.select(); return document.execCommand("insertText", false, ${JSON.stringify(text)}); })()`;
/**
 * What `selector` finds whose focus ring, 3 pixels wide, something around it cuts off: its name, and where. None found
 * is an error.
 */
const cutRings = (selector: string) =>
	`(() => {
		const all = document.querySelectorAll(${JSON.stringify(selector)});
		if (all.length === 0) throw new Error("no buttons");
		const cut = [];
		for (const it of all) {
			const { left, right, top, bottom } = it.getBoundingClientRect();
			const name = it.getAttribute("aria-label") ?? it.textContent;
			for (let around = it.parentElement; around !== null; around = around.parentElement) {
				const { overflowX, overflowY } = getComputedStyle(around);
				const box = around.getBoundingClientRect();
				const [x, y] = [box.left + around.clientLeft, box.top + around.clientTop];
				if (overflowX !== "visible" && left - 3 < x) cut.push(name + " left");
				if (overflowX !== "visible" && right + 3 > x + around.clientWidth) cut.push(name + " right");
				if (overflowY !== "visible" && top - 3 < y) cut.push(name + " top");
				if (overflowY !== "visible" && bottom + 3 > y + around.clientHeight) cut.push(name + " bottom");
			}
		}
		return cut;
	})()`;
/** What `selector` finds that is lower than a finger needs, 44 pixels: its name and height. None found is an error. */
const lowButtons = (selector: string) =>
	`(() => {
		const all = [...document.querySelectorAll(${JSON.stringify(selector)})];
		if (all.length === 0) throw new Error("no buttons");
		return all.map((it) => [it.getAttribute("aria-label") ?? it.textContent, it.getBoundingClientRect().height])
			.filter(([, height]) => height < 44);
	})()`;
const says = (text: string) => `document.querySelector("[data-github]")?.textContent.includes(${JSON.stringify(text)})`;

/** The type of every text shown in what `selector` finds, each once: its size and family. Code keeps its own. */
const typeOf = (selector: string) =>
	`(() => {
		const types = new Set();
		for (const root of document.querySelectorAll(${JSON.stringify(selector)}))
			for (const it of [root, ...root.querySelectorAll("*")]) {
				const words = [...it.childNodes].some((node) => node.nodeType === 3 && node.data.trim() !== "");
				if (!words || it.closest("code") || it.getBoundingClientRect().width < 2) continue;
				const { fontSize, fontFamily } = getComputedStyle(it);
				types.add([fontSize, fontFamily].join(" "));
			}
		return [...types];
	})()`;

it("shows the lists, merges, closes, starts sessions and keeps its settings", { skip: BROWSER_SKIP }, async () => {
	page = await openPage({ plugins, as: machineOwner, viewport: { width: 1360, height: 900, phone: false } }, context);
	const { browser, server } = page;
	const picture = (name: string) => browser.screenshot(join(process.env.SHOTS ?? root, `github-${name}.png`));
	const { path: at } = await startSession(server, page.as);
	await page.open(`${at}?app=pi.coding.app`);
	await browser.wait(WRITING);
	await browser.click("[data-coding-add]");
	await browser.wait(there('[data-coding-add-item="luongnv89.github.pane"]'));
	await browser.settled('[data-coding-add-item="luongnv89.github.pane"]');
	await browser.click('[data-coding-add-item="luongnv89.github.pane"]');

	await browser.wait(there('[data-github-item="34"]'));
	await browser.wait(there('[data-github-site="minor"]'));
	await browser.wait(there("[data-composer-field]"));
	await picture("pulls");
	await browser.click('[data-github-list="issues"]');
	await browser.wait(there('[data-github-item="12"]'));
	await picture("issues");

	// A close the site refuses says why, in the question itself.
	await browser.click('[data-github-close="9"]');
	await browser.wait(there('[data-github-confirm="close"]'));
	assert.ok(!asked().some((line) => line.includes("issue close")), "asks before it closes");
	await browser.click('[data-github-confirm="close"] button:last-of-type');
	await browser.wait(`document.body.textContent.includes("no rights to close it")`);
	await browser.escape();
	await browser.wait(`!(${there('[data-github-confirm="close"]')})`);

	await browser.click('[data-github-settings=""]');
	await browser.wait(there("[data-github-settings-sheet]"));
	// A prompt that can't be saved says why: without its placeholder, then with it but too long.
	const save = `document.querySelector('[data-github-save="autopilot"]')`;
	const wrong = `(document.querySelector('[data-github-button="autopilot"] [data-error-line]')?.textContent ?? "")`;
	const say = (prompt: string) => browser.evaluate(retype('[data-github-prompt="autopilot"]', prompt));
	await say("Do it now.");
	await browser.wait(`${wrong}.includes("must say {numbers}") && ${save}?.disabled === true`);
	await say(`Do {numbers} now.${"!".repeat(2_000)}`);
	await browser.wait(`${wrong}.includes("at most 2,000 characters") && ${save}?.disabled === true`);
	await browser.evaluate(`${save}.scrollIntoView()`);
	await picture("settings-long");
	// Spaces around it are not saved, so they don't count.
	await say(`Do {numbers} now.${" ".repeat(2_000)}`);
	await browser.wait(`${wrong} === "" && ${save}?.disabled === false`);
	await say("Do {numbers} now.");
	await browser.wait(`${wrong} === "" && ${save}?.disabled === false`);
	await picture("settings");
	await browser.click('[data-github-save="autopilot"]');
	await browser.wait(`!(${there('[data-github-save="autopilot"]')})`);
	await browser.escape();
	await browser.wait(`!(${there("[data-github-settings-sheet]")})`);

	assert.deepEqual(await browser.evaluate(cutRings("[data-github] button")), []);
	// The picking's bar goes with its Cancel, and with its Start: the focus is back on the button that opened it.
	await browser.click("[data-github-autopilot]");
	await browser.click("[data-github-cancel]");
	await browser.wait(`!(${there("[data-github-cancel]")})`);
	assert.equal(await browser.evaluate(focused("[data-github-autopilot]")), true);
	await browser.click("[data-github-autopilot]");
	await browser.click('[data-github-check="9"]');
	await browser.click('[data-github-check="12"]');
	await browser.wait(`document.querySelector("[data-github-start]").textContent.includes("2")`);
	await picture("autopilot");
	await browser.click("[data-github-start]");
	await browser.wait(there("[data-github-started]"));
	assert.equal(await browser.evaluate(focused("[data-github-autopilot]")), true);

	await browser.click('[data-github-list="pulls"]');
	await browser.click('[data-github-merge="34"]');
	await browser.wait(there('[data-github-confirm="merge"]'));
	await browser.settled('[data-github-confirm="merge"]');
	await picture("merge");
	await browser.click('[data-github-confirm="merge"] button:last-of-type');
	await browser.wait(says("Merged #34; deleted the branch keep-session"));
	await browser.wait(`!(${there('[data-github-item="34"]')})`);
	// The question went with its row, the last one: the focus is on the lists' control, not lost.
	await browser.wait(`document.activeElement?.matches('[data-github-list="pulls"]')`);
	assert.ok(asked().some((line) => line.endsWith(`pr merge 34 --squash --match-head-commit ${HEAD}`)));

	await browser.click('[data-github-list="issues"]');
	await browser.click('[data-github-resolve="12"]');
	await browser.wait(there("[data-github-started]"));
	await browser.click("[data-github-started]");
	await browser.wait(`document.body.textContent.includes("On it.")`);
	assert.equal(await browser.evaluate(`document.body.textContent.includes("Resolve issue #12")`), true);
	await browser.back();
	await browser.wait(there('[data-github-item="12"]'));
	await browser.size({ width: 390, height: 844, phone: true });
	await browser.wait(`document.documentElement.scrollWidth <= innerWidth`);
	await browser.wait(there('[data-github-item="12"]'));
	assert.deepEqual(await browser.evaluate(cutRings("[data-github] button")), []);
	assert.deepEqual(await browser.evaluate(lowButtons("[data-github] button")), []);
	await picture("phone");
	assert.deepEqual(browser.errors, []);
});

it(
	"takes a merged or closed row away at once, also after a refresh during the act",
	{ skip: BROWSER_SKIP },
	async () => {
		page = await openPage(
			{ plugins, as: machineOwner, viewport: { width: 1360, height: 900, phone: false } },
			context,
		);
		const { browser, server } = page;
		const { path: at } = await startSession(server, page.as);
		await page.open(`${at}?app=pi.coding.app`);
		await browser.wait(WRITING);
		await browser.click("[data-coding-add]");
		await browser.wait(there('[data-coding-add-item="luongnv89.github.pane"]'));
		await browser.settled('[data-coding-add-item="luongnv89.github.pane"]');
		await browser.click('[data-coding-add-item="luongnv89.github.pane"]');
		await browser.wait(there('[data-github-item="34"]'));

		const count = (call: string) => asked().filter((line) => line.includes(`|${call}`)).length;
		const called = async (call: string, times: number) => {
			while (count(call) < times) await new Promise((next) => setTimeout(next, 20));
		};
		const idle = () => browser.wait(`!(${there('[data-github-refresh][aria-disabled="true"]')})`);
		/** Confirms an act on a row, and has a whole read start and answer, the row still in it, before the act is done. */
		const actDuringRead = async (act: "merge" | "close", number: number, call: string) => {
			const row = `[data-github-item="${number}"]`;
			await idle();
			writeFileSync(join(bin, "hold-act"), "");
			await browser.click(`[data-github-${act}="${number}"]`);
			await browser.wait(there(`[data-github-confirm="${act}"]`));
			await browser.settled(`[data-github-confirm="${act}"]`);
			await browser.click(`[data-github-confirm="${act}"] button:last-of-type`);
			await called(call, 1);
			const lists = count("issue list");
			// As the timer does: a press beside the question would close it.
			await browser.evaluate(`document.querySelector("[data-github-refresh]").click()`);
			await called("issue list", lists + 1);
			await idle();
			assert.equal(await browser.evaluate(there(row)), true, "still open for the site");
			// The read that follows the act gets no answer: the row goes without one.
			writeFileSync(join(bin, "hold-gh"), "");
			rmSync(join(bin, "hold-act"));
			await browser.wait(`!(${there(row)})`);
			await browser.wait(there('[data-github-refresh][aria-disabled="true"]'));
		};
		await actDuringRead("merge", 34, "pr merge");
		await browser.wait(says("Merged #34"));
		rmSync(join(bin, "hold-gh"));

		await browser.click('[data-github-list="issues"]');
		await browser.wait(there('[data-github-item="12"]'));
		await actDuringRead("close", 12, "issue close");
		await browser.wait(says("Closed #12."));
		assert.equal(await browser.evaluate(there('[data-github-item="9"]')), true);

		// The site has the last word: an issue open again by the read that follows is back.
		rmSync(join(bin, "hold-gh"));
		await browser.wait(there('[data-github-item="12"]'));
		assert.deepEqual(browser.errors, []);
	},
);

it("is open or closed in all of a project's sessions at once", { skip: BROWSER_SKIP }, async () => {
	page = await openPage({ plugins, as: machineOwner, viewport: { width: 1360, height: 900, phone: false } }, context);
	const { browser, server } = page;
	const { path: first, project } = await startSession(server, page.as);
	const second = await another(server, page.as, project);
	const elsewhere = await another(server, page.as);
	/** Shows a session as a press in the sidebar does, in the same page. */
	const go = async (address: string) => {
		const id = address.split("/").at(-1);
		await browser.click(`[data-coding-rail] [data-coding-row="${id}"]`);
		await browser.wait(there(`[data-coding-session="${id}"] [data-composer-field]`));
	};
	const tab = '[data-coding-view="side:luongnv89.github.pane"]';
	const add = async () => {
		await browser.click("[data-coding-add]");
		const item = '[data-coding-add-item="luongnv89.github.pane"]';
		await browser.wait(there(item));
		await browser.settled(item);
		await browser.click(item);
		await browser.wait(there('[data-github-item="34"]'));
	};
	const close = () => browser.click('[data-pane-close="side:luongnv89.github.pane"]');
	await page.open(`${first}?app=pi.coding.app`);
	await browser.wait(WRITING);
	assert.equal(await browser.evaluate(there(tab)), false, "nothing opens by itself");
	await add();

	// The project's other session has it too, its list there before the site answers, and the focus stays on the chat.
	writeFileSync(join(bin, "hold-gh"), "");
	await go(second);
	await browser.wait(there(`${tab} [data-github-item="34"]`));
	assert.equal(await browser.evaluate(`location.pathname.includes("~side")`), false);
	rmSync(join(bin, "hold-gh"));
	await browser.screenshot(join(process.env.SHOTS ?? root, "github-project.png"));

	// Another project's hasn't.
	await page.open(`${elsewhere}?app=pi.coding.app`);
	await browser.wait(there("[data-composer-field]"));
	assert.equal(await browser.evaluate(there(tab)), false);
	await page.open(`${first}?app=pi.coding.app`);
	await browser.wait(there(`${tab} [data-github-item="34"]`));

	// Closed in one, closed in all; and it stays so after a reload.
	await go(second);
	await browser.wait(there(tab));
	await close();
	await browser.wait(`!(${there(tab)})`);
	await go(first);
	await browser.wait(`!(${there(tab)})`);
	await page.open(`${second}?app=pi.coding.app`);
	await browser.wait(there("[data-composer-field]"));
	assert.equal(await browser.evaluate(there(tab)), false);
	assert.deepEqual(browser.errors, []);
});

it(
	"keeps the outcome, the list and the focus in reach through long lists, waits and failures",
	{
		skip: BROWSER_SKIP,
	},
	async () => {
		const numbers = Array.from({ length: 20 }, (_, at) => 101 + at);
		const list = (without: readonly number[] = []) =>
			say(
				"issues",
				numbers.filter((number) => !without.includes(number)).map((number) => issue(number, `Issue ${number}`)),
			);
		list();
		const hold = (name: string) => writeFileSync(join(bin, name), "");
		const go = (name: string) => rmSync(join(bin, name));
		const real = execFileSync("sh", ["-c", "command -v git"], { encoding: "utf8" }).trim();
		writeFileSync(
			join(bin, "git"),
			`#!/bin/sh\nhere="$(dirname "$0")"\n${HOLD}\nheld hold-git\nexec "${real}" "$@"\n`,
		);
		chmodSync(join(bin, "git"), 0o755);

		page = await openPage({ plugins, as: machineOwner, viewport: { width: 390, height: 844, phone: true } }, context);
		const { browser, server } = page;
		const picture = (name: string) => browser.screenshot(join(process.env.SHOTS ?? root, `github-${name}.png`));
		const { path: at } = await startSession(server, page.as);
		await page.open(`${at}?app=pi.coding.app`);
		await browser.wait(there("[data-coding-add]"));
		await browser.click("[data-coding-add]");
		await browser.wait(there('[data-coding-add-item="luongnv89.github.pane"]'));
		await browser.settled('[data-coding-add-item="luongnv89.github.pane"]');
		await browser.click('[data-coding-add-item="luongnv89.github.pane"]');
		await browser.wait(there('[data-github-list="issues"]'));
		await browser.click('[data-github-list="issues"]');
		await browser.wait(there('[data-github-item="120"]'));
		/** Until no read is out: the button waits while one is. */
		const idle = () => browser.wait(`!(${there('[data-github-refresh][aria-disabled="true"]')})`);
		const refresh = async () => {
			await idle();
			await browser.click("[data-github-refresh]");
		};
		/** Whether what `selector` finds is on screen, nothing over it. */
		const inView = (selector: string) =>
			`(() => { const it = document.querySelector(${JSON.stringify(selector)}); const { x, y, width, height } = it.getBoundingClientRect(); return height > 0 && it.contains(document.elementFromPoint(x + Math.min(width, 20) / 2, y + height / 2)); })()`;

		assert.deepEqual(await browser.evaluate(cutRings('[data-github-item="101"] button')), []);
		// A session on its way: the pressed button keeps the focus and says so, the others wait, and the outcome is in view.
		hold("hold-git");
		await browser.click('[data-github-resolve="119"]');
		await browser.wait(says("Working"));
		assert.equal(await browser.evaluate(inView("[data-github-said]")), true, "in view beside the last rows");
		assert.equal(await browser.evaluate(focused('[data-github-resolve="119"][aria-busy="true"]')), true);
		await browser.click('[data-github-close="119"]');
		assert.equal(
			await browser.evaluate(there('[data-github-confirm="close"]')),
			false,
			"a waiting button asks nothing",
		);
		await picture("working");
		go("hold-git");
		await browser.wait(there("[data-github-started]"));
		assert.equal(await browser.evaluate(inView("[data-github-started]")), true);
		assert.deepEqual(await browser.evaluate(cutRings("[data-github-dismiss]")), []);
		assert.deepEqual(await browser.evaluate(lowButtons("[data-github-dismiss]")), []);
		await picture("started-phone");

		// A closed row hands the focus to the one beside it, and the outcome is read out. The read it cuts short is no error.
		const close = async (number: number) => {
			await browser.click(`[data-github-close="${number}"]`);
			await browser.wait(there('[data-github-confirm="close"]'));
			await browser.settled('[data-github-confirm="close"]');
			await browser.click('[data-github-confirm="close"] button:last-of-type');
			await browser.wait(`!(${there(`[data-github-item="${number}"]`)})`);
		};
		const reads = () => asked().filter((line) => line.includes("|repo view")).length;
		const before = reads();
		hold("hold-gh");
		await refresh();
		while (reads() === before) await new Promise((next) => setTimeout(next, 20));
		// The site's list is without it from the read that follows the close on.
		list([119]);
		await close(119);
		await browser.wait(focused('[data-github-close="120"]'));
		await browser.wait(`document.querySelector('[data-elanor-announcer="polite"]')?.textContent === "Closed #119."`);
		go("hold-gh");
		await idle();
		assert.equal(await browser.evaluate(there("[data-github] [data-error-line]")), false);
		list([119, 120]);
		await close(120);
		await browser.wait(focused('[data-github-close="118"]'));

		// A read that fails says so over the list it had, and the checked issues stay checked.
		await browser.click("[data-github-autopilot]");
		await browser.click('[data-github-check="101"]');
		assert.deepEqual(await browser.evaluate(lowButtons('[data-github] button:not([role="checkbox"])')), []);
		await picture("picking-phone");
		hold("offline");
		await refresh();
		await browser.wait(says("Can't read the repository. error connecting to api.github.com"));
		assert.equal(await browser.evaluate(there('[data-github-check="101"][aria-checked="true"]')), true);
		await picture("offline");
		go("offline");
		await refresh();
		await browser.wait(`!(${says("Can't read the repository")})`);
		assert.equal(await browser.evaluate(there('[data-github-check="101"][aria-checked="true"]')), true);
		assert.deepEqual(browser.errors, []);
	},
);

it("shows no total for a cut list, and links to the whole one", { skip: BROWSER_SKIP }, async () => {
	say("pulls", upTo(LIST_MAX + 1, pullRequest));
	say("issues", upTo(LIST_MAX + 1, issue));
	page = await openPage({ plugins, as: machineOwner, viewport: { width: 1360, height: 900, phone: false } }, context);
	const { browser, server } = page;
	const picture = (name: string) => browser.screenshot(join(process.env.SHOTS ?? root, `github-${name}.png`));
	const { path: at } = await startSession(server, page.as);
	await page.open(`${at}?app=pi.coding.app`);
	await browser.wait(WRITING);
	await browser.click("[data-coding-add]");
	await browser.wait(there('[data-coding-add-item="luongnv89.github.pane"]'));
	await browser.settled('[data-coding-add-item="luongnv89.github.pane"]');
	await browser.click('[data-coding-add-item="luongnv89.github.pane"]');
	await browser.wait(there("[data-github-item]"));

	const counts = () =>
		browser.evaluate<string[]>(
			`[...document.querySelectorAll("[data-github-list]")].map((it) => it.textContent.replace(/\\s+/g, " "))`,
		);
	/** Under the last row: its words and where its link goes. */
	const end = () =>
		browser.evaluate<string[]>(
			`(() => { const it = document.querySelector("[data-github-rows] > :last-child"); return [it.textContent, it.querySelector("a").getAttribute("href")]; })()`,
		);
	const more = "[data-github-more] a";
	/** Once no read is out: the button waits while one is. */
	const refresh = async () => {
		await browser.wait(`!(${there('[data-github-refresh][aria-disabled="true"]')})`);
		await browser.click("[data-github-refresh]");
	};
	assert.deepEqual(await counts(), [`Pull requests ${LIST_MAX}+`, `Issues ${LIST_MAX}+`]);
	assert.deepEqual(await end(), ["More are open. See all on GitHub", "https://github.com/acme/app/pulls"]);
	await browser.evaluate(`document.querySelector(${JSON.stringify(more)}).scrollIntoView()`);
	await picture("cut");
	await browser.click('[data-github-list="issues"]');
	await browser.wait(there('[data-github-close="2"]'));
	assert.deepEqual(await end(), ["More are open. See all on GitHub", "https://github.com/acme/app/issues"]);
	// The last row closed, the focus goes to the one before it, past that line.
	await browser.click('[data-github-close="2"]');
	await browser.wait(there('[data-github-confirm="close"]'));
	await browser.settled('[data-github-confirm="close"]');
	await browser.click('[data-github-confirm="close"] button:last-of-type');
	await browser.wait(focused('[data-github-close="3"]'));
	await browser.click("[data-github-autopilot]");
	await browser.click("[data-github-all]");
	await browser.wait(says(`of ${LIST_MAX}+ chosen`));
	await browser.click("[data-github-cancel]");

	// A GitLab of one's own, whose address the link keeps.
	const site = "https://code.acme.test";
	onGitlab(`${site}/acme/app.git`, site);
	say("glab-mr", upTo(LIST_MAX + 1, mergeRequest));
	say("glab-issue", upTo(LIST_MAX, gitlabIssue));
	writeFileSync(join(bin, "offline"), "");
	await refresh();
	await browser.wait(says("Merge requests"));
	assert.deepEqual(await counts(), [`Merge requests ${LIST_MAX}+`, `Issues ${LIST_MAX}`]);
	assert.equal(await browser.evaluate(there("[data-github-more]")), false, "fifty and no more are all of them");
	await browser.click('[data-github-list="pulls"]');
	await browser.wait(there(more));
	assert.deepEqual(await end(), ["More are open. See all on GitLab", `${site}/acme/app/-/merge_requests`]);
	say("glab-issue", upTo(LIST_MAX + 1, gitlabIssue));
	await refresh();
	await browser.wait(`document.querySelector('[data-github-list="issues"]').textContent.includes("${LIST_MAX}+")`);
	await browser.click('[data-github-list="issues"]');
	await browser.wait(there('[data-github-close="51"]'));
	assert.deepEqual(await end(), ["More are open. See all on GitLab", `${site}/acme/app/-/issues`]);
	await browser.size({ width: 390, height: 844, phone: true });
	await browser.wait(there(more));
	await browser.wait(`document.documentElement.scrollWidth <= innerWidth`);
	await browser.evaluate(`document.querySelector(${JSON.stringify(more)}).scrollIntoView()`);
	assert.deepEqual(await browser.evaluate(lowButtons(more)), []);
	await picture("cut-phone");
	assert.deepEqual(browser.errors, []);
});

it("says how each pull request stands, and asks only for what is ready", { skip: BROWSER_SKIP }, async () => {
	const checks = (conclusion: string) => [
		conclusion === "" ? { status: "IN_PROGRESS" } : { status: "COMPLETED", conclusion },
	];
	const more = (number: number, title: string, with_: object) => ({ ...pull, number, title, ...with_ });
	say("repo", {
		nameWithOwner: "acme-of-a-very-long-name-indeed/application",
		url: "https://github.com/acme/app",
		squashMergeAllowed: true,
		deleteBranchOnMerge: false,
		defaultBranchRef: { name: "main" },
	});
	say("pulls", [
		pull,
		more(33, "Read the theme before the first paint", {
			headRefName: "theme-first",
			reviewDecision: "REVIEW_REQUIRED",
			statusCheckRollup: checks(""),
		}),
		more(31, "Search accents and ligatures, in every list of the page and in the ones that open over it", {
			headRefName: "a-branch-whose-name-is-far-longer-than-the-pane-it-is-shown-in-will-ever-be-wide",
			reviewDecision: "CHANGES_REQUESTED",
			statusCheckRollup: checks("FAILURE"),
		}),
		more(29, "Try a shorter sidebar", { isDraft: true, reviewDecision: "", statusCheckRollup: [] }),
		more(28, "Name the default branch", { body: "", reviewDecision: "APPROVED", statusCheckRollup: [] }),
		more(27, "Merge without a review where none is asked for", { reviewDecision: "" }),
	]);
	say("issues", [
		{
			...issue(12, "The second window forgets its theme"),
			labels: [
				{ name: "bug", color: "d73a4a" },
				{ name: "good first issue", color: "7057ff" },
			],
		},
		issue(9, "Search misses accents"),
		{ ...issue(7, "Say how long a run took"), labels: [] },
	]);
	page = await openPage({ plugins, as: machineOwner, viewport: { width: 1360, height: 900, phone: false } }, context);
	const { browser, server } = page;
	const picture = (name: string) => browser.screenshot(join(process.env.SHOTS ?? root, `github-${name}.png`));
	const { path: at } = await startSession(server, page.as);
	await page.open(`${at}?app=pi.coding.app`);
	await browser.wait(WRITING);
	writeFileSync(join(bin, "hold-gh"), "");
	await browser.click("[data-coding-add]");
	await browser.wait(there('[data-coding-add-item="luongnv89.github.pane"]'));
	await browser.settled('[data-coding-add-item="luongnv89.github.pane"]');
	await browser.click('[data-coding-add-item="luongnv89.github.pane"]');
	await browser.wait(there("[data-github-waiting]"));
	await picture("waiting");
	rmSync(join(bin, "hold-gh"));
	await browser.wait(there('[data-github-item="27"]'));
	await browser.wait(there('[data-github-site="minor"]'));

	const attributes = (selector: string, name: string) =>
		browser.evaluate(
			`[...document.querySelectorAll(${JSON.stringify(selector)})].map((it) => it.getAttribute(${JSON.stringify(name)}))`,
		);
	assert.deepEqual(await attributes("[data-github-item] [data-github-mark]", "aria-label"), [
		"Checks passed",
		"Checks running",
		"Checks failed",
		"Draft",
		"Open",
		"Checks passed",
	]);
	assert.deepEqual(
		await attributes("[data-github-merge]", "data-hierarchy"),
		["primary", "tertiary", "tertiary", "tertiary", "tertiary", "primary"],
		"only what passed its checks, and its review where one is asked for",
	);
	assert.deepEqual((await attributes("[data-github-merge]", "aria-label")) as string[], [
		"Merge #34",
		"Merge #33",
		"Merge #31",
		"Merge #29",
		"Merge #28",
		"Merge #27",
	]);
	const fits = async (width: number) => {
		await browser.size({ width, height: 844, phone: width < 768 });
		await browser.wait(`document.documentElement.scrollWidth <= innerWidth`);
		await browser.wait(there("[data-github-item]"));
		assert.equal(
			await browser.evaluate(
				`[...document.querySelectorAll("[data-github], [data-github-rows]")].every((it) => it.scrollWidth <= it.clientWidth)`,
			),
			true,
			`nothing reaches past the pane at ${width}`,
		);
	};
	/** The least contrast of the pane's own words with what is behind them, and the words. */
	const leastContrast = `(() => {
		const canvas = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
		const over = (colors) => { canvas.clearRect(0, 0, 1, 1); for (const color of colors) { canvas.fillStyle = color; canvas.fillRect(0, 0, 1, 1); } return [...canvas.getImageData(0, 0, 1, 1).data].slice(0, 3); };
		const light = (rgb) => { const [r, g, b] = rgb.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
		let least = [99, ""];
		for (const it of document.querySelectorAll("[data-github] *")) {
			if (![...it.childNodes].some((node) => node.nodeType === 3 && node.data.trim() !== "") || it.closest("[aria-disabled=true], :disabled, [data-disabled]")) continue;
			const behind = []; for (let at = it; at !== null; at = at.parentElement) behind.unshift(getComputedStyle(at).backgroundColor);
			const [a, b] = [light(over(["white", ...behind])), light(over(["white", ...behind, getComputedStyle(it).color]))];
			const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
			if (ratio < least[0]) least = [ratio, it.textContent];
		}
		return least;
	})()`;
	const readable = async (where: string) => {
		await browser.wait(`document.querySelector("[data-github]").getAnimations({ subtree: true }).length === 0`);
		const [ratio, words] = (await browser.evaluate(leastContrast)) as [number, string];
		assert.ok(ratio >= 4.5, `${where}: "${words}" has a contrast of ${ratio.toFixed(2)}`);
		return ratio;
	};
	// All of it, a branch's name too, in the type of the tabs over the pane.
	const tab = await browser.evaluate<string[]>(typeOf("[data-pane-tab]"));
	assert.equal(tab.length, 1);
	assert.deepEqual(await browser.evaluate(typeOf("[data-github]")), tab);
	await readable("light");
	await picture("states");
	await browser.colorScheme("dark");
	await browser.wait(`getComputedStyle(document.documentElement).colorScheme === "dark"`);
	await browser.settled('[data-github-merge="34"]');
	await readable("dark");
	await picture("states-dark");
	await browser.click('[data-github-list="issues"]');
	await browser.wait(there('[data-github-item="7"]'));

	// While picking, a press anywhere on a row checks it, and All checks every one.
	await browser.click("[data-github-autopilot]");
	const press = (selector: string) =>
		browser.evaluate(
			`(() => { const { right, top, height } = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); const it = document.elementFromPoint(right - 12, top + height / 2); it.click(); return it.getAttribute("data-github-check"); })()`,
		);
	assert.equal(await press('[data-github-item="9"]'), "9");
	await browser.wait(there('[data-github-item="9"][data-picked]'));
	await browser.wait(says("1 of 3 chosen"));
	await readable("dark, picking");
	assert.deepEqual(await browser.evaluate(typeOf("[data-github]")), tab);
	await picture("picking-dark");
	await browser.click("[data-github-all]");
	await browser.wait(says("3 of 3 chosen"));
	await browser.click("[data-github-all]");
	await browser.wait(`document.querySelectorAll("[data-github-item][data-picked]").length === 0`);
	await browser.click("[data-github-cancel]");

	// The outcome stays until it is dismissed, and the focus with it.
	await browser.click('[data-github-resolve="12"]');
	await browser.wait(there("[data-github-started]"));
	await readable("dark, an outcome");
	await browser.colorScheme("light");
	await browser.wait(`getComputedStyle(document.documentElement).colorScheme !== "dark"`);
	await browser.settled("[data-github-dismiss]");
	await readable("light, an outcome");
	await picture("outcome");
	await browser.click("[data-github-dismiss]");
	await browser.wait(`!(${there("[data-github-dismiss]")})`);
	assert.equal(await browser.evaluate(focused('[data-github-list="issues"]')), true);

	await browser.click('[data-github-list="pulls"]');
	await browser.wait(there('[data-github-item="31"]'));
	await fits(768);
	await picture("states-narrow");
	await fits(375);
	assert.deepEqual(await browser.evaluate(lowButtons("[data-github] button")), []);
	assert.deepEqual(await browser.evaluate(typeOf("[data-github]")), tab);
	await picture("states-phone");
	await browser.colorScheme("dark");
	await browser.wait(`getComputedStyle(document.documentElement).colorScheme === "dark"`);
	await browser.settled('[data-github-merge="34"]');
	await picture("states-phone-dark");
	assert.deepEqual(browser.errors, []);
});
