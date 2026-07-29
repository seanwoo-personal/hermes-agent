// @vitest-environment jsdom

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { sanitizeThemeCustomCSS } from "./typography-lock";

const source = readFileSync(resolve(import.meta.dirname, "../index.css"), "utf8");

function extractRule(selector: string): string {
  const start = source.indexOf(selector);
  if (start < 0) throw new Error(`Missing CSS selector: ${selector}`);
  const open = source.indexOf("{", start);
  let depth = 0;
  for (let i = open; i < source.length; i += 1) {
    if (source[i] === "{") depth += 1;
    if (source[i] === "}") {
      depth -= 1;
      if (depth === 0) return source.slice(start, i + 1);
    }
  }
  throw new Error(`Unclosed CSS rule: ${selector}`);
}

const typographyCSS = [
  extractRule(":root {"),
  extractRule("html {"),
  extractRule("body {"),
  extractRule("body :not("),
  extractRule("code,\ncode *,"),
  extractRule(".font-courier {"),
  extractRule(".font-mono-ui {"),
].join("\n");

afterEach(() => {
  document.head.innerHTML = "";
  document.body.innerHTML = "";
  document.documentElement.removeAttribute("style");
});

describe("SUIT runtime typography boundary", () => {
  it("removes custom-theme declarations that could replace UI or code families", () => {
    const sanitized = sanitizeThemeCustomCSS(`
      #root * {
        color: hotpink;
        all: initial !important;
        font-family: serif !important;
        font: italic 12px cursive;
        --dashboard-font-ui: fantasy;
        --theme-font-mono: serif;
      }
    `);

    expect(sanitized).toContain("color: hotpink");
    expect(sanitized).not.toMatch(/all\s*:/i);
    expect(sanitized).not.toMatch(/font(?:-family)?\s*:/i);
    expect(sanitized).not.toContain("--dashboard-font-ui");
    expect(sanitized).not.toContain("--theme-font-mono");
  });

  it("keeps non-code UI in SUIT and semantic/source surfaces monospace", () => {
    const base = document.createElement("style");
    base.textContent = typographyCSS;
    document.head.appendChild(base);

    document.documentElement.style.setProperty("--theme-font-sans", '"Comic Sans MS"');
    document.documentElement.style.setProperty("--theme-font-display", '"Courier New"');

    const custom = document.createElement("style");
    custom.textContent = sanitizeThemeCustomCSS(
      "#root * { color: hotpink; all: initial !important; font-family: serif !important; }",
    );
    document.head.appendChild(custom);

    document.body.innerHTML = `
      <div id="root">
        <button id="ui-mono" class="font-mono">UI action</button>
        <textarea id="ui-courier" class="font-courier">Natural language</textarea>
        <pre id="semantic-code" class="font-mono"><code>const x = 1</code></pre>
        <textarea id="source" class="font-code font-mono">yaml: true</textarea>
      </div>
    `;

    expect(getComputedStyle(document.documentElement).getPropertyValue("--dashboard-font-ui")).toContain("SUIT");
    expect(getComputedStyle(document.getElementById("ui-mono")!).fontFamily).toBe("var(--dashboard-font-ui)");
    expect(getComputedStyle(document.getElementById("ui-courier")!).fontFamily).toBe("var(--dashboard-font-ui)");
    expect(getComputedStyle(document.getElementById("semantic-code")!).fontFamily).toBe("var(--theme-font-mono)");
    expect(getComputedStyle(document.getElementById("source")!).fontFamily).toBe("var(--theme-font-mono)");
  });
});
