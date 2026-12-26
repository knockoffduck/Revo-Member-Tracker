#!/usr/bin/env node
// Start the Astro dev server detached and return once it answers HTTP.
// Foreground `bun run dev` never exits, which blocks automated tool calls.
import { closeSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const astroBin = join(root, "node_modules/astro/bin/astro.mjs");
const statePath = join(root, ".astro/dev-server.json");
const logPath = join(root, ".astro/dev.log");
const [command = "start", ...rest] = process.argv.slice(2);

function option(name, fallback) {
  const index = rest.indexOf(`--${name}`);
  if (index === -1) return fallback;
  const value = rest[index + 1];
  if (!value || value.startsWith("--")) throw Error(`Missing value for --${name}`);
  return value;
}

const host = option("host", process.env.HOST || "127.0.0.1");
const port = Number(option("port", process.env.PORT || 4321));
const timeoutMs = Number(option("timeout", 30)) * 1000;
if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error(`Invalid port: ${port}`);
const url = `http://${host}:${port}`;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function readState() {
  try {
    return JSON.parse(readFileSync(statePath, "utf8"));
  } catch {
    return null;
  }
}

function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function signal(pid, name) {
  try {
    process.kill(-pid, name);
  } catch {
    try {
      process.kill(pid, name);
    } catch {}
  }
}

function tailLog() {
  try {
    return readFileSync(logPath, "utf8").trim().split("\n").slice(-20).join("\n");
  } catch {
    return "";
  }
}

async function ready() {
  try {
    const response = await fetch(url + "/robots.txt", {
      headers: { "user-agent": "Mozilla/5.0 dev-readiness-check" },
      redirect: "manual",
      signal: AbortSignal.timeout(2000),
    });
    await response.body?.cancel().catch(() => {});
    return response.status < 500;
  } catch {
    return false;
  }
}

async function start() {
  const existing = readState();
  if (existing && alive(existing.pid)) {
    if (await ready()) {
      console.log(`Astro dev already running at ${existing.url} (pid ${existing.pid})`);
      return;
    }
    throw Error(`Astro dev pid ${existing.pid} is running but ${existing.url} is not ready; run bun run dev:stop`);
  }
  rmSync(statePath, { force: true });
  mkdirSync(dirname(statePath), { recursive: true });
  const fd = openSync(logPath, "w");
  let child;
  try {
    child = spawn(process.execPath, [astroBin, "dev", "--host", host, "--port", String(port)], {
      cwd: root,
      detached: true,
      stdio: ["ignore", fd, fd],
      env: { ...process.env, ASTRO_TELEMETRY_DISABLED: process.env.ASTRO_TELEMETRY_DISABLED ?? "1" },
    });
  } finally {
    closeSync(fd);
  }
  let exitCode = null;
  child.on("exit", (code) => { exitCode = code; });
  child.on("error", (error) => { exitCode = String(error.message); });
  child.unref();
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (exitCode !== null) throw Error(`Dev server exited (${exitCode})\n${tailLog()}`);
    if (await ready()) {
      const state = { pid: child.pid, url, host, port, log: logPath, startedAt: new Date().toISOString() };
      writeFileSync(statePath, JSON.stringify(state, null, 2) + "\n");
      console.log(`Astro dev ready at ${url} (pid ${child.pid})`);
      console.log(`Log: ${logPath}`);
      console.log("Stop: bun run dev:stop");
      return;
    }
    await sleep(250);
  }
  signal(child.pid, "SIGKILL");
  throw Error(`Timed out after ${timeoutMs / 1000}s waiting for ${url}\n${tailLog()}`);
}

async function stop() {
  const state = readState();
  if (!state?.pid) {
    console.log("Dev server is not running.");
    return;
  }
  if (alive(state.pid)) {
    signal(state.pid, "SIGTERM");
    const deadline = Date.now() + 5000;
    while (Date.now() < deadline && alive(state.pid)) await sleep(50);
    if (alive(state.pid)) signal(state.pid, "SIGKILL");
    console.log(`Stopped Astro dev (pid ${state.pid}).`);
  } else {
    console.log(`Dev server pid ${state.pid} was already stopped.`);
  }
  rmSync(statePath, { force: true });
}

try {
  if (command === "start") await start();
  else if (command === "stop") await stop();
  else if (command === "status") {
    const state = readState();
    if (state && alive(state.pid) && (await ready())) console.log(`running ${state.url} (pid ${state.pid})`);
    else {
      console.log("stopped");
      process.exitCode = 1;
    }
  } else {
    throw Error(`Usage: dev-bg.mjs [start|stop|status] [--host H] [--port N] [--timeout S]`);
  }
} catch (error) {
  console.error(error.message ?? error);
  process.exitCode = 1;
}
