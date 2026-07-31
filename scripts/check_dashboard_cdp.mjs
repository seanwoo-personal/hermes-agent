#!/usr/bin/env node

import { spawn } from "node:child_process";
import { mkdtemp, writeFile } from "node:fs/promises";
import net from "node:net";
import os from "node:os";
import path from "node:path";

function parseArgs(argv) {
  const values = {};
  for (let i = 0; i < argv.length; i += 2) {
    const key = argv[i];
    const value = argv[i + 1];
    if (!key?.startsWith("--") || value === undefined) {
      throw new Error(`Expected --name value pairs, received ${key ?? "<end>"}`);
    }
    values[key.slice(2)] = value;
  }
  for (const required of ["url", "task", "title", "status", "assignee", "output"]) {
    if (!values[required]) throw new Error(`Missing --${required}`);
  }
  values.width = Number(values.width ?? "1440");
  values.height = Number(values.height ?? "900");
  if (!Number.isInteger(values.width) || !Number.isInteger(values.height)) {
    throw new Error("--width and --height must be integers");
  }
  return values;
}

async function reservePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  return port;
}

async function waitForTarget(port) {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/list`);
      const targets = await response.json();
      const page = targets.find((target) => target.type === "page");
      if (page?.webSocketDebuggerUrl) return page;
    } catch {
      // Chrome is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error("Timed out waiting for Chrome CDP target");
}

function connect(wsUrl) {
  const ws = new WebSocket(wsUrl);
  const pending = new Map();
  const events = [];
  let nextId = 1;

  ws.addEventListener("message", (message) => {
    const payload = JSON.parse(String(message.data));
    if (payload.id) {
      const waiter = pending.get(payload.id);
      pending.delete(payload.id);
      if (payload.error) waiter?.reject(new Error(payload.error.message));
      else waiter?.resolve(payload.result);
      return;
    }
    events.push(payload);
  });

  const ready = new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true });
    ws.addEventListener("error", reject, { once: true });
  });

  return {
    events,
    ready,
    close: () => ws.close(),
    send(method, params = {}) {
      const id = nextId++;
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        ws.send(JSON.stringify({ id, method, params }));
      });
    },
  };
}

const args = parseArgs(process.argv.slice(2));
const chromePath = process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const port = await reservePort();
const profile = await mkdtemp(path.join(os.tmpdir(), "hermes-cdp-clean-"));
const chrome = spawn(
  chromePath,
  [
    "--headless=new",
    "--disable-gpu",
    "--no-first-run",
    "--no-default-browser-check",
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profile}`,
    "about:blank",
  ],
  { stdio: ["ignore", "ignore", "pipe"] },
);
let stderr = "";
chrome.stderr.on("data", (chunk) => {
  stderr += chunk.toString();
});

let client;
try {
  const target = await waitForTarget(port);
  client = connect(target.webSocketDebuggerUrl);
  await client.ready;
  await client.send("Page.enable");
  await client.send("Runtime.enable");
  await client.send("Log.enable");
  await client.send("Console.enable");
  await client.send("Emulation.setDeviceMetricsOverride", {
    width: args.width,
    height: args.height,
    deviceScaleFactor: 1,
    mobile: args.width <= 600,
  });
  await client.send("Page.navigate", { url: args.url });
  await new Promise((resolve) => setTimeout(resolve, 6_000));

  const expression = `(() => {
    const dialog = document.querySelector('[role="dialog"]');
    const text = dialog?.textContent || '';
    const root = document.documentElement;
    return {
      pathname: location.pathname,
      taskPresent: text.includes(${JSON.stringify(args.task)}),
      titlePresent: text.includes(${JSON.stringify(args.title)}),
      statusPresent: text.includes(${JSON.stringify(args.status)}),
      assigneePresent: text.includes(${JSON.stringify(args.assignee)}),
      role: dialog?.getAttribute('role') || null,
      ariaModal: dialog?.getAttribute('aria-modal') || null,
      ariaLabelledby: dialog?.getAttribute('aria-labelledby') || null,
      viewportWidth: window.innerWidth,
      documentClientWidth: root.clientWidth,
      documentScrollWidth: root.scrollWidth,
      horizontalOverflow: Math.max(0, root.scrollWidth - root.clientWidth),
      drawerClientWidth: dialog?.clientWidth || null,
      drawerScrollWidth: dialog?.scrollWidth || null,
    };
  })()`;
  const evaluation = await client.send("Runtime.evaluate", {
    expression,
    returnByValue: true,
  });
  const consoleErrors = client.events.filter(
    (event) => event.method === "Console.messageAdded" && event.params?.message?.level === "error",
  );
  const logErrors = client.events.filter(
    (event) => event.method === "Log.entryAdded" && event.params?.entry?.level === "error",
  );
  const runtimeExceptions = client.events.filter(
    (event) => event.method === "Runtime.exceptionThrown",
  );
  const report = {
    schema_version: 1,
    url: args.url,
    viewport: { width: args.width, height: args.height },
    expected: {
      task: args.task,
      title: args.title,
      status: args.status,
      assignee: args.assignee,
    },
    dom: evaluation.result.value,
    counts: {
      console_errors: consoleErrors.length,
      log_errors: logErrors.length,
      runtime_exceptions: runtimeExceptions.length,
    },
    console_errors: consoleErrors,
    log_errors: logErrors,
    runtime_exceptions: runtimeExceptions,
  };
  await writeFile(args.output, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  process.stdout.write(`${JSON.stringify(report)}\n`);

  const dom = report.dom;
  const requiredDom =
    dom.taskPresent &&
    dom.titlePresent &&
    dom.statusPresent &&
    dom.assigneePresent &&
    dom.role === "dialog" &&
    dom.ariaModal === "true" &&
    dom.horizontalOverflow === 0;
  if (!requiredDom || consoleErrors.length || logErrors.length || runtimeExceptions.length) {
    process.exitCode = 1;
  }
} finally {
  client?.close();
  chrome.kill("SIGTERM");
  await new Promise((resolve) => chrome.once("exit", resolve));
  if (stderr && process.exitCode) process.stderr.write(stderr);
}
