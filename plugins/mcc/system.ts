// What the system's programs and files say, read into numbers; `null` for text they never print. Ported from
// rex-extensions' mcc panel.

type Amount = { readonly used: number; readonly total: number };

/** Two counters that only rise: bytes in and out, bytes read and written, time busy and idle. */
export type Bytes = readonly [number, number];

/** `/proc/meminfo`: what the kernel says it can't hand out. */
export function meminfo(text: string): Amount | null {
	const bytes = (key: string) => Number(new RegExp(`^${key}:\\s+(\\d+)\\s*kB`, "m").exec(text)?.[1]) * 1024;
	const [total, free] = [bytes("MemTotal"), bytes("MemAvailable")];
	return total > 0 && free >= 0 ? { used: Math.max(0, total - free), total } : null;
}

/** `vm_stat`, counted as Activity Monitor's "Memory Used": app memory, wired and compressed. */
export function vmStat(text: string, total: number): Amount | null {
	const page = Number(/page size of (\d+) bytes/.exec(text)?.[1]);
	const pages = (name: string) => Number(new RegExp(`^"?${name}"?:\\s+(\\d+)\\.?$`, "m").exec(text)?.[1]);
	const used =
		page *
		(pages("Anonymous pages") -
			pages("Pages purgeable") +
			pages("Pages wired down") +
			pages("Pages occupied by compressor"));
	return total > 0 && Number.isFinite(used) ? { used: Math.min(total, Math.max(0, used)), total } : null;
}

/** Loopback, bridges, VPN tunnels and containers: their bytes pass a physical interface too. */
const LINUX_VIRTUAL =
	/^(lo$|docker|veth|br-|virbr|tun|tap|wg|tailscale|cni|flannel|cali|lxc|lxdbr|incusbr|podman|vnet|vxlan)/;
const MAC_VIRTUAL = /^(lo|bridge|utun|awdl|llw|gif|stf|ap|anpi|vmenet|nan)\d*\*?$/;

/** `/proc/net/dev`: bytes received and sent by the physical interfaces. */
export function netDev(text: string, virtual: (name: string) => boolean = () => false): Bytes | null {
	const rows = [...text.matchAll(/^\s*([^\s:]+):\s*(.+)$/gm)];
	if (rows.length === 0) return null;
	return sum(
		rows.flatMap(([, name = "", counters = ""]) => {
			if (LINUX_VIRTUAL.test(name) || virtual(name)) return [];
			const fields = counters.trim().split(/\s+/).map(Number);
			return [[fields[0] ?? 0, fields[8] ?? 0]];
		}),
	);
}

/** `netstat -ibn`: the same. Only an interface's `<Link#N>` row has its own counters, counted from the end. */
export function netstat(text: string): Bytes | null {
	const rows = text
		.split("\n")
		.map((line) => line.trim().split(/\s+/))
		.filter((fields) => fields.length >= 10 && /^<Link#\d+>$/.test(fields[2] ?? ""));
	if (rows.length === 0) return null;
	return sum(
		rows.flatMap((fields) =>
			MAC_VIRTUAL.test(fields[0] ?? "") ? [] : [[Number(fields.at(-5)), Number(fields.at(-2))] as const],
		),
	);
}

/** Whole physical disks: a partition or a mapped device counts again in its disk. */
const WHOLE_DISK = /^(?:[shv]d[a-z]+|xvd[a-z]+|nvme\d+n\d+|mmcblk\d+)$/;
const SECTOR = 512;

/** `/proc/diskstats`: bytes read and written. */
export function diskstats(text: string): Bytes | null {
	const rows = text
		.split("\n")
		.map((line) => line.trim().split(/\s+/))
		.filter((fields) => fields.length >= 10 && fields.slice(3, 10).every((field) => /^\d+$/.test(field)));
	if (rows.length === 0) return null;
	return sum(
		rows.flatMap((fields) =>
			WHOLE_DISK.test(fields[2] ?? "") ? [[Number(fields[5]) * SECTOR, Number(fields[9]) * SECTOR] as const] : [],
		),
	);
}

/** `ioreg` of the block storage devices: the same. A disk image's bytes pass a real disk too. */
export function ioreg(text: string): Bytes | null {
	const image = /"Physical Interconnect"\s*=\s*"Virtual Interface"|"Physical Interconnect Location"\s*=\s*"File"/;
	const rows = text.split(/^(?=\+-o )/m).flatMap((device) =>
		[...device.matchAll(/"Statistics"\s*=\s*\{([^}]*)\}/g)].map(([, stats = ""]) => ({
			counted: !image.test(device),
			bytes: [
				Number(/"Bytes \(Read\)"=(\d+)/.exec(stats)?.[1]),
				Number(/"Bytes \(Write\)"=(\d+)/.exec(stats)?.[1]),
			] as const,
		})),
	);
	if (rows.length === 0) return null;
	return sum(rows.flatMap(({ counted, bytes }) => (counted ? [bytes] : [])));
}

function sum(rows: readonly (readonly number[])[]): Bytes | null {
	let [first, second] = [0, 0];
	for (const [a = 0, b = 0] of rows) {
		first += a;
		second += b;
	}
	return Number.isFinite(first + second) ? [first, second] : null;
}
