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
      /font-family:\s*['"]Noto Sans KR['"][\s\S]*?font-weight:\s*100 900[\s\S]*?NotoSansKR-Variable\.ttf/,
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
    expect(css).not.toMatch(/font-family:\s*['"]SUIT['"]/);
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
    expect(css).toMatch(
      /main\s*\{[\s\S]*?font-size:\s*max\(var\(--dashboard-content-main-min-size\),\s*1rem\)/,
    );
    expect(css).toMatch(
      /main \.text-xs\s*\{[\s\S]*?font-size:\s*max\(var\(--dashboard-content-xs-min-size\),\s*0\.875rem\)/,
    );
    expect(css).toMatch(
      /main \.text-sm\s*\{[\s\S]*?font-size:\s*max\(var\(--dashboard-content-sm-min-size\),\s*1rem\)/,
    );
    expect(css).toMatch(
      /main \.text-\\\[0\\\.65rem\\\][\s\S]*?font-size:\s*max\(var\(--dashboard-content-micro-min-size\),\s*0\.8125rem\)/,
    );
    expect(css).toMatch(
      /main \.text-\\\[0\\\.6875rem\\\]\s*\{[\s\S]*?font-size:\s*max\(var\(--dashboard-content-micro-min-size\),\s*0\.8125rem\)/,
    );
    expect(css).toMatch(
      /main \.text-\\\[0\\\.7rem\\\][\s\S]*?font-size:\s*max\(var\(--dashboard-content-micro-min-size\),\s*0\.8125rem\)/,
    );
    expect(css).toMatch(
      /main \.text-\\\[10px\\\][\s\S]*?font-size:\s*max\(var\(--dashboard-content-micro-min-size\),\s*0\.8125rem\)/,
    );
    expect(css).toMatch(
      /main \.text-\\\[11px\\\]\s*\{[\s\S]*?font-size:\s*max\(var\(--dashboard-content-micro-min-size\),\s*0\.8125rem\)/,
    );
    expect(css).not.toMatch(/(?:aside|\[aria-label=["']Navigation)[\s\S]{0,120}font-size:\s*16px/);
  });

  it("keeps readability floors responsive in the large theme", () => {
    expect(css).toMatch(
      /main\s*\{[\s\S]*?font-size:\s*max\(var\(--dashboard-content-main-min-size\),\s*1rem\)/,
    );
    expect(css).toMatch(
      /main \.text-sm\s*\{[\s\S]*?font-size:\s*max\(var\(--dashboard-content-sm-min-size\),\s*1rem\)/,
    );

    const kanban = pluginStyles.find(({ path }) => path.includes("kanban"))!.css;
    const achievements = pluginStyles.find(({ path }) => path.includes("achievements"))!.css;
    expect(kanban).toMatch(
      /\.hermes-kanban-card-title\s*\{[^}]*font-size:\s*max\(13px,\s*0\.85rem\)/,
    );
    expect(achievements).toMatch(
      /\.ha-description\s*\{[^}]*font-size:\s*max\(13px,\s*\.86rem\)/,
    );
  });

  it("keeps dashboard plugin text at least 13px without disabling theme scaling", () => {
    for (const plugin of pluginStyles) {
      const responsiveFloors = [...plugin.css.matchAll(
        /font-size:\s*max\(13px,\s*(\d*\.?\d+)(rem|px)\)/g,
      )];
      expect(responsiveFloors.length, plugin.path).toBeGreaterThan(0);

      for (const match of responsiveFloors) {
        const original = Number(match[1]);
        const largePixels = match[2] === "rem" ? original * 18 : original;
        expect(Math.max(13, largePixels), `${plugin.path}: ${match[0]}`).toBeGreaterThanOrEqual(
          largePixels,
        );
      }

      for (const match of plugin.css.matchAll(/font-size:\s*(\d*\.?\d+)(rem|px)\b/g)) {
        const value = Number(match[1]);
        const defaultPixels = match[2] === "rem" ? value * 14 : value;
        expect(defaultPixels, `${plugin.path}: ${match[0]}`).toBeGreaterThanOrEqual(13);
      }
    }
  });

  it("presents the locked font as selected styling without orphan option semantics", () => {
    const fontSection = themeSwitcher.match(
      /function FontSection\(\)[\s\S]*?(?=\nfunction TextSizeSection\()/,
    )?.[0];

    expect(fontSection).toContain("bg-midground/10");
    expect(fontSection).not.toContain("<ListItem");
    expect(fontSection).not.toContain("<button");
    expect(fontSection).not.toContain('role="option"');
    expect(fontSection).not.toContain("aria-selected");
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
