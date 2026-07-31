// Agent work status for a profile — derived on the backend from live Kanban
// task/run lifecycle (see kanban_db.profiles_work_status). This is
// deliberately independent of the gateway process probe: a profile can be
// Working while its gateway is stopped, or gateway-Running while Idle.

export type WorkStatusKind = "working" | "ready" | "blocked" | "idle";

export interface WorkStatusTask {
  board: string;
  id: string;
  title: string;
}

export interface WorkStatusEntry {
  status: Exclude<WorkStatusKind, "idle">;
  task: WorkStatusTask | null;
  counts: { working: number; ready: number; blocked: number };
}

export interface ProfilesWorkStatusResponse {
  checked_at: number;
  profiles: Record<string, WorkStatusEntry>;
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
  ok: boolean;
  profiles?: Record<string, WorkStatusEntry>;
}

/**
 * Decide how a work-status poll result should update state under
 * latest-request-wins sequencing. The poller stamps every dispatch with a
 * monotonically increasing `reqSeq` and records the newest as `latestSeq`.
 *
 * Two invariants this enforces:
 *  - **Out-of-order safety**: a superseded response (`reqSeq !== latestSeq`)
 *    is dropped, so a slow earlier request can never restore stale Working
 *    over a newer result (poll + visibility refresh can overlap).
 *  - **Clear-on-error**: when the *latest* request fails, we clear to empty
 *    (⇒ every profile renders Idle) rather than keeping the last-known map, so
 *    a stale Working badge or a now-broken task deep link can't linger.
 */
export function resolveWorkStatusUpdate(
  reqSeq: number,
  latestSeq: number,
  outcome: WorkStatusFetchOutcome,
): { apply: boolean; profiles: Record<string, WorkStatusEntry> } {
  if (reqSeq !== latestSeq) return { apply: false, profiles: {} };
  if (outcome.ok && outcome.profiles) {
    return { apply: true, profiles: outcome.profiles };
  }
  return { apply: true, profiles: {} };
}
