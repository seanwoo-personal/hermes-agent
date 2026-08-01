import { spawn } from "node:child_process";
import { access, mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer as createHttpServer, type ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { resolve } from "node:path";

import { createServer, type ViteDevServer } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const ROOT = resolve(import.meta.dirname, "..");
const TASK_ID = "t_blocked_mobile";
const TASK_TITLE = `Blocked task ${"unbroken-title-segment-".repeat(12)}`;

interface BrowserContract {
  assignee: string;
  documentClientWidth: number;
  documentScrollWidth: number;
  drawerBodyOverflowX: string;
  drawerBodyOverflowY: string;
  drawerClientWidth: number;
  drawerOverflowX: string;
  drawerScrollWidth: number;
  fieldsVisible: boolean;
  status: string;
  taskId: string;
  title: string;
  viewportWidth: number;
}

let server: ViteDevServer;
let origin: string;

function json(response: ServerResponse, body: unknown) {
  response.setHeader("content-type", "application/json");
  response.end(JSON.stringify(body));
}

function taskDetail() {
  return {
    task: {
      id: TASK_ID,
      title: TASK_TITLE,
      body: `Long body ${"unbroken-body-segment-".repeat(20)}`,
      assignee: "sq2_builder",
      status: "blocked",
      priority: 2,
      created_by: "browser-test",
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
      block_kind: "needs_input",
      block_recurrences: 1,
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
    },
    comments: [],
    events: [],
    attachments: [],
    links: { parents: [], children: [] },
    child_results: [],
    runs: [],
  };
}

const browserProbe = String.raw`
  (() => {
    const visible = (element) => {
      if (!element) return false;
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return rect.width > 0 && rect.height > 0 && rect.left >= 0 &&
        rect.right <= innerWidth && style.visibility !== "hidden" &&
        style.display !== "none";
    };
    const inspect = () => {
      const drawer = document.querySelector(".hermes-kanban-drawer");
      const body = document.querySelector(".hermes-kanban-drawer-body");
      const taskId = document.querySelector(".hermes-kanban-drawer-head span");
      const title = document.querySelector(".hermes-kanban-drawer-title-text");
      const rows = Array.from(document.querySelectorAll(".hermes-kanban-meta-row"));
      const meta = Object.fromEntries(rows.map((row) => [
        row.querySelector(".hermes-kanban-meta-label")?.textContent?.trim() || "",
        row.querySelector(".hermes-kanban-meta-value")?.textContent?.trim() || "",
      ]));
      if (!drawer || !body || !taskId || !title || meta.Status !== "blocked") return false;
      const contract = {
        taskId: taskId.textContent?.trim(),
        title: title.textContent?.trim(),
        status: meta.Status,
        assignee: meta.Assignee,
        viewportWidth: innerWidth,
        documentClientWidth: document.documentElement.clientWidth,
        documentScrollWidth: document.documentElement.scrollWidth,
        drawerClientWidth: drawer.clientWidth,
        drawerScrollWidth: drawer.scrollWidth,
        drawerOverflowX: getComputedStyle(drawer).overflowX,
        drawerBodyOverflowX: getComputedStyle(body).overflowX,
        drawerBodyOverflowY: getComputedStyle(body).overflowY,
        fieldsVisible: [taskId, title, ...rows.filter((row) =>
          ["Status", "Assignee"].includes(
            row.querySelector(".hermes-kanban-meta-label")?.textContent?.trim() || "",
          ),
        )].every(visible),
      };
      return contract;
    };
    return inspect();
  })();
`;

async function unusedPort(): Promise<number> {
  const probe = createHttpServer();
  await new Promise<void>((resolveListen, reject) => {
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", resolveListen);
  });
  const address = probe.address();

  if (!address || typeof address === "string") {throw new Error("port probe failed");}
  await new Promise<void>((resolveClose, reject) =>
    probe.close((error) => (error ? reject(error) : resolveClose())),
  );

  return address.port;
}

async function chromeExecutable(): Promise<string> {
  const candidates = [
    process.env.CHROME_PATH,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  ].filter((candidate): candidate is string => Boolean(candidate));

  for (const candidate of candidates) {
    try {
      await access(candidate);

      return candidate;
    } catch {
      // Try the next platform path.
    }
  }

  throw new Error("Chrome/Chromium is required for the Kanban browser contract test");
}

beforeAll(async () => {
  server = await createServer({
    root: resolve(ROOT, "web"),
    logLevel: "silent",
    server: { host: "127.0.0.1", port: 0, strictPort: false },
    plugins: [
      {
        name: "kanban-mobile-browser-contract",
        configureServer(vite) {
          vite.middlewares.use((request, response, next) => {
            const url = new URL(request.url ?? "/", "http://browser.test");

            if (url.pathname === "/api/dashboard/plugins") {
              json(response, [
                {
                  name: "kanban",
                  label: "Kanban",
                  description: "Browser contract fixture",
                  icon: "columns",
                  version: "test",
                  tab: { path: "/kanban", position: "end" },
                  entry: "index.js",
                  css: "style.css",
                  has_api: true,
                  source: "test",
                },
              ]);

              return;
            }

            if (url.pathname === "/api/auth/me") {
              json(response, {
                user_id: "browser-contract-user",
                email: "",
                display_name: "",
                provider: "test",
              });

              return;
            }

            if (url.pathname === "/api/auth/providers") {
              json(response, []);

              return;
            }

            if (url.pathname === "/api/plugins/kanban/config") {
              json(response, { render_markdown: true });

              return;
            }

            if (url.pathname === "/api/plugins/kanban/boards") {
              json(response, {
                boards: [{ slug: "default" }, { slug: "agent-system" }],
                current: "default",
              });

              return;
            }

            if (url.pathname === "/api/plugins/kanban/board") {
              json(response, {
                columns: [],
                tenants: [],
                assignees: [],
                latest_event_id: 0,
              });

              return;
            }

            if (url.pathname === `/api/plugins/kanban/tasks/${TASK_ID}`) {
              json(response, taskDetail());

              return;
            }

            if (url.pathname === "/api/plugins/kanban/home-channels") {
              json(response, { home_channels: [] });

              return;
            }

            if (url.pathname.startsWith("/api/")) {
              json(response, {});

              return;
            }

            if (url.pathname.startsWith("/dashboard-plugins/kanban/")) {
              // Serve the shipped assets to Chrome as opaque HTTP bytes. Assertions are
              // exclusively against the browser's rendered DOM and computed layout.
              const asset = url.pathname.endsWith("style.css") ? "style.css" : "index.js";
              readFile(resolve(ROOT, "plugins/kanban/dashboard/dist", asset))
                .then((content) => {
                  response.setHeader(
                    "content-type",
                    asset.endsWith(".css") ? "text/css" : "text/javascript",
                  );
                  response.end(content);
                })
                .catch(next);

              return;
            }

            next();
          });
        },
      },
    ],
  });
  await server.listen();
  const address = server.httpServer?.address();

  if (!address || typeof address === "string") {throw new Error("Vite did not bind a TCP port");}
  origin = `http://127.0.0.1:${address.port}`;
}, 30_000);

afterAll(async () => {
  await server?.close();
});

describe("Kanban task drawer mobile containment", () => {
  it("renders the exact blocked task without horizontal overflow at 360px", async () => {
    const chrome = await chromeExecutable();
    const profile = await mkdtemp(resolve(tmpdir(), "hermes-kanban-browser-"));
    const debuggingPort = await unusedPort();
    const url = `${origin}/kanban?board=agent-system&task=${TASK_ID}`;

    const child = spawn(
      chrome,
      [
        "--headless=new",
        "--no-sandbox",
        "--disable-gpu",
        `--user-data-dir=${profile}`,
        `--remote-debugging-port=${debuggingPort}`,
        "about:blank",
      ],
      { stdio: "ignore" },
    );

    try {
      let target: { webSocketDebuggerUrl: string } | undefined;

      for (let attempt = 0; attempt < 100; attempt++) {
        try {
          const response = await fetch(`http://127.0.0.1:${debuggingPort}/json/list`);

          const targets = (await response.json()) as Array<{
            type: string;
            webSocketDebuggerUrl: string;
          }>;

          target = targets.find((candidate) => candidate.type === "page");

          if (target) {break;}
        } catch {
          // Chrome is still starting.
        }

        await new Promise((resolveWait) => setTimeout(resolveWait, 50));
      }

      if (!target) {throw new Error("Chrome DevTools target did not become ready");}

      const socket = new WebSocket(target.webSocketDebuggerUrl);

      const pending = new Map<
        number,
        { resolve: (value: any) => void; reject: (reason: Error) => void }
      >();

      const consoleErrors: string[] = [];
      const exceptions: string[] = [];
      let callId = 0;
      await new Promise<void>((resolveOpen, reject) => {
        socket.addEventListener("open", () => resolveOpen(), { once: true });
        socket.addEventListener("error", () => reject(new Error("DevTools WebSocket failed")), {
          once: true,
        });
      });
      socket.addEventListener("message", (event) => {
        const message = JSON.parse(String(event.data)) as {
          id?: number;
          error?: unknown;
          method?: string;
          params?: any;
          result?: any;
        };

        if (message.method === "Runtime.consoleAPICalled" && message.params?.type === "error") {
          consoleErrors.push(
            message.params.args
              .map((argument: any) => argument.value ?? argument.description ?? "")
              .join(" "),
          );
        }

        if (message.method === "Runtime.exceptionThrown") {
          exceptions.push(
            message.params?.exceptionDetails?.exception?.description ??
              message.params?.exceptionDetails?.text ??
              "exception",
          );
        }

        if (!message.id) {return;}
        const waiter = pending.get(message.id);

        if (!waiter) {return;}
        pending.delete(message.id);

        if (message.error) {waiter.reject(new Error(JSON.stringify(message.error)));}
        else {waiter.resolve(message.result);}
      });

      const call = (method: string, params: Record<string, unknown> = {}) =>
        new Promise<any>((resolveCall, reject) => {
          const id = ++callId;
          pending.set(id, { resolve: resolveCall, reject });
          socket.send(JSON.stringify({ id, method, params }));
        });

      await call("Runtime.enable");
      await call("Page.enable");
      await call("Emulation.setDeviceMetricsOverride", {
        width: 360,
        height: 800,
        deviceScaleFactor: 1,
        mobile: true,
      });
      await call("Page.addScriptToEvaluateOnNewDocument", {
        source: "window.__HERMES_SESSION_TOKEN__ = 'browser-contract-test';",
      });
      await call("Page.navigate", { url });

      let contract: BrowserContract | false = false;

      for (let attempt = 0; attempt < 120; attempt++) {
        const evaluation = await call("Runtime.evaluate", {
          expression: browserProbe,
          returnByValue: true,
        });

        contract = evaluation.result.value as BrowserContract | false;

        if (contract) {break;}
        await new Promise((resolveWait) => setTimeout(resolveWait, 50));
      }

      if (!contract) {
        const diagnostic = await call("Runtime.evaluate", {
          expression:
            "({href: location.href, text: document.body?.innerText?.slice(0, 1000), html: document.body?.innerHTML?.slice(0, 1000), overlay: document.querySelector('vite-error-overlay')?.shadowRoot?.textContent?.slice(0, 2000)})",
          returnByValue: true,
        });

        throw new Error(
          `browser probe did not observe the exact blocked-task drawer: ${JSON.stringify({
            ...diagnostic.result.value,
            consoleErrors,
            exceptions,
          })}`,
        );
      }

      socket.close();

      expect(contract).toMatchObject({
        taskId: TASK_ID,
        title: TASK_TITLE,
        status: "blocked",
        assignee: "sq2_builder",
        viewportWidth: 360,
        fieldsVisible: true,
        drawerOverflowX: "hidden",
        drawerBodyOverflowX: "hidden",
        drawerBodyOverflowY: "auto",
      });
      expect(contract.documentScrollWidth).toBe(contract.documentClientWidth);
      expect(contract.drawerScrollWidth).toBe(contract.drawerClientWidth);
      expect(consoleErrors).toEqual([]);
      expect(exceptions).toEqual([]);
    } finally {
      if (child.exitCode === null) {
        child.kill("SIGTERM");
        await new Promise<void>((resolveExit) => child.once("exit", () => resolveExit()));
      }

      await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  }, 45_000);
});