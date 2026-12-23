// Programs on the session's machine: git, gh and glab, run by their own names without a shell, in a repository's
// folder, never waiting for anyone to answer a prompt.

import type { Context } from "@earendil-works/pi-roam/v1";
import type { ExecutionEnv } from "@earendil-works/pi-roam/v1/server";

export type Ran = { readonly code: number; readonly stdout: string; readonly stderr: string };

/** Runs `program`; a program that can't run answers code -1, why in `stderr`. */
export type Run = (program: "git" | "gh" | "glab", args: readonly string[], context: Context) => Promise<Ran>;

/** In seconds, as `exec` takes it. Nothing else ends a merge or a close: no page's leaving stops them. */
const TIMEOUT_S = 60;
/** Fifty pull requests with their descriptions and checks are a few megabytes. */
const OUTPUT_MAX = 32 * 1024 * 1024;

const ENV: Record<string, string> = {
	// What git says is matched in English.
	LC_ALL: "C",
	NO_COLOR: "1",
	GH_PROMPT_DISABLED: "1",
	NO_PROMPT: "1",
	GIT_TERMINAL_PROMPT: "0",
	SSH_ASKPASS_REQUIRE: "never",
};

/** Where Homebrew and hand installs put programs: a Pi started from the Dock has a short `PATH`. */
const ELSEWHERE = ["/opt/homebrew/bin", "/usr/local/bin"];

/** Programs run in `cwd`, each stopped after `timeout` seconds. */
export function runIn(env: Pick<ExecutionEnv, "exec">, cwd: string, timeout = TIMEOUT_S): Run {
	const once = async (argv: readonly string[], context: Context): Promise<Ran | "missing"> => {
		const out = { stdout: "", stderr: "" };
		const result = await env.exec(
			argv,
			{
				cwd,
				timeout,
				env: ENV,
				onOutput: (text, _context, { stream }) => {
					if (out[stream].length < OUTPUT_MAX) out[stream] += text;
				},
			},
			context,
		);
		if (result.ok) return { code: result.value.exitCode, ...out };
		context.abortSignal?.throwIfAborted();
		if (result.error.code === "spawn_error") return "missing";
		return { code: -1, ...out, stderr: result.error.code === "timeout" ? "it took too long" : result.error.message };
	};
	return async (program, args, context) => {
		for (const name of [program, ...ELSEWHERE.map((folder) => `${folder}/${program}`)]) {
			const ran = await once([name, ...args], context);
			if (ran !== "missing") return ran;
		}
		return { code: -1, stdout: "", stderr: `${program} isn't installed on this machine` };
	};
}

/** Why `ran` failed, in the program's own first line that says so (glab heads its with a line "ERROR"). */
export function whyOf(ran: Ran, program: string): string {
	const lines = `${ran.stderr}\n${ran.stdout}`.split("\n").map((line) => line.trim());
	const said =
		lines.find((line) => /^(fatal|error):/.test(line)) ?? lines.find((line) => line !== "" && line !== "ERROR");
	return (said ?? `${program} exited ${ran.code}`).slice(0, 500);
}
