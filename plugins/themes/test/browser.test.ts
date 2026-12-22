// On a real page: picking, a copy edited with the page following, Cancel, Save, a reload, Delete, and the command menu.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { BROWSER_SKIP, openPage, owner } from "@earendil-works/pi-roam/v1/testing";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

const SECTION = "/?modal=pi.chrome.me/themes";

it("picks a theme, makes one from it, keeps it, and deletes it", { skip: BROWSER_SKIP }, async () => {
	const shots = mkdtempSync(join(tmpdir(), "themes-"));
	const page = await openPage(
		{ plugins: [ROOT], as: owner, viewport: { width: 1280, height: 900, phone: false } },
		context,
	);
	const { browser } = page;
	const shot = (name: string) => browser.screenshot(join(process.env.SHOTS ?? shots, name));
	const background = (rgb: string) =>
		browser.wait(`getComputedStyle(document.body).backgroundColor === ${JSON.stringify(rgb)}`);
	const press = async (selector: string) => {
		await browser.wait(`document.querySelector(${JSON.stringify(selector)})`);
		await browser.evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
	};
	const pressText = async (text: string) => {
		const button = `[...document.querySelectorAll("[data-theme-editor] button")].find((each) => each.textContent.trim() === ${JSON.stringify(text)})`;
		await browser.wait(button);
		await browser.evaluate(`${button}.click()`);
	};
	const type = (selector: string, value: string) =>
		browser.evaluate(`(() => {
			const input = document.querySelector(${JSON.stringify(selector)});
			Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, ${JSON.stringify(value)});
			input.dispatchEvent(new Event("input", { bubbles: true }));
		})()`);
	const card = (id: string) => `[data-theme-card="${id}"] button[aria-pressed]:enabled`;
	const customize = (id: string) => `[data-theme-card="${id}"] button:not([aria-pressed]):enabled`;
	const hex = '[data-theme-color="background"] input:not([type="color"])';
	try {
		await page.open(SECTION);
		await press(card("zed-light"));
		await background("rgb(250, 250, 250)");
		await shot("themes-light.png");
		await press(card("aura"));
		await background("rgb(21, 20, 27)");
		await browser.wait(`document.documentElement.dataset.colorScheme === "dark"`);
		await browser.wait(`document.querySelector('${card("aura")}').ariaPressed === "true"`);
		await shot("themes-gallery.png");

		await press(customize("aura"));
		await browser.wait(`document.querySelector('${hex}')`);
		await type(hex, "#001020");
		await background("rgb(0, 16, 32)");
		await pressText("Cancel");
		await background("rgb(21, 20, 27)");

		await press(customize("aura"));
		await browser.wait(`document.querySelector('${hex}')`);
		await type(hex, "#001020");
		await shot("themes-editor.png");
		await browser.size({ width: 390, height: 844, phone: true });
		// The settings are drawn anew at a phone's width: the draft stays.
		await browser.wait(
			`document.querySelector('${hex}')?.value === "#001020" && document.documentElement.scrollWidth <= innerWidth`,
		);
		await shot("themes-editor-phone.png");
		await browser.size({ width: 1280, height: 900, phone: false });
		await pressText("Save and use");
		await browser.wait(`document.querySelector('[data-theme-card^="custom-"] [aria-pressed="true"]')`);
		assert.match(
			(await browser.evaluate(`document.querySelector('[data-theme-card^="custom-"]').textContent`)) as string,
			/My Aura/,
		);

		await page.open(SECTION);
		await background("rgb(0, 16, 32)");
		await press(customize("aura").replace('="aura"', '^="custom-"'));
		await pressText("Delete");
		await pressText("Delete for good?");
		await browser.wait(
			`document.querySelector('[data-themes]') && !document.querySelector('[data-theme-card^="custom-"]')`,
		);
		// Pi's own dark again, which is written in oklch.
		await browser.wait(`getComputedStyle(document.body).backgroundColor.startsWith("oklch")`);

		await page.open("/");
		await browser.wait(`document.querySelector("header, main")`);
		await browser.evaluate(
			`document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "k", code: "KeyK", metaKey: navigator.platform.startsWith("Mac"), ctrlKey: !navigator.platform.startsWith("Mac"), bubbles: true, cancelable: true }))`,
		);
		await browser.type("[role=dialog] input", "Color theme");
		await browser.wait(`document.querySelector("[role=dialog]")?.textContent.includes("Color theme…")`);
		await browser.enter();
		await browser.wait(`document.querySelector("[role=dialog]")?.textContent.includes("Omarchy")`);
		await shot("themes-menu.png");
		await browser.type("[role=dialog] input", "Omarchy");
		await browser.wait(`!document.querySelector("[role=dialog]")?.textContent.includes("Aura")`);
		await browser.enter();
		await background("rgb(16, 19, 21)");
	} finally {
		await page.close(context);
		rmSync(shots, { recursive: true, force: true });
	}
});
