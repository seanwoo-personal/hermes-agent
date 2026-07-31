import { describe, expect, it } from "vitest";
import {
  resolveWorkStatusUpdate,
  workStatusHref,
  type WorkStatusEntry,
} from "./profile-work-status";

const working: Record<string, WorkStatusEntry> = {
  alpha: {
    status: "working",
    task: { board: "default", id: "t_1", title: "x" },
    counts: { working: 1, ready: 0, blocked: 0 },
  },
};

describe("workStatusHref", () => {
  it("always carries explicit board + task", () => {
    expect(workStatusHref({ board: "default", id: "t_1" })).toBe(
      "/kanban?board=default&task=t_1",
    );
  });
});

describe("resolveWorkStatusUpdate", () => {
  it("applies the latest successful result", () => {
    expect(resolveWorkStatusUpdate(3, 3, { ok: true, profiles: working })).toEqual({
      apply: true,
      profiles: working,
    });
  });

  it("drops a superseded (out-of-order) response so stale Working can't return", () => {
    // reqSeq 2 resolves after reqSeq 3 was dispatched — must not apply.
    expect(resolveWorkStatusUpdate(2, 3, { ok: true, profiles: working })).toEqual({
      apply: false,
      profiles: {},
    });
  });

  it("clears to Idle when the latest request fails (no lingering Working/link)", () => {
    expect(resolveWorkStatusUpdate(4, 4, { ok: false })).toEqual({
      apply: true,
      profiles: {},
    });
  });

  it("ignores a failed *stale* request entirely", () => {
    expect(resolveWorkStatusUpdate(1, 5, { ok: false })).toEqual({
      apply: false,
      profiles: {},
    });
  });

  it("treats a success with no profiles payload as a clear", () => {
    expect(resolveWorkStatusUpdate(7, 7, { ok: true })).toEqual({
      apply: true,
      profiles: {},
    });
  });
});
