import { describe, expect, it } from "vitest";
import {
  deriveProfileWorkDisplay,
  resolveWorkStatusUpdate,
  type WorkStatusEntry,
  type WorkStatusView,
} from "./profile-work-status";

const workingEntry: WorkStatusEntry = {
  status: "working",
  task: { board: "default", id: "t_1", title: "x" },
  counts: { working: 1, ready: 0, blocked: 0 },
};

const readyEntry: WorkStatusEntry = {
  status: "ready",
  task: null,
  counts: { working: 0, ready: 1, blocked: 0 },
};

const profiles = { alpha: workingEntry, beta: readyEntry };

// ---------------------------------------------------------------------------
// resolveWorkStatusUpdate — now carries read-health, not just the map.
// ---------------------------------------------------------------------------

describe("resolveWorkStatusUpdate (health-aware)", () => {
  it("applies a fully-ok read as trustworthy", () => {
    expect(
      resolveWorkStatusUpdate(3, 3, { ok: true, health: "ok", profiles }),
    ).toEqual({ apply: true, view: { ok: true, profiles } });
  });

  it("marks a partial read untrustworthy while preserving the observed map", () => {
    expect(
      resolveWorkStatusUpdate(3, 3, { ok: true, health: "partial", profiles }),
    ).toEqual({ apply: true, view: { ok: false, profiles } });
  });

  it("marks a server error read untrustworthy", () => {
    expect(
      resolveWorkStatusUpdate(3, 3, { ok: true, health: "error", profiles: {} }),
    ).toEqual({ apply: true, view: { ok: false, profiles: {} } });
  });

  it("marks a network failure untrustworthy (not a clean empty board)", () => {
    expect(resolveWorkStatusUpdate(4, 4, { ok: false })).toEqual({
      apply: true,
      view: { ok: false, profiles: {} },
    });
  });

  it("drops a superseded (out-of-order) response entirely", () => {
    const r = resolveWorkStatusUpdate(2, 3, { ok: true, health: "ok", profiles });
    expect(r.apply).toBe(false);
  });

  it("ignores a failed *stale* request entirely", () => {
    expect(resolveWorkStatusUpdate(1, 5, { ok: false }).apply).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// deriveProfileWorkDisplay — the crux: unknown must be distinct from idle.
// ---------------------------------------------------------------------------

describe("deriveProfileWorkDisplay", () => {
  const okView: WorkStatusView = { ok: true, profiles };

  it("shows a working profile with its task under an ok read", () => {
    expect(deriveProfileWorkDisplay(okView, "alpha")).toEqual({
      status: "working",
      task: workingEntry.task,
    });
  });

  it("shows ready/blocked entries verbatim under an ok read", () => {
    expect(deriveProfileWorkDisplay(okView, "beta")).toEqual({
      status: "ready",
      task: null,
    });
  });

  it("shows a genuinely idle profile as idle ONLY under an ok read", () => {
    expect(deriveProfileWorkDisplay(okView, "ghost")).toEqual({
      status: "idle",
      task: null,
    });
  });

  it("shows an unseen profile as UNKNOWN (never idle) when the read is untrustworthy", () => {
    const badView: WorkStatusView = { ok: false, profiles };
    // beta had a ready entry, but under a partial/error read we can't trust it
    // either — a higher-precedence card may live on the unreadable board.
    expect(deriveProfileWorkDisplay(badView, "beta")).toEqual({
      status: "unknown",
      task: null,
    });
    // A profile with no entry at all is unknown, decisively NOT idle.
    expect(deriveProfileWorkDisplay(badView, "ghost")).toEqual({
      status: "unknown",
      task: null,
    });
  });

  it("clears even a last-seen Working+task link under an untrustworthy read", () => {
    // Card contract (AC8): on ANY latest read failure — partial OR total —
    // every profile, INCLUDING one we last observed Working, must drop to
    // unknown with NO task link, so a now-unverifiable Working badge/link can't
    // linger. A confirmed-live claim is only trustworthy inside a healthy read.
    const badView: WorkStatusView = { ok: false, profiles };
    expect(deriveProfileWorkDisplay(badView, "alpha")).toEqual({
      status: "unknown",
      task: null,
    });
  });

  it("partial health with a Working entry renders unknown/non-link end-to-end", () => {
    // Drive it through the reducer the poller uses: a backend `partial` read
    // that still carries a Working entry must NOT surface as a link.
    const view = resolveWorkStatusUpdate(1, 1, {
      ok: true,
      health: "partial",
      profiles,
    }).view;
    expect(view.ok).toBe(false);
    expect(deriveProfileWorkDisplay(view, "alpha")).toEqual({
      status: "unknown",
      task: null,
    });
  });

  it("clears a stale link: working-with-no-task never survives as working", () => {
    const malformed: WorkStatusView = {
      ok: false,
      profiles: {
        alpha: { status: "working", task: null, counts: workingEntry.counts },
      },
    };
    expect(deriveProfileWorkDisplay(malformed, "alpha")).toEqual({
      status: "unknown",
      task: null,
    });
  });

  it("recovery: a later ok read restores normal idle/working", () => {
    // Simulate the poll flow: partial then ok.
    const partial = resolveWorkStatusUpdate(1, 1, {
      ok: true,
      health: "partial",
      profiles: {},
    }).view;
    expect(deriveProfileWorkDisplay(partial, "alpha")).toEqual({
      status: "unknown",
      task: null,
    });
    const ok = resolveWorkStatusUpdate(2, 2, {
      ok: true,
      health: "ok",
      profiles,
    }).view;
    expect(deriveProfileWorkDisplay(ok, "alpha")).toEqual({
      status: "working",
      task: workingEntry.task,
    });
    expect(deriveProfileWorkDisplay(ok, "ghost")).toEqual({
      status: "idle",
      task: null,
    });
  });
});
