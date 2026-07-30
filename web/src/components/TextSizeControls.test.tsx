// @vitest-environment jsdom

import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TextSizeControls } from "./TextSizeControls";
import type { TextSizePreferences } from "@/themes/text-size";

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const labels = {
  title: "Text size",
  hint: "Adjust content and navigation independently.",
  content: "Content",
  sidebar: "Sidebar",
  reset: "Reset text sizes",
  contentOptions: {
    small: "Small",
    default: "Default",
    large: "Large",
    "extra-large": "Extra large",
  },
  sidebarOptions: {
    compact: "Compact",
    default: "Default",
    large: "Large",
  },
} as const;

afterEach(() => {
  document.body.innerHTML = "";
});

describe("TextSizeControls", () => {
  it("uses native radio interaction, arrow navigation, and a selected-only tab stop", async () => {
    const onContentChange = vi.fn();
    const onSidebarChange = vi.fn();
    const onReset = vi.fn();
    const container = document.createElement("div");
    document.body.appendChild(container);

    await act(async () => {
      createRoot(container).render(
        <ControlledTextSizeControls
          onContentChange={onContentChange}
          onReset={onReset}
          onSidebarChange={onSidebarChange}
        />,
      );
    });

    const groups = container.querySelectorAll('[role="radiogroup"]');
    const contentGroup = groups[0];
    const sidebarGroup = groups[1];
    expect(contentGroup.getAttribute("aria-labelledby")).toBeTruthy();
    expect(sidebarGroup.getAttribute("aria-labelledby")).toBeTruthy();

    const contentRadios = [
      ...contentGroup.querySelectorAll<HTMLInputElement>('input[type="radio"]'),
    ];
    const sidebarRadios = [
      ...sidebarGroup.querySelectorAll<HTMLInputElement>('input[type="radio"]'),
    ];
    expect(contentRadios).toHaveLength(4);
    expect(sidebarRadios).toHaveLength(3);
    expect(new Set(contentRadios.map((radio) => radio.name)).size).toBe(1);
    expect(contentRadios[0].name).not.toBe(sidebarRadios[0].name);
    expect(contentRadios.find((radio) => radio.checked)?.labels?.[0]?.textContent).toContain(
      "Large",
    );
    expect(sidebarRadios.find((radio) => radio.checked)?.labels?.[0]?.textContent).toContain(
      "Compact",
    );
    expect(contentRadios.map((radio) => radio.tabIndex)).toEqual([-1, -1, 0, -1]);
    expect(sidebarRadios.map((radio) => radio.tabIndex)).toEqual([0, -1, -1]);

    await act(async () => {
      contentRadios[2].focus();
      contentRadios[2].dispatchEvent(
        new KeyboardEvent("keydown", { bubbles: true, key: "ArrowRight" }),
      );
    });

    expect(onContentChange).toHaveBeenLastCalledWith("extra-large");
    expect(contentRadios[3].checked).toBe(true);
    expect(document.activeElement).toBe(contentRadios[3]);
    expect(contentRadios.map((radio) => radio.tabIndex)).toEqual([-1, -1, -1, 0]);

    await act(async () => {
      contentRadios[3].dispatchEvent(
        new KeyboardEvent("keydown", { bubbles: true, key: "ArrowRight" }),
      );
      sidebarRadios[1].click();
    });

    expect(onContentChange).toHaveBeenLastCalledWith("small");
    expect(onSidebarChange).toHaveBeenCalledWith("default");
    expect(contentRadios[0].checked).toBe(true);
    expect(contentRadios.map((radio) => radio.tabIndex)).toEqual([0, -1, -1, -1]);
    expect(sidebarRadios.map((radio) => radio.tabIndex)).toEqual([-1, 0, -1]);

    await act(async () => {
      (container.querySelector('button[aria-label="Reset text sizes"]') as HTMLButtonElement).click();
    });

    expect(onReset).toHaveBeenCalledOnce();
  });
});

function ControlledTextSizeControls({
  onContentChange,
  onReset,
  onSidebarChange,
}: {
  onContentChange: (size: "small" | "default" | "large" | "extra-large") => void;
  onReset: () => void;
  onSidebarChange: (size: "compact" | "default" | "large") => void;
}) {
  const [preferences, setPreferences] = useState<TextSizePreferences>({
    content: "large",
    sidebar: "compact",
  });

  return (
    <TextSizeControls
      labels={labels}
      onContentChange={(content) => {
        setPreferences((current) => ({ ...current, content }));
        onContentChange(content);
      }}
      onReset={() => {
        setPreferences({ content: "default", sidebar: "default" });
        onReset();
      }}
      onSidebarChange={(sidebar) => {
        setPreferences((current) => ({ ...current, sidebar }));
        onSidebarChange(sidebar);
      }}
      preferences={preferences}
    />
  );
}
