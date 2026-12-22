// The line's figures from a conversation as the page holds it: context and response speed, and statusline-pi's
// thresholds for them. The context mirrors Pi Roam's own figure beside the model picker
// (`plugins/transcript/conversation-figures.ts`), so the two agree.
import type { AssistantMessage, ConversationView, EntryRecord, LiveState } from "@earendil-works/pi-roam/v1/web";

type Usage = AssistantMessage["usage"];
type Message = NonNullable<EntryRecord["model"]>[number];

/** How a figure reads: fine, worth a look, or bad. */
export type Level = "good" | "warning" | "bad" | "quiet";

/** Answers of these stop reasons are left out of the model's context. */
const EXCLUDED: ReadonlySet<string> = new Set(["aborted", "error", "deferred"]);
const CONTEXT_CHARS_PER_TOKEN = 3.5;
const IMAGE_CHARS = 4800;

/** The context's tokens: the newest measured answer's and an estimate of what followed; `undefined` when not in view. */
export function contextTokens(view: Pick<ConversationView, "entries" | "before">): number | undefined {
	const { entries } = view;
	let after = 0;
	for (let index = entries.length - 1; index >= 0; index--) {
		const entry = entries[index]!;
		const messages = contributed(entry);
		if (entry.head !== undefined) {
			for (let kept = index - 1; kept >= 0 && entries[kept]!.id >= entry.head; kept--)
				if (entries[kept]!.head === undefined) after += estimate(contributed(entries[kept]!));
			return after + estimate(messages);
		}
		const measured = messages.findLastIndex((message) => message.role === "assistant" && tokensOf(message.usage) > 0);
		if (measured !== -1) {
			const answer = messages[measured] as AssistantMessage;
			return tokensOf(answer.usage) + estimate(messages.slice(measured + 1)) + after;
		}
		after += estimate(messages);
	}
	return view.before === undefined ? after : undefined;
}

function contributed(entry: EntryRecord): readonly Message[] {
	return (entry.model ?? []).filter((message) => message.role !== "assistant" || !EXCLUDED.has(message.stopReason));
}

function tokensOf(usage: Usage): number {
	return usage.totalTokens || usage.input + usage.output + usage.cacheRead + usage.cacheWrite;
}

function estimate(messages: readonly Message[]): number {
	let tokens = 0;
	for (const message of messages) tokens += Math.ceil(charsOf(message) / CONTEXT_CHARS_PER_TOKEN);
	return tokens;
}

function charsOf(message: Message): number {
	if (message.role === "assistant") return answerChars(message.content);
	if (typeof message.content === "string") return message.content.length;
	let chars = 0;
	for (const block of message.content) {
		if (block.type !== "text") chars += IMAGE_CHARS;
		else {
			// A block the feed emptied says how much it held.
			const held = (block as { emptied?: { type?: string; chars?: number } }).emptied;
			chars += held?.type === "image" ? IMAGE_CHARS : (held?.chars ?? block.text.length);
		}
	}
	return chars;
}

function answerChars(content: AssistantMessage["content"]): number {
	let chars = 0;
	for (const block of content) {
		if (block.type === "text") chars += block.text.length;
		else if (block.type === "thinking") chars += block.thinking.length;
		else chars += block.name.length + JSON.stringify(block.arguments ?? {}).length;
	}
	return chars;
}

/** A context's zone and its face, by statusline-pi's rules: large windows by tokens used, others by the share used. */
export function zoneOf(used: number, size: number): { name: string; icon: string; level: Level } {
	const at = size >= 500_000 ? [150_000, 250_000, 400_000, 450_000] : [0.4, 0.7, 0.75, 0.8].map((x) => x * size);
	if (used < at[0]!) return { name: "Plan", icon: "😄", level: "good" };
	if (used < at[1]!) return { name: "Code", icon: "🙂", level: "good" };
	if (used < at[2]!) return { name: "Dump", icon: "😐", level: "warning" };
	if (used < at[3]!) return { name: "ExDump", icon: "😟", level: "bad" };
	return { name: "Dead", icon: "😵", level: "bad" };
}

/**
 * The average output tokens per second of `model`'s answers in view, the one streaming now included by an estimate
 * (four characters a token) as of `now`; `undefined` before anything could be measured.
 */
export function speedOf(
	entries: readonly EntryRecord[],
	model: string,
	streaming: NonNullable<LiveState["generation"]>["message"] | undefined,
	now: number,
): number | undefined {
	let tokens = 0;
	let ms = 0;
	for (const entry of entries)
		for (const message of entry.model ?? []) {
			if (message.role !== "assistant" || message.model !== model) continue;
			if (message.usage.output <= 0 || !message.durationMs) continue;
			tokens += message.usage.output;
			ms += message.durationMs;
		}
	if (streaming !== undefined) {
		const chars = answerChars(streaming.content as AssistantMessage["content"]);
		const elapsed = now - streaming.timestamp;
		if (chars > 0 && elapsed > 0) {
			tokens += chars / 4;
			ms += elapsed;
		}
	}
	return ms > 0 ? (tokens * 1000) / ms : undefined;
}

export function speedLevel(speed: number | undefined): Level {
	if (speed === undefined) return "quiet";
	return speed >= 20 ? "good" : speed >= 5 ? "warning" : "bad";
}

export function speedText(speed: number | undefined): string {
	return speed === undefined ? "--" : speed < 100 ? speed.toFixed(1) : String(Math.round(speed));
}

export function loadLevel(percent: number): Level {
	return percent >= 95 ? "bad" : percent >= 85 ? "warning" : "good";
}
