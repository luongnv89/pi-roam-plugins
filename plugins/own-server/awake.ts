// This device kept from sleeping while it is the server, and what it runs on. macOS only (`caffeinate`, `pmset`):
// elsewhere nothing is kept and the power is unknown. Only on a charger: a battery is never drained for guests.

import { type ChildProcess, execFile, spawn } from "node:child_process";
import type { Power } from "./contract.ts";

/** What keeps a device awake and reads its power; a test's stand-in runs nothing. */
export type Awake = { keep(): () => void; power(): Promise<Power> };

export const thisDevice: Awake = {
	/** Keeps this device awake until the answered function is called; ends with this process too (`-w`). */
	keep() {
		if (process.platform !== "darwin") return () => {};
		// `-s`: no sleep, valid on a charger alone. A closed lid without a display still sleeps.
		const child: ChildProcess = spawn("/usr/bin/caffeinate", ["-s", "-w", String(process.pid)], { stdio: "ignore" });
		child.on("error", () => {});
		child.unref();
		return () => {
			child.kill();
		};
	},
	power() {
		if (process.platform !== "darwin") return Promise.resolve("unknown");
		return new Promise((resolve) => {
			execFile("/usr/bin/pmset", ["-g", "batt"], { timeout: 5_000 }, (error, stdout) =>
				resolve(error === null ? powerOf(stdout) : "unknown"),
			);
		});
	},
};

/** The power `pmset -g batt` says. */
export function powerOf(said: string): Power {
	if (said.includes("'AC Power'")) return "plugged";
	return said.includes("'Battery Power'") ? "battery" : "unknown";
}
