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

const codeEditorSources = [
  "src/pages/ConfigPage.tsx",
  "src/components/SkillEditorDialog.tsx",
  "src/pages/ProfilesPage.tsx",
  "src/pages/LogsPage.tsx",
].map((path) => readFileSync(resolve(webRoot, path), "utf8"));

function fontBytes(name: string): Buffer {
  return readFileSync(resolve(webRoot, "public/fonts-suit", name));
}

describe("SUIT dashboard typography", () => {
  it("ships the original Medium and Bold OpenType assets with the OFL notice", () => {
    expect(fontBytes("SUIT-Medium.otf").subarray(0, 4).toString("ascii")).toBe("OTTO");
    expect(fontBytes("SUIT-Bold.otf").subarray(0, 4).toString("ascii")).toBe("OTTO");

    const license = fontBytes("OFL.txt").toString("utf8");
    expect(license).toContain("SIL OPEN FONT LICENSE Version 1.1");
    expect(license).toMatch(/Copyright/i);
  });

  it("does not bundle the retired Nous display and pixel font stylesheet", () => {
    expect(css).not.toContain("@nous-research/ui/styles/fonts.css");
  });

  it("maps SUIT Medium to 500 and Bold to 700 in local font faces", () => {
    expect(css).toMatch(/font-family:\s*['\"]SUIT['\"][\s\S]*?font-weight:\s*500[\s\S]*?SUIT-Medium\.otf/);
    expect(css).toMatch(/font-family:\s*['\"]SUIT['\"][\s\S]*?font-weight:\s*700[\s\S]*?SUIT-Bold\.otf/);
  });

  it("locks every built-in and runtime UI surface to SUIT", () => {
    for (const theme of Object.values(BUILTIN_THEMES)) {
      expect(theme.typography.fontSans).toContain('"SUIT"');
      expect(theme.typography.fontDisplay ?? theme.typography.fontSans).toContain('"SUIT"');
      expect(theme.typography.fontMono).not.toContain('"SUIT"');
    }

    expect(css).toMatch(/--dashboard-font-ui:\s*"SUIT"/);
    expect(css).toMatch(/html[\s\S]*font-family:\s*var\(--dashboard-font-ui\)/);
    expect(css).toMatch(/button,[\s\S]*input,[\s\S]*select,[\s\S]*textarea[\s\S]*font:\s*inherit/);
    expect(css).toMatch(/\.font-courier[\s\S]*font-family:\s*var\(--dashboard-font-ui\)/);
    expect(themeSwitcher).toContain("SUIT");
    expect(themeSwitcher).not.toContain("fontChoices={fontChoices}");
  });

  it("keeps semantic code, editable source, logs, and terminal content monospace", () => {
    expect(css).toMatch(/--font-mono:\s*var\(--theme-font-mono\)/);
    expect(css).toMatch(/code,[\s\S]*kbd,[\s\S]*pre,[\s\S]*samp,[\s\S]*\.font-code[\s\S]*font-family:\s*var\(--theme-font-mono\)/);
    expect(css).toContain(".xterm");
    for (const source of codeEditorSources) {
      expect(source).toContain("font-code");
    }
  });
});
