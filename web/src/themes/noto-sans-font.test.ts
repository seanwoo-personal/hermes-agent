import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { BUILTIN_THEMES } from "./presets";

const webRoot = resolve(import.meta.dirname, "../..");
const css = readFileSync(resolve(webRoot, "src/index.css"), "utf8");
const themeSwitcher = readFileSync(
  resolve(webRoot, "src/components/ThemeSwitcher.tsx"),
  "utf8",
);
const pluginStyles = [
  "../plugins/kanban/dashboard/dist/style.css",
  "../plugins/hermes-achievements/dashboard/dist/style.css",
].map((path) => ({ path, css: readFileSync(resolve(webRoot, path), "utf8") }));

const codeEditorSources = [
  "src/pages/ConfigPage.tsx",
  "src/components/SkillEditorDialog.tsx",
  "src/pages/ProfilesPage.tsx",
  "src/pages/LogsPage.tsx",
].map((path) => readFileSync(resolve(webRoot, path), "utf8"));

function fontBytes(name: string): Buffer {
  return readFileSync(resolve(webRoot, "public/fonts-noto-sans", name));
}

describe("Noto Sans dashboard typography", () => {
  it("ships the official variable TrueType asset with the OFL notice", () => {
    expect([...fontBytes("NotoSansKR-Variable.ttf").subarray(0, 4)]).toEqual([0, 1, 0, 0]);

    const license = fontBytes("OFL.txt").toString("utf8");
    expect(license).toContain("SIL OPEN FONT LICENSE Version 1.1");
    expect(license).toMatch(/Copyright/i);
  });

  it("does not bundle the retired Nous display and pixel font stylesheet", () => {
    expect(css).not.toContain("@nous-research/ui/styles/fonts.css");
  });

  it("maps the local Noto Sans KR variable face across UI weights", () => {
    expect(css).toMatch(
      /font-family:\s*['\"]Noto Sans KR['\"][\s\S]*?font-weight:\s*100 900[\s\S]*?NotoSansKR-Variable\.ttf/,
    );
  });

  it("locks every built-in and runtime UI surface to Noto Sans", () => {
    for (const theme of Object.values(BUILTIN_THEMES)) {
      expect(theme.typography.fontSans).toContain('"Noto Sans KR"');
      expect(theme.typography.fontDisplay ?? theme.typography.fontSans).toContain(
        '"Noto Sans KR"',
      );
      expect(theme.typography.fontMono).not.toContain('"Noto Sans KR"');
    }

    expect(css).toMatch(/--dashboard-font-ui:\s*"Noto Sans KR"/);
    expect(css).not.toMatch(/font-family:\s*['\"]SUIT['\"]/);
    expect(css).toMatch(/html[\s\S]*font-family:\s*var\(--dashboard-font-ui\)/);
    expect(css).toMatch(
      /button,[\s\S]*input,[\s\S]*select,[\s\S]*textarea[\s\S]*font:\s*inherit/,
    );
    expect(css).toMatch(
      /\.font-courier[\s\S]*font-family:\s*var\(--dashboard-font-ui\)/,
    );
    expect(themeSwitcher).toContain("Noto Sans");
    expect(themeSwitcher).not.toContain("SUIT");
  });

  it("raises small main-content text without scaling the sidebar", () => {
    expect(css).toMatch(/main\s*\{[\s\S]*?font-size:\s*16px/);
    expect(css).toMatch(/main \.text-xs\s*\{[\s\S]*?font-size:\s*14px/);
    expect(css).toMatch(/main \.text-sm\s*\{[\s\S]*?font-size:\s*15px/);
    expect(css).toMatch(/main \.text-\\\[0\\\.65rem\\\][\s\S]*?font-size:\s*13px/);
    expect(css).toMatch(/main \.text-\\\[0\\\.6875rem\\\]\s*\{[\s\S]*?font-size:\s*13px/);
    expect(css).toMatch(/main \.text-\\\[0\\\.7rem\\\][\s\S]*?font-size:\s*13px/);
    expect(css).toMatch(/main \.text-\\\[10px\\\][\s\S]*?font-size:\s*13px/);
    expect(css).toMatch(/main \.text-\\\[11px\\\]\s*\{[\s\S]*?font-size:\s*13px/);
    expect(css).not.toMatch(/(?:aside|\[aria-label=["']Navigation)[\s\S]{0,120}font-size:\s*16px/);
  });

  it("keeps dashboard plugin text at least 13px in every built-in theme", () => {
    const minimumRootSize = 14;
    for (const plugin of pluginStyles) {
      for (const match of plugin.css.matchAll(/font-size:\s*(\d*\.?\d+)(rem|px)\b/g)) {
        const value = Number(match[1]);
        const pixels = match[2] === "rem" ? value * minimumRootSize : value;
        expect(pixels, `${plugin.path}: ${match[0]}`).toBeGreaterThanOrEqual(13);
      }
    }
  });

  it("keeps semantic code, editable source, logs, and terminal content monospace", () => {
    expect(css).toMatch(/--font-mono:\s*var\(--theme-font-mono\)/);
    expect(css).toMatch(
      /code,[\s\S]*kbd,[\s\S]*pre,[\s\S]*samp,[\s\S]*\.font-code[\s\S]*font-family:\s*var\(--theme-font-mono\)/,
    );
    expect(css).toContain(".xterm");
    for (const source of codeEditorSources) {
      expect(source).toContain("font-code");
    }
  });
});
