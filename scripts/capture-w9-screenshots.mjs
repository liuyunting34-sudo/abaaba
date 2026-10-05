import { spawn } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const edge = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const base = process.env.W9_CAPTURE_BASE ?? "http://127.0.0.1:4329";
const token = process.env.W9_CAPTURE_TOKEN;
const output = path.join(root, "docs", "stage9", "evidence");
const profile = path.join(root, "runtime", "w9-screenshot-edge-profile");
const port = 9339;

if (!token) throw new Error("W9_CAPTURE_TOKEN is required");
await mkdir(output, { recursive: true });
await rm(profile, { recursive: true, force: true });
const browser = spawn(edge, [
  "--headless=new",
  "--disable-gpu",
  `--remote-debugging-port=${port}`,
  `--user-data-dir=${profile}`,
  "--no-first-run",
  "--no-default-browser-check",
  "about:blank",
], { stdio: "ignore", windowsHide: true });

async function retry(action, attempts = 30) {
  let lastError;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try { return await action(); } catch (error) { lastError = error; }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw lastError;
}

let socket;
let nextId = 0;
const pending = new Map();

function send(method, params = {}) {
  const id = ++nextId;
  socket.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
}

async function capture(name, url, width, height, mobile = false) {
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
  await send("Page.navigate", { url: `${base}${url}` });
  await new Promise((resolve) => setTimeout(resolve, 550));
  const metrics = await send("Runtime.evaluate", {
    expression: "({width:document.documentElement.scrollWidth,height:document.documentElement.scrollHeight})",
    returnByValue: true,
  });
  const page = metrics.result.value;
  const shot = await send("Page.captureScreenshot", {
    format: "png",
    captureBeyondViewport: true,
    fromSurface: true,
    clip: { x: 0, y: 0, width: Math.max(width, page.width), height: Math.max(height, page.height), scale: 1 },
  });
  await writeFile(path.join(output, name), Buffer.from(shot.data, "base64"));
}

try {
  await retry(() => fetch(`http://127.0.0.1:${port}/json/version`).then((response) => {
    if (!response.ok) throw new Error("Edge debugging endpoint is not ready");
    return response.json();
  }));
  const target = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" }).then((response) => response.json());
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });
  socket.addEventListener("message", (message) => {
    const payload = JSON.parse(message.data);
    if (!payload.id || !pending.has(payload.id)) return;
    const operation = pending.get(payload.id);
    pending.delete(payload.id);
    if (payload.error) operation.reject(new Error(payload.error.message));
    else operation.resolve(payload.result);
  });
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Network.enable");
  const login = await fetch(`${base}/api/session`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: base },
    body: JSON.stringify({ token }),
  });
  if (!login.ok) throw new Error(`login failed: ${login.status}`);
  const [cookiePair] = login.headers.get("set-cookie").split(";", 1);
  const separator = cookiePair.indexOf("=");
  await send("Network.setCookie", {
    name: cookiePair.slice(0, separator),
    value: cookiePair.slice(separator + 1),
    url: base,
  });

  await capture("w9-desktop-home-1440x1000.png", "/home.html", 1440, 1000);
  await capture("w9-desktop-chat-1440x1000.png", "/", 1440, 1000);
  await capture("w9-desktop-library-1440x1000.png", "/library.html", 1440, 1000);
  await capture("w9-mobile-home-390x844.png", "/home.html", 390, 844, true);
  await capture("w9-mobile-chat-390x844.png", "/", 390, 844, true);
  await capture("w9-mobile-library-390x844.png", "/library.html", 390, 844, true);
} finally {
  socket?.close();
  browser.kill();
}
