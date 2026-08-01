// @vitest-environment jsdom
/**
 * Behavioural regression for the Kanban plugin's deep-link board fallback.
 *
 * A profile card can deep-link to ``/kanban?board=<slug>&task=<id>``. When the
 * linked board no longer exists (deleted in the CLI, or an invalid/mismatched
 * slug) the plugin falls back to the default board — and MUST drop the linked
 * task at the same time, or a same-id task would open on the WRONG board.
 *
 * This does NOT read the bundle as source text. It dynamically ``import()``s
 * the shipped bundle (running the real IIFE, which registers its component via
 * the plugin SDK), mounts the registered component through a minimal SDK
 * harness, and drives the real fallback path — asserting on observable
 * behaviour (which board is persisted, which task the component actually
 * requests from the backend).
 */
import path from "node:path";
import { pathToFileURL } from "node:url";

import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it } from "vitest";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const BUNDLE = path.resolve(
  __dirname,
  "../plugins/kanban/dashboard/dist/index.js",
);

const LS_BOARD_KEY = "hermes.kanban.selectedBoard";

let KanbanPage: React.ComponentType;
let fetchCalls: string[] = [];
let fetchImpl: (url: string) => Promise<unknown> = () => Promise.resolve({});

const passthrough = (tag: string) =>
  function Stub(props: { children?: React.ReactNode }) {
    return React.createElement(tag, {}, props?.children);
  };

const SDK = {
  React,
  components: {
    Card: passthrough("div"),
    CardContent: passthrough("div"),
    Badge: passthrough("span"),
    Button: passthrough("button"),
    Input: passthrough("input"),
    Label: passthrough("label"),
    Select: passthrough("div"),
    SelectOption: passthrough("option"),
    Checkbox: passthrough("input"),
  },
  hooks: {
    useState: React.useState,
    useEffect: React.useEffect,
    useCallback: React.useCallback,
    useMemo: React.useMemo,
    useRef: React.useRef,
  },
  utils: { cn: (...a: unknown[]) => a.filter(Boolean).join(" "), timeAgo: () => "" },
  useI18n: () => ({ t: { kanban: null }, locale: "en" }),
  fetchJSON: (url: string) => {
    fetchCalls.push(url);

    return fetchImpl(url);
  },
  authedFetch: async () => ({ ok: true, json: async () => ({}), text: async () => "" }),
  buildWsUrl: async () => "ws://localhost/ws",
};

class FakeWebSocket {
  addEventListener() {}
  removeEventListener() {}
  close() {}
  send() {}
}

// GET /tasks/{id} returns a *nested* envelope ({task, comments, events,
// attachments, links, child_results, runs}) — see plugin_api.get_task. The
// mounted TaskDetail reads props.data.task.status et al., so the fixture must
// mirror that shape (and carry a full task row) or the real component throws.
function taskDetail(url: string): unknown {
  const id = /\/tasks\/([^/?]+)/.exec(url)?.[1] ?? "t_x";

  const task = {
    id,
    title: `Task ${id}`,
    body: "",
    assignee: "worker",
    status: "running", // must be a valid COLUMN_DOT key
    priority: 0,
    created_by: "tester",
    created_at: 0,
    started_at: 0,
    completed_at: null,
    workspace_kind: "scratch",
    workspace_path: null,
    branch_name: null,
    project_id: null,
    tenant: null,
    result: null,
    latest_summary: null,
    current_run_id: null,
    skills: [],
    model_override: null,
    goal_mode: 0,
    goal_max_turns: null,
    session_id: null,
    block_kind: null,
    block_recurrences: 0,
    consecutive_failures: 0,
    worker_pid: null,
    last_heartbeat_at: null,
    max_runtime_seconds: null,
    last_failure_error: null,
    max_retries: null,
    workflow_template_id: null,
    current_step_key: null,
    claim_lock: null,
    claim_expires: null,
    age: "0s",
    diagnostics: [],
  };

  return {
    task,
    comments: [],
    events: [],
    attachments: [],
    links: { parents: [], children: [] },
    child_results: [],
    runs: [],
  };
}

function boardFetch(boards: Array<{ slug: string }>) {
  return (url: string): Promise<unknown> => {
    if (url.includes("/config")) {return Promise.resolve({ render_markdown: true });}

    if (url.includes("/boards")) {return Promise.resolve({ boards, current: "default" });}

    if (url.includes("/board"))
      {return Promise.resolve({ columns: [], tenants: [], assignees: [], latest_event_id: 0 });}

    if (url.includes("/home-channels")) {return Promise.resolve({ home_channels: [] });}

    if (/\/tasks\//.test(url)) {return Promise.resolve(taskDetail(url));}

    return Promise.resolve({});
  };
}

async function mount(): Promise<Root> {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(React.createElement(KanbanPage));
  });

  // Flush the mount effects + the config/boards/board fetch chains + any
  // TaskDrawer mount that follows a board-data load.
  for (let i = 0; i < 6; i++) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });
  }

  return root;
}

