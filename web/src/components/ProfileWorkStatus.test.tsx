// @vitest-environment jsdom

import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";
import { ProfileWorkStatus, type ProfileWorkStatusLabels } from "./ProfileWorkStatus";
import { workStatusHref } from "@/lib/profile-work-status";

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const labels: ProfileWorkStatusLabels = {
  group: "Agent",
  working: "Working",
  ready: "Ready",
  blocked: "Blocked",
  idle: "Idle",
  unknown: "Unavailable",
  openTask: "Open task {id}: {title} on the {board} board",
};

function render(node: React.ReactNode) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(<MemoryRouter>{node}</MemoryRouter>);
  });
  return container;
}

afterEach(() => {
  document.body.innerHTML = "";
});

describe("workStatusHref", () => {
  it("encodes explicit board + task context for the deep link", () => {
    expect(workStatusHref({ board: "default", id: "t_abc" })).toBe(
      "/kanban?board=default&task=t_abc",
    );
    // Never a bare board-home link; board is always present.
    const href = workStatusHref({ board: "cook ai", id: "t_x/y" });
    expect(href).toContain("board=cook+ai");
    expect(href).toContain("task=t_x%2Fy");
  });
});

describe("ProfileWorkStatus", () => {
  it("renders Working as a keyboard-focusable deep link to the exact task", () => {
    const c = render(
      <ProfileWorkStatus
        status="working"
        task={{ board: "default", id: "t_abc", title: "Ship the thing" }}
        labels={labels}
      />,
    );
    const link = c.querySelector("a")!;
    expect(link).toBeTruthy();
    // Real anchor => native keyboard focus + Enter activation (AC9).
    expect(link.getAttribute("href")).toBe("/kanban?board=default&task=t_abc");
    expect(link.getAttribute("aria-label")).toBe(
      "Open task t_abc: Ship the thing on the default board",
    );
    // Task id is always present; title is secondary.
    expect(c.textContent).toContain("t_abc");
    expect(c.textContent).toContain("Ship the thing");
    // Group is labelled independently so it doesn't read as the gateway.
    expect(c.querySelector('[role="group"]')?.getAttribute("aria-label")).toBe(
      "Agent: Working",
    );
  });

  it("shows the id even when the task has no title, without breaking the link", () => {
    const c = render(
      <ProfileWorkStatus
        status="working"
        task={{ board: "beta", id: "t_zzz", title: "" }}
        labels={labels}
      />,
    );
    const link = c.querySelector("a")!;
    expect(link.getAttribute("href")).toBe("/kanban?board=beta&task=t_zzz");
    expect(link.getAttribute("aria-label")).toBe(
      "Open task t_zzz: t_zzz on the beta board",
    );
    expect(c.textContent).toContain("t_zzz");
  });

  it("renders Ready/Blocked/Idle/Unknown as non-interactive status with no link", () => {
    for (const status of ["ready", "blocked", "idle", "unknown"] as const) {
      const c = render(<ProfileWorkStatus status={status} task={null} labels={labels} />);
      expect(c.querySelector("a")).toBeNull();
      expect(c.textContent).toContain(labels[status]);
      document.body.innerHTML = "";
    }
  });

  it("renders the unknown/unavailable state distinctly from a genuine Idle", () => {
    const c = render(<ProfileWorkStatus status="unknown" task={null} labels={labels} />);
    expect(c.querySelector("a")).toBeNull();
    // "Unavailable" must NOT read as the confident "Idle".
    expect(c.textContent).toContain("Unavailable");
    expect(c.textContent).not.toContain("Idle");
    expect(c.querySelector('[role="group"]')?.getAttribute("aria-label")).toBe(
      "Agent: Unavailable",
    );
  });

  it("normalizes working-with-no-task to Idle (never a false Working or dead link)", () => {
    const c = render(<ProfileWorkStatus status="working" task={null} labels={labels} />);
    expect(c.querySelector("a")).toBeNull();
    // Malformed/racy data must not display Working.
    expect(c.textContent).toContain("Idle");
    expect(c.textContent).not.toContain("Working");
    expect(c.querySelector('[role="group"]')?.getAttribute("aria-label")).toBe(
      "Agent: Idle",
    );
  });
});
