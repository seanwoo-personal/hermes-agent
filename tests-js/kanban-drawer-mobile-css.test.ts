import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

const css = readFileSync(
  resolve(import.meta.dirname, "../plugins/kanban/dashboard/dist/style.css"),
  "utf8",
);

function rule(selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = css.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`));
  expect(match, `missing CSS rule ${selector}`).not.toBeNull();

  return match?.[1] ?? "";
}

describe("Kanban task drawer mobile containment", () => {
  it("contains long task metadata and prose inside a narrow viewport", () => {
    expect(rule(".hermes-kanban-drawer")).toMatch(/max-width:\s*100vw/);
    expect(rule(".hermes-kanban-drawer-body")).toMatch(/overflow-x:\s*hidden/);
    expect(rule(".hermes-kanban-drawer-title-text")).toMatch(/overflow-wrap:\s*anywhere/);
    expect(rule(".hermes-kanban-meta-value")).toMatch(/min-width:\s*0/);
    expect(rule(".hermes-kanban-md")).toMatch(/overflow-wrap:\s*anywhere/);
  });
});