beforeAll(async () => {
  const w = window as unknown as Record<string, unknown>;
  w.__HERMES_SESSION_TOKEN__ = "test";
  w.WebSocket = FakeWebSocket;
  w.__HERMES_PLUGIN_SDK__ = SDK;
  const registry: Record<string, React.ComponentType> = {};
  w.__HERMES_PLUGINS__ = {
    register: (name: string, comp: React.ComponentType) => {
      registry[name] = comp;
    },
  };
  // Execute the shipped bundle (registers the component). Not read as text.
  await import(/* @vite-ignore */ pathToFileURL(BUNDLE).href);
  KanbanPage = registry.kanban;
});

afterEach(() => {
  document.body.innerHTML = "";
  window.localStorage.clear();
});

describe("kanban deep-link board fallback (real component)", () => {
  it("registers the component from the shipped bundle", () => {
    expect(typeof KanbanPage).toBe("function");
  });

  it("adopts the backend current board for a fresh browser", async () => {
    window.history.replaceState({}, "", "/kanban");
    window.localStorage.clear();
    fetchCalls = [];

    fetchImpl = (url: string): Promise<unknown> => {
      if (url.includes("/config")) {return Promise.resolve({ render_markdown: true });}

      if (url.includes("/boards")) {
        return Promise.resolve({
          boards: [{ slug: "default" }, { slug: "agent-system" }],
          current: "agent-system",
        });
      }

      if (url.includes("/board")) {
        return Promise.resolve({ columns: [], tenants: [], assignees: [], latest_event_id: 0 });
      }

      if (url.includes("/home-channels")) {return Promise.resolve({ home_channels: [] });}

      return Promise.resolve({});
    };

    const root = await mount();

    expect(window.localStorage.getItem(LS_BOARD_KEY)).toBeNull();
    expect(fetchCalls.some((url) => url.includes("/board?board=agent-system"))).toBe(true);

    await act(async () => {
      root.unmount();
    });
  });

  it("drops the linked task when the linked board is unknown (no wrong-board open)", async () => {
    window.history.replaceState({}, "", "/kanban?board=ghostboard&task=t_orphan");
    window.localStorage.clear();
    fetchCalls = [];
    fetchImpl = boardFetch([{ slug: "default" }, { slug: "cookai" }]); // no ghostboard

    const root = await mount();

    // Fell back to the default board...
    expect(window.localStorage.getItem(LS_BOARD_KEY)).toBe("default");

    // ...and the orphan task was NEVER requested against the fallback board.
    const orphanOnDefault = fetchCalls.filter(
      (u) => u.includes("/tasks/t_orphan") && u.includes("board=default"),
    );

    expect(orphanOnDefault).toEqual([]);

    await act(async () => {
      root.unmount();
    });
  });

  it("keeps the linked task on the linked board when it exists", async () => {
    window.history.replaceState({}, "", "/kanban?board=cookai&task=t_keep");
    window.localStorage.clear();
    fetchCalls = [];
    fetchImpl = boardFetch([{ slug: "default" }, { slug: "cookai" }]);

    const root = await mount();

    expect(window.localStorage.getItem(LS_BOARD_KEY)).toBe("cookai");

    // The task IS opened, and only against its own (correct) board.
    const keepOnCookai = fetchCalls.filter(
      (u) => u.includes("/tasks/t_keep") && u.includes("board=cookai"),
    );

    expect(keepOnCookai.length).toBeGreaterThan(0);

    const keepOnDefault = fetchCalls.filter(
      (u) => u.includes("/tasks/t_keep") && u.includes("board=default"),
    );

    expect(keepOnDefault).toEqual([]);

    await act(async () => {
      root.unmount();
    });
  });

  it("opens a blocked linked task without waiting for the full board payload", async () => {
    window.history.replaceState(
      {},
      "",
      "/kanban?board=agent-system&task=t_blocked",
    );
    window.localStorage.clear();
    fetchCalls = [];

    fetchImpl = (url: string): Promise<unknown> => {
      if (url.includes("/config")) {
        return Promise.resolve({ render_markdown: true });
      }

      if (url.includes("/boards")) {
        return Promise.resolve({
          boards: [{ slug: "default" }, { slug: "agent-system" }],
          current: "default",
        });
      }

      if (url.includes("/board")) {
        return new Promise(() => {});
      }

      if (url.includes("/home-channels")) {
        return Promise.resolve({ home_channels: [] });
      }

      if (/\/tasks\//.test(url)) {
        const detail = taskDetail(url) as { task: { status: string } };

        detail.task.status = "blocked";

        return Promise.resolve(detail);
      }

      return Promise.resolve({});
    };

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => {
      root.render(React.createElement(KanbanPage));
    });

    for (let i = 0; i < 3; i++) {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 10));
      });
    }

    expect(fetchCalls).toContain(
      "/api/plugins/kanban/tasks/t_blocked?board=agent-system",
    );
    expect(container.textContent).toContain("t_blocked");
    expect(container.textContent).toContain("Task t_blocked");
    expect(container.textContent).toContain("blocked");
    expect(container.textContent).toContain("worker");

    await act(async () => {
      root.unmount();
    });
  });
});
