// @vitest-environment jsdom

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_TEXT_SIZE_PREFERENCES,
  applyTextSizePreferences,
  TEXT_SIZE_STORAGE_KEY,
  TEXT_SIZE_STORAGE_VERSION,
  readBrowserTextSizePreferences,
  readTextSizePreferences,
  textSizeVars,
  writeTextSizePreferences,
} from "./text-size";

describe("dashboard text-size preferences", () => {
  it("falls back field-by-field when persisted values are missing or invalid", () => {
    const storage = new MemoryStorage();
    storage.setItem(
      TEXT_SIZE_STORAGE_KEY,
      JSON.stringify({ version: 1, content: "huge", sidebar: "compact" }),
    );

    expect(readTextSizePreferences(storage)).toEqual({
      content: DEFAULT_TEXT_SIZE_PREFERENCES.content,
      sidebar: "compact",
    });
  });

  it("writes a versioned preference object that survives reload", () => {
    const storage = new MemoryStorage();

    writeTextSizePreferences(storage, { content: "large", sidebar: "compact" });

    expect(JSON.parse(storage.getItem(TEXT_SIZE_STORAGE_KEY)!)).toEqual({
      version: TEXT_SIZE_STORAGE_VERSION,
      content: "large",
      sidebar: "compact",
    });
    expect(readTextSizePreferences(storage)).toEqual({
      content: "large",
      sidebar: "compact",
    });
  });

  it("rejects malformed JSON and unsupported persisted schema versions", () => {
    const storage = new MemoryStorage();
    storage.setItem(TEXT_SIZE_STORAGE_KEY, "{not valid JSON");
    expect(readTextSizePreferences(storage)).toEqual(DEFAULT_TEXT_SIZE_PREFERENCES);

    storage.setItem(
      TEXT_SIZE_STORAGE_KEY,
      JSON.stringify({
        version: TEXT_SIZE_STORAGE_VERSION + 1,
        content: "large",
        sidebar: "compact",
      }),
    );
    expect(readTextSizePreferences(storage)).toEqual(DEFAULT_TEXT_SIZE_PREFERENCES);
  });

  it("falls back when the browser blocks access to the localStorage getter", () => {
    const browser = Object.defineProperty({}, "localStorage", {
      get() {
        throw new DOMException("Storage access denied", "SecurityError");
      },
    }) as Pick<Window, "localStorage">;

    expect(readBrowserTextSizePreferences(browser)).toEqual(
      DEFAULT_TEXT_SIZE_PREFERENCES,
    );
  });

  it("makes Small smaller at 15px while preserving all other readability floors", () => {
    expect(
      textSizeVars("15px", { content: "small", sidebar: "default" }),
    ).toMatchObject({
      "--theme-base-size": "13.5px",
      "--dashboard-content-main-min-size": "14.4px",
      "--dashboard-content-micro-min-size": "11.7px",
      "--dashboard-content-xs-min-size": "12.6px",
      "--dashboard-content-sm-min-size": "13.5px",
    });

    for (const content of ["default", "large", "extra-large"] as const) {
      expect(
        textSizeVars("15px", { content, sidebar: "default" }),
      ).toMatchObject({
        "--dashboard-content-main-min-size": "16px",
        "--dashboard-content-micro-min-size": "13px",
        "--dashboard-content-xs-min-size": "14px",
        "--dashboard-content-sm-min-size": "15px",
      });
    }
  });

  it("scales content from the active theme while keeping sidebar defaults theme-independent", () => {
    expect(
      textSizeVars("18px", { content: "default", sidebar: "default" }),
    ).toMatchObject({
      "--theme-base-size": "18px",
      "--dashboard-sidebar-xs-size": "13.125px",
      "--dashboard-sidebar-sm-size": "13.125px",
      "--dashboard-sidebar-brand-size": "16.875px",
    });

    expect(
      textSizeVars("18px", { content: "large", sidebar: "compact" }),
    ).toMatchObject({
      "--theme-base-size": "20.7px",
      "--dashboard-sidebar-xs-size": "12px",
      "--dashboard-sidebar-sm-size": "12px",
      "--dashboard-sidebar-brand-size": "15.1875px",
    });
  });

  it("preserves default non-px sizes and scales supported CSS lengths in their original unit", () => {
    expect(
      textSizeVars("1rem", { content: "default", sidebar: "default" })[
        "--theme-base-size"
      ],
    ).toBe("1rem");
    expect(
      textSizeVars("1rem", { content: "small", sidebar: "default" })[
        "--theme-base-size"
      ],
    ).toBe("0.9rem");
    expect(
      textSizeVars("1.25em", { content: "large", sidebar: "default" })[
        "--theme-base-size"
      ],
    ).toBe("1.4375em");
    expect(
      textSizeVars("1rem", { content: "extra-large", sidebar: "default" })[
        "--theme-base-size"
      ],
    ).toBe("1.3rem");
  });

  it("leaves malformed theme base sizes unchanged instead of replacing them with px", () => {
    for (const content of ["small", "default", "large", "extra-large"] as const) {
      expect(
        textSizeVars("not-a-css-length", { content, sidebar: "default" })[
          "--theme-base-size"
        ],
      ).toBe("not-a-css-length");
    }
  });

  it("applies the selected sizes to the document root", () => {
    applyTextSizePreferences(document.documentElement, "18px", {
      content: "large",
      sidebar: "compact",
    });

    expect(document.documentElement.dataset.contentTextSize).toBe("large");
    expect(document.documentElement.dataset.sidebarTextSize).toBe("compact");
    expect(document.documentElement.style.getPropertyValue("--theme-base-size")).toBe(
      "20.7px",
    );
    expect(
      document.documentElement.style.getPropertyValue("--dashboard-sidebar-xs-size"),
    ).toBe("12px");
  });

  it("isolates sidebar utility sizes from the content root size", () => {
    const css = readFileSync(resolve(import.meta.dirname, "../index.css"), "utf8");

    expect(css).toMatch(
      /#app-sidebar\s*\{[\s\S]*?font-size:\s*var\(--dashboard-sidebar-base-size\)/,
    );
    expect(css).toMatch(
      /#app-sidebar \.text-xs,[\s\S]*?font-size:\s*var\(--dashboard-sidebar-xs-size\)/,
    );
    expect(css).toMatch(
      /#app-sidebar \.text-\\\[1\\\.125rem\\\]\s*\{[\s\S]*?font-size:\s*var\(--dashboard-sidebar-brand-size\)/,
    );
    expect(css).toMatch(
      /main\s*\{[\s\S]*?font-size:\s*max\(var\(--dashboard-content-main-min-size\),\s*1rem\)/,
    );
    expect(css).toMatch(
      /main \.text-xs\s*\{[\s\S]*?font-size:\s*max\(var\(--dashboard-content-xs-min-size\),\s*0\.875rem\)/,
    );
    expect(css).toMatch(
      /main \.text-sm\s*\{[\s\S]*?font-size:\s*max\(var\(--dashboard-content-sm-min-size\),\s*1rem\)/,
    );
  });

  it("applies the sidebar xs size directly to the body-portaled tooltip", () => {
    const source = readFileSync(resolve(import.meta.dirname, "../App.tsx"), "utf8");
    const tooltipSource = source.match(
      /function SidebarTooltip\([\s\S]*?(?=\ntype TooltipWarmRef)/,
    )?.[0];

    expect(tooltipSource).toContain("document.body");
    expect(tooltipSource).toMatch(
      /fontSize:\s*"var\(--dashboard-sidebar-xs-size\)"/,
    );
    expect(tooltipSource).not.toMatch(
      /fontSize:\s*"var\(--theme-base-size\)"/,
    );
  });
});

class MemoryStorage implements Storage {
  private readonly values = new Map<string, string>();

  get length(): number {
    return this.values.size;
  }

  clear(): void {
    this.values.clear();
  }

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  key(index: number): string | null {
    return [...this.values.keys()][index] ?? null;
  }

  removeItem(key: string): void {
    this.values.delete(key);
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
}
