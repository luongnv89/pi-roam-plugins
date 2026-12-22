// One SSH reverse tunnel: ssh runs on this device, dials the owner's server and listens there on the server's own
// loopback, forwarding to the Pi's port here. Nothing on this device is opened to the network.
//
// ssh must not outlive the Pi (a tunnel left behind holds the server's port and keeps the Pi's port exposed to
// whatever takes it next), also when the Pi is killed. So a small shell holds ssh and reads a pipe from this process:
// the system closes the pipe however this process ends, and the shell then ends ssh.

import { spawn } from "node:child_process";
import type { Setup, TunnelProblem } from "./contract.ts";

/**
 * Runs ssh with the arguments given, until it exits or the shell's input closes. Its own stderr closes before the last
 * kill: a shell reports a job it killed there, which would read as ssh's words.
 */
const HELD = `exec 3<&0
ssh "$@" </dev/null 3<&- &
pid=$!
( cat <&3; kill "$pid" ) >/dev/null 2>&1 &
watch=$!
exec 3<&-
wait "$pid"
code=$?
exec 2>/dev/null
kill "$watch" 2>/dev/null
exit "$code"`;

/** ssh's debug line once the server listens (the one thing that says the forward, not only the sign-in, worked). */
const LISTENING = "remote forward success for";

/** How much of ssh's own words is kept. */
const DETAILS_MAX = 2_000;

/** The arguments of the tunnel to `setup`, forwarding to `localPort` here. */
export function tunnelArguments(setup: Pick<Setup, "target" | "port">, localPort: number): string[] {
	const options = [
		// No terminal to ask at: a password or an unknown host key fails, saying so.
		"BatchMode=yes",
		"ConnectTimeout=15",
		// A port the server refuses ends ssh instead of leaving a tunnel to nowhere.
		"ExitOnForwardFailure=yes",
		// A sleep or a changed network is noticed within 45 s.
		"ServerAliveInterval=15",
		"ServerAliveCountMax=3",
		// A connection of its own, in the foreground, whatever the owner's configuration shares or forks.
		"ControlMaster=no",
		"ControlPath=none",
		"ForkAfterAuthentication=no",
		// The server gets nothing of this device but the one port.
		"ForwardAgent=no",
		"ForwardX11=no",
		"PermitLocalCommand=no",
	];
	return [
		"-v",
		"-N",
		"-T",
		"-o",
		"IgnoreUnknown=ForkAfterAuthentication",
		...options.flatMap((option) => ["-o", option]),
		"-R",
		`127.0.0.1:${setup.port}:127.0.0.1:${localPort}`,
		"--",
		setup.target,
	];
}

/** What ssh's words say went wrong. */
export function problemOf(said: string): TunnelProblem {
	if (/host key verification failed|no .* host key is known|remote host identification has changed/i.test(said))
		return "hostKey";
	if (/remote port forwarding failed|administratively prohibited/i.test(said)) return "portTaken";
	if (/permission denied|too many authentication failures|no supported authentication/i.test(said)) return "auth";
	if (
		/could not resolve|connection refused|timed out|timeout|no route to host|network is unreachable|connection closed|connection reset/i.test(
			said,
		)
	)
		return "unreachable";
	return "other";
}

/** How a tunnel ended. */
export type TunnelEnd = { readonly problem: TunnelProblem; readonly details: string };

/**
 * Runs one tunnel until ssh exits or `signal` aborts (it is gone when this resolves). `online` is called once the
 * server listens.
 */
export async function runTunnel(
	setup: Pick<Setup, "target" | "port">,
	localPort: number,
	online: () => void,
	signal: AbortSignal,
): Promise<TunnelEnd> {
	const child = spawn("sh", ["-c", HELD, "sh", ...tunnelArguments(setup, localPort)], {
		stdio: ["pipe", "ignore", "pipe"],
		// A process group of its own: an interrupt at the Pi's terminal reaches ssh through the pipe, in order.
		detached: true,
	});
	child.stdin.on("error", () => {});
	let said = "";
	let rest = "";
	const line = (text: string) => {
		if (text.includes(LISTENING)) online();
		// `-v`'s own lines are for the check above; what is left is what ssh tells a person.
		if (/^(debug\d:|OpenSSH_|Authenticated to|Transferred:|Bytes per second:)/.test(text) || text.trim() === "")
			return;
		said = `${said}${text}\n`.slice(-DETAILS_MAX);
	};
	child.stderr.setEncoding("utf8");
	child.stderr.on("data", (chunk: string) => {
		const lines = (rest + chunk).split(/\r?\n/);
		rest = lines.pop() ?? "";
		for (const text of lines) line(text);
	});
	const stop = () => child.stdin.end();
	signal.addEventListener("abort", stop, { once: true });
	if (signal.aborted) stop();
	try {
		return await new Promise<TunnelEnd>((resolve) => {
			child.once("error", (error) => resolve({ problem: "other", details: error.message }));
			child.once("close", (code) => {
				line(rest);
				const details = said.trim();
				resolve({
					problem: problemOf(details),
					details: details === "" ? `ssh exited ${code ?? ""}`.trim() : details,
				});
			});
		});
	} finally {
		signal.removeEventListener("abort", stop);
		child.stdin.destroy();
	}
}
