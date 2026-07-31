// Agent work status for a profile — derived on the backend from live Kanban
// task/run lifecycle (see kanban_db.profiles_work_status). This is
// deliberately independent of the gateway process probe: a profile can be
// Working while its gateway is stopped, or gateway-Running while Idle.

// `idle`    — read succeeded and the profile genuinely has no live work.
// `unknown` — the read was unavailable/incomplete, so we CANNOT claim idle;
//             any stale Working badge or task link is cleared and a non-link
//             "Unavailable" state is shown instead (AC8). Distinct from idle.
export type WorkStatusKind =
  | "working"
  | "ready"
  | "blocked"
  | "idle"
  | "unknown";

// Backend read-health contract (kanban_db.profiles_work_status):
//  ok      — every board (and the board list) read cleanly; absence == idle.
//  partial — some board failed; observed entries are real but a *missing*
//            profile can no longer be trusted to be idle.
//  error   — total failure; nothing in the map can be trusted.
export type WorkStatusHealth = "ok" | "partial" | "error";

export interface WorkStatusTask {
  board: string;
  id: string;
  title: string;
}

export interface WorkStatusEntry {
  status: Exclude<WorkStatusKind, "idle" | "unknown">;
  task: WorkStatusTask | null;
  counts: { working: number; ready: number; blocked: number };
}

export interface ProfilesWorkStatusResponse {
  checked_at: number;
  status: WorkStatusHealth;
  profiles: Record<string, WorkStatusEntry>;
  boards?: { total: number; read: number; failed: string[] };
}

/**
 * Deep-link into the Kanban board plugin with *explicit board context* and a
 * task to open. The kanban page reads these params on mount, switches to the
 * board, and opens that exact task's detail drawer — never merely board home.
 * Board is always included so the link can't resolve against whatever board
 * happened to be "current".
 */
export function workStatusHref(task: Pick<WorkStatusTask, "board" | "id">): string {
  const params = new URLSearchParams({ board: task.board, task: task.id });
  return `/kanban?${params.toString()}`;
}

export interface WorkStatusFetchOutcome {
  /** The HTTP/network request itself resolved (vs threw/rejected). */
  ok: boolean;
  /** Backend-reported read health. Absent ⇒ treated as `ok` for back-compat. */
  health?: WorkStatusHealth;
  profiles?: Record<string, WorkStatusEntry>;
}

/**
 * The reconciled view the Profiles page renders from. `ok` is the *trust*
 * flag: true only when the latest read was fully healthy. When false, an
 * unseen profile is rendered "unknown" (unavailable) rather than a false idle.
 */
export interface WorkStatusView {
  ok: boolean;
  profiles: Record<string, WorkStatusEntry>;
}

/**
 * Decide how a work-status poll result should update state under
 * latest-request-wins sequencing. The poller stamps every dispatch with a
 * monotonically increasing `reqSeq` and records the newest as `latestSeq`.
 *
 * Invariants:
 *  - **Out-of-order safety**: a superseded response (`reqSeq !== latestSeq`)
 *    is dropped, so a slow earlier request can never restore stale state over
 *    a newer result (poll + visibility refresh can overlap).
 *  - **Truthful trust flag**: a network failure OR a backend `partial`/`error`
 *    read yields `ok:false`, so the UI shows *unknown* (not a false idle) for
 *    profiles it can't confirm — while any Working entries actually observed in
 *    a `partial` read are preserved (they're real, live claims).
 *  - **Recovery**: the next fully-healthy read yields `ok:true`, restoring
 *    normal idle/working/ready/blocked rendering.
 */
export function resolveWorkStatusUpdate(
  reqSeq: number,
  latestSeq: number,
  outcome: WorkStatusFetchOutcome,
): { apply: boolean; view: WorkStatusView } {
  if (reqSeq !== latestSeq) {
    return { apply: false, view: { ok: true, profiles: {} } };
  }
  if (!outcome.ok) {
    // The request itself failed — trust nothing.
    return { apply: true, view: { ok: false, profiles: {} } };
  }
  const trustworthy = (outcome.health ?? "ok") === "ok";
  return {
    apply: true,
    view: { ok: trustworthy, profiles: outcome.profiles ?? {} },
  };
}

/**
 * Resolve what a single profile's work badge should display, given the current
 * reconciled view. This is the line between a *genuine idle* and an *unknown*
 * (unavailable) state:
 *
 *  - When the latest read is NOT trustworthy (`!view.ok` — a network failure or
 *    a backend `partial`/`error` read), EVERY profile renders "unknown" with no
 *    task link, INCLUDING one we last observed Working. On a partial/failed read
 *    we can no longer verify that claim, so a stale Working badge or now-broken
 *    deep link must be dropped immediately (AC8 card contract). This check comes
 *    first so an observed Working entry can never keep its link under `!ok`.
 *  - When the read IS trustworthy, a live Working entry (with a task) shows
 *    Working + its deep link, other entries render verbatim, and *no entry*
 *    means genuinely idle.
 */
export function deriveProfileWorkDisplay(
  view: WorkStatusView,
  name: string,
): { status: WorkStatusKind; task: WorkStatusTask | null } {
  if (!view.ok) {
    return { status: "unknown", task: null };
  }
  const entry = view.profiles[name];
  if (entry?.status === "working" && entry.task) {
    return { status: "working", task: entry.task };
  }
  if (!entry) {
    return { status: "idle", task: null };
  }
  return { status: entry.status, task: entry.task ?? null };
}
