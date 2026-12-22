// What the server and the page share: what is typed into the fields, checked, and the web server's configuration.

import type { Setup } from "./contract.ts";

/** `user@server`, a server or an ssh configuration's `Host`. Never a leading dash: ssh would read an option. */
const TARGET = /^(?:[A-Za-z0-9_][A-Za-z0-9_.-]*@)?[A-Za-z0-9_][A-Za-z0-9_.-]*$/;

/** A host name with at least one dot, and an optional port. */
const HOST = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+(:[0-9]{1,5})?$/;

export const PORT_MIN = 1024;
export const PORT_MAX = 65535;

/** `typed` as an SSH destination, `undefined` when it is none. */
export function targetOf(typed: string): string | undefined {
	const text = typed.trim();
	return TARGET.test(text) ? text : undefined;
}

/** `typed` as a browser sends it in `Host` (a URL is cut to its host, https's own port left out), or `undefined`. */
export function hostOf(typed: string): string | undefined {
	const text = typed.trim().toLowerCase();
	if (text === "") return undefined;
	try {
		const { host } = new URL(text.includes("://") ? text : `https://${text}`);
		return HOST.test(host) ? host : undefined;
	} catch {
		return undefined;
	}
}

/** `typed` as a port a server's ordinary user may listen on, or `undefined`. */
export function portOf(typed: string): number | undefined {
	const text = typed.trim();
	if (!/^[0-9]{4,5}$/.test(text)) return undefined;
	const port = Number(text);
	return port >= PORT_MIN && port <= PORT_MAX ? port : undefined;
}

/** The Caddy site that forwards `setup`'s host name to the tunnel (Caddy keeps the Host header and WebSockets). */
export function caddySite({ host, port }: Pick<Setup, "host" | "port">): string {
	return `${host} {\n\treverse_proxy 127.0.0.1:${port}\n}`;
}
