// The marks a row and the outcome open with. Drawn here as one set, each its own shape so none needs its color to be
// told apart: Pi Roam's icons have no clock, no open issue and no draft.

import type { ReactNode } from "react";
import styles from "./pane.module.css";

export type Mark = "pass" | "pending" | "fail" | "open" | "draft" | "trouble";
export type Level = "good" | "warning" | "bad" | "quiet";

const LEVELS: Record<Mark, Level> = {
	pass: "good",
	pending: "warning",
	fail: "bad",
	open: "quiet",
	draft: "quiet",
	trouble: "warning",
};

const RING = <circle cx="10" cy="10" r="7.25" />;
const SHAPES: Record<Mark, ReactNode> = {
	pass: (
		<>
			{RING}
			<path d="m6.75 10.25 2.25 2.25 4.25-4.75" />
		</>
	),
	pending: (
		<>
			{RING}
			<path d="M10 5.75V10l2.75 1.75" />
		</>
	),
	fail: (
		<>
			{RING}
			<path d="m7.5 7.5 5 5m0-5-5 5" />
		</>
	),
	open: (
		<>
			{RING}
			<circle cx="10" cy="10" fill="currentColor" r="0.75" />
		</>
	),
	draft: <circle cx="10" cy="10" r="7.25" strokeDasharray="2.6 2.95" />,
	trouble: <path d="M10 3.25 17.5 16.5h-15zM10 8.25v3.5m0 2.25v.01" />,
};

/** `mark`, saying `label` to who can't see it and on hover; without one, the words beside it already do. */
export function MarkIcon({ mark, label }: { readonly mark: Mark; readonly label?: string }) {
	const drawing = (
		<svg aria-hidden="true" viewBox="0 0 20 20">
			{SHAPES[mark]}
		</svg>
	);
	const shared = { className: styles.mark, "data-github-mark": mark, "data-level": LEVELS[mark] };
	if (label === undefined) return <span {...shared}>{drawing}</span>;
	return (
		<span {...shared} aria-label={label} role="img" title={label}>
			{drawing}
		</span>
	);
}
