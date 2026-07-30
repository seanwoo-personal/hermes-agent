// @vitest-environment jsdom

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { textSizeVars, type ContentTextSize } from "./text-size";
import { sanitizeThemeCustomCSS } from "./typography-lock";

const source = readFileSync(resolve(import.meta.dirname, "../index.css"), "utf8");

function extractRule(selector: string): string {
  const start = source.indexOf(selector);
  if (start < 0) return "";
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

const rawContentSizeCSS = [
  ".text-xs { font-size: 0.75rem; }",
  ".text-sm { font-size: 0.875rem; }",
  ".text-\\[0\\.65rem\\] { font-size: 0.65rem; }",
  ".text-\\[0\\.6875rem\\] { font-size: 0.6875rem; }",
  ".text-\\[0\\.7rem\\] { font-size: 0.7rem; }",
  ".text-\\[10px\\] { font-size: 10px; }",
  ".text-\\[11px\\] { font-size: 11px; }",
  extractRule("main {"),
  extractRule("main .text-xs {"),
  extractRule("main .text-sm {"),
  extractRule("main .text-\\[0\\.65rem\\] {"),
  extractRule("main .text-\\[0\\.6875rem\\] {"),
  extractRule("main .text-\\[0\\.7rem\\] {"),
  extractRule("main .text-\\[10px\\] {"),
  extractRule("main .text-\\[11px\\] {"),
].join("\n");

function contentSizeCSS(themeBaseSize: number, content: ContentTextSize = "default"): string {
  const variables = textSizeVars(`${themeBaseSize}px`, {
    content,
    sidebar: "default",
  });
  const rootSize = Number.parseFloat(variables["--theme-base-size"]);
  return rawContentSizeCSS.replace(
    /var\((--dashboard-content-[^)]+)\)/g,
    (match, name: string) => variables[name] ?? match,
  ).replace(
    /max\((\d*\.?\d+)px,\s*(\d*\.?\d+)rem\)/g,
    (_, pixels, rem) => `${Math.max(Number(pixels), Number(rem) * rootSize)}px`,
  );
}

afterEach(() => {
  document.head.innerHTML = "";
  document.body.innerHTML = "";
  document.documentElement.removeAttribute("style");
});

describe("Noto Sans runtime typography boundary", () => {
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

  it("keeps non-code UI in Noto Sans and semantic/source surfaces monospace", () => {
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

    expect(
      getComputedStyle(document.documentElement).getPropertyValue("--dashboard-font-ui"),
    ).toContain("Noto Sans KR");
    expect(getComputedStyle(document.getElementById("ui-mono")!).fontFamily).toBe(
      "var(--dashboard-font-ui)",
    );
    expect(getComputedStyle(document.getElementById("ui-courier")!).fontFamily).toBe(
      "var(--dashboard-font-ui)",
    );
    expect(getComputedStyle(document.getElementById("semantic-code")!).fontFamily).toBe(
      "var(--theme-font-mono)",
    );
    expect(getComputedStyle(document.getElementById("source")!).fontFamily).toBe(
      "var(--theme-font-mono)",
    );
  });

  it("enlarges main content utilities while leaving navigation utility sizes unchanged", () => {
    const style = document.createElement("style");
    style.textContent = `${typographyCSS}\n${contentSizeCSS(15)}\nhtml { font-size: 15px; }`;
    document.head.appendChild(style);
    document.body.innerHTML = `
      <aside><span id="nav-xs" class="text-xs">Navigation</span></aside>
      <main>
        <span id="body-default">Body</span>
        <span id="body-065" class="text-[0.65rem]">Tag</span>
        <span id="body-micro" class="text-[0.6875rem]">Metadata</span>
        <span id="body-07" class="text-[0.7rem]">Tab</span>
        <span id="body-ten" class="text-[10px]">Settings help</span>
        <span id="body-eleven" class="text-[11px]">Plugin label</span>
        <span id="body-xs" class="text-xs">Details</span>
        <span id="body-sm" class="text-sm">Content</span>
      </main>
    `;

    expect(getComputedStyle(document.getElementById("nav-xs")!).fontSize).toBe("0.75rem");
    expect(getComputedStyle(document.getElementById("body-default")!).fontSize).toBe("16px");
    expect(getComputedStyle(document.getElementById("body-065")!).fontSize).toBe("13px");
    expect(getComputedStyle(document.getElementById("body-micro")!).fontSize).toBe("13px");
    expect(getComputedStyle(document.getElementById("body-07")!).fontSize).toBe("13px");
    expect(getComputedStyle(document.getElementById("body-ten")!).fontSize).toBe("13px");
    expect(getComputedStyle(document.getElementById("body-eleven")!).fontSize).toBe("13px");
    expect(getComputedStyle(document.getElementById("body-xs")!).fontSize).toBe("14px");
    expect(getComputedStyle(document.getElementById("body-sm")!).fontSize).toBe("15px");

    style.textContent = `${typographyCSS}\n${contentSizeCSS(18)}\nhtml { font-size: 18px; }`;
    expect(getComputedStyle(document.getElementById("body-default")!).fontSize).toBe("18px");
    expect(getComputedStyle(document.getElementById("body-micro")!).fontSize).toBe("14.625px");
    expect(getComputedStyle(document.getElementById("body-xs")!).fontSize).toBe("15.75px");
    expect(getComputedStyle(document.getElementById("body-sm")!).fontSize).toBe("18px");

    style.textContent = `${typographyCSS}\n${contentSizeCSS(15, "small")}\nhtml { font-size: 13.5px; }`;
    expect(getComputedStyle(document.getElementById("body-default")!).fontSize).toBe("14.4px");
    expect(getComputedStyle(document.getElementById("body-micro")!).fontSize).toBe("11.7px");
    expect(getComputedStyle(document.getElementById("body-xs")!).fontSize).toBe("12.6px");
    expect(getComputedStyle(document.getElementById("body-sm")!).fontSize).toBe("13.5px");
  });
});
