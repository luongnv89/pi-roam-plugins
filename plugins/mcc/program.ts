// mcc's program on this device: where it is, run without a shell.

import { execFile } from "node:child_process";
import { accessSync, constants } from "node:fs";
import { homedir } from "node:os";
import { delimiter, join } from "node:path";

export type Ran = { readonly code: number; readonly stdout: string; readonly stderr: string };

/** Runs mcc with `args` in `cwd`; `undefined` where it isn't installed. */
export type RunMcc = (
	args: readonly string[],
	options: { readonly timeout: number; readonly cwd?: string },
) => Promise<Ran | "missing" | "timeout">;

export const runMcc: RunMcc = async (args, { timeout, cwd }) => {
	const program = findMcc();
	if (program === undefined) return "missing";
	return new Promise((resolve) => {
		execFile(
			program,
			[...args],
			{ encoding: "utf8", timeout, maxBuffer: 8 * 1024 * 1024, cwd, env: { ...process.env, NO_COLOR: "1" } },
			(error, stdout, stderr) => {
				if (error?.killed) resolve("timeout");
				else if (error?.code === "ENOENT") resolve("missing");
				else
					resolve({ code: error === null ? 0 : typeof error.code === "number" ? error.code : -1, stdout, stderr });
			},
		);
	});
};

/** `MCC_BIN`, else mcc in `PATH`, else where its installers put it: a Pi started from the Dock has a short `PATH`. */
function findMcc(): string | undefined {
	const { MCC_BIN, PATH = "" } = process.env;
	if (MCC_BIN) return MCC_BIN;
	const folders = [
		...PATH.split(delimiter).filter((folder) => folder !== ""),
		join(homedir(), ".local", "bin"),
		join(homedir(), ".cargo", "bin"),
		"/opt/homebrew/bin",
		"/usr/local/bin",
	];
	return folders.map((folder) => join(folder, "mcc")).find(runs);
}

function runs(file: string): boolean {
	try {
		accessSync(file, constants.X_OK);
		return true;
	} catch {
		return false;
	}
}
