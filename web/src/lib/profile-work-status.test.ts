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
  it("applies the latest healthy result as a trustworthy view", () => {
    expect(
      resolveWorkStatusUpdate(3, 3, { ok: true, health: "ok", profiles: working }),
    ).toEqual({ apply: true, view: { ok: true, profiles: working } });
  });

  it("drops a superseded (out-of-order) response so stale state can't return", () => {
    // reqSeq 2 resolves after reqSeq 3 was dispatched — must not apply.
    expect(
      resolveWorkStatusUpdate(2, 3, { ok: true, health: "ok", profiles: working })
        .apply,
    ).toBe(false);
  });

  it("marks the view untrustworthy when the latest request fails", () => {
    expect(resolveWorkStatusUpdate(4, 4, { ok: false })).toEqual({
      apply: true,
      view: { ok: false, profiles: {} },
    });
  });

  it("ignores a failed *stale* request entirely", () => {
    expect(resolveWorkStatusUpdate(1, 5, { ok: false }).apply).toBe(false);
  });

  it("treats a success with no profiles payload as an empty trustworthy view", () => {
    expect(resolveWorkStatusUpdate(7, 7, { ok: true, health: "ok" })).toEqual({
      apply: true,
      view: { ok: true, profiles: {} },
    });
  });

  it("keeps observed entries but marks untrustworthy on a partial read", () => {
    expect(
      resolveWorkStatusUpdate(8, 8, {
        ok: true,
        health: "partial",
        profiles: working,
      }),
    ).toEqual({ apply: true, view: { ok: false, profiles: working } });
  });
});
