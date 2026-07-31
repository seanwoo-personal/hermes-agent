import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  workStatusHref,
  type WorkStatusKind,
  type WorkStatusTask,
} from "@/lib/profile-work-status";

export interface ProfileWorkStatusLabels {
  /** Short context label so the badge reads as independent from Gateway. */
  group: string;
  working: string;
  ready: string;
  blocked: string;
  idle: string;
  /** Shown when the Kanban read was unavailable/incomplete (≠ genuine Idle). */
  unknown: string;
  /** Accessible-name template with {id} {title} {board} tokens. */
  openTask: string;
}

// Tone drives the text colour; the status dot inherits it via `bg-current`.
// A rotated square deliberately contrasts with the Gateway row's round dot so
// the two independent signals never read as one.
const TONE: Record<WorkStatusKind, string> = {
  working: "text-primary",
  ready: "text-warning",
  blocked: "text-destructive",
  idle: "text-muted-foreground",
  // Deliberately dimmer/italic-adjacent muted tone so "unavailable" reads as a
  // non-committal state rather than a confident Idle.
  unknown: "text-muted-foreground/60",
};

export interface ProfileWorkStatusProps {
  status: WorkStatusKind;
  task?: WorkStatusTask | null;
  labels: ProfileWorkStatusLabels;
}

/**
 * Adjacent "agent work" status shown to the right of the Gateway line on a
 * profile card. Renders one of Working / Ready / Blocked / Idle. When Working
 * with a task, the task id is a real keyboard-focusable deep link into the
 * Kanban board+task detail; otherwise no interactive element is rendered.
 */
export function ProfileWorkStatus({ status, task, labels }: ProfileWorkStatusProps) {
  const isWorking = status === "working" && task != null;
  // Malformed/racy data (status "working" with no task) must never read as
  // Working — normalise it down to Idle so no false Working or dead link shows.
  const effective: WorkStatusKind = status === "working" && task == null ? "idle" : status;
  const label = labels[effective];

  const linkAria = isWorking
    ? labels.openTask
        .replace("{id}", task!.id)
        .replace("{title}", task!.title || task!.id)
        .replace("{board}", task!.board)
    : "";

  return (
    <span
      role="group"
      aria-label={`${labels.group}: ${label}`}
      className={cn("flex min-w-0 items-center gap-1.5", TONE[effective])}
    >
      <span
        aria-hidden
        className="h-1.5 w-1.5 shrink-0 rotate-45 bg-current"
      />

      <span className="shrink-0 font-medium">{label}</span>

      {isWorking && (
        <Link
          to={workStatusHref(task!)}
          aria-label={linkAria}
          title={linkAria}
          className={cn(
            "inline-flex min-w-0 items-center gap-1 rounded-sm underline-offset-2",
            "hover:underline focus-visible:underline focus-visible:outline-none",
            "focus-visible:ring-1 focus-visible:ring-ring",
          )}
        >
          {/* Task id always survives a narrow viewport; the longer title is
              secondary and only shown when the card has room. */}
          <span className="max-w-[7rem] truncate font-mono">{task!.id}</span>

          {task!.title && (
            <span className="hidden max-w-[9rem] truncate text-muted-foreground sm:inline">
              {task!.title}
            </span>
          )}

          <ArrowUpRight aria-hidden className="h-3 w-3 shrink-0" />
        </Link>
      )}
    </span>
  );
}
