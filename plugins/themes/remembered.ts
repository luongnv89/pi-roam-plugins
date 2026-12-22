// The stylesheet this browser drew last, kept so the next page starts in it instead of flashing Pi's colours first: a
// script in the page's head draws it before the plugin's code or the person's choice is there (as Pi's own theme does).

import { themesPlugin } from "./plugin.ts";

/** Its key in `localStorage`, and the page's global the sheet is handed over in. */
export const REMEMBERED = themesPlugin.id("css");

export const HEAD_SCRIPT = `(() => {
	try {
		const css = localStorage.getItem(${JSON.stringify(REMEMBERED)});
		if (!css) return;
		const sheet = new CSSStyleSheet();
		sheet.replaceSync(css);
		document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
		globalThis[${JSON.stringify(REMEMBERED)}] = sheet;
	} catch {}
})();`;
