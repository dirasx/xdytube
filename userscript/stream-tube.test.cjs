const assert = require("node:assert/strict");
const fs = require("node:fs");
const { test } = require("node:test");
const vm = require("node:vm");

const script = fs.readFileSync(`${__dirname}/stream-tube.user.js`, "utf8");

async function openPage(href, autoOpen = true, manual = false, safari = false) {
  const location = { href };
  const menu = new Map();
  const video = { currentTime: 73, duration: 600, paused: true };
  await vm.runInNewContext(script, {
    URL, location,
    document: {
      getElementById: () => null,
      querySelector: () => video,
      addEventListener: () => {},
    },
    window: { addEventListener: () => {} },
    setInterval: () => {},
    ...(safari
      ? { GM: { getValue: async (key) => key === "autoOpen" && autoOpen, setValue: async () => {} } }
      : { GM_getValue: (key) => key === "autoOpen" && autoOpen,
          GM_registerMenuCommand: (label, action) => menu.set(label, action) }),
  });
  if (manual) menu.get("Open this page in xdytube")();
  return location.href;
}

test("automatic handoff preserves the shared timestamp and playlist", async () => {
  for (const url of [
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1m30s&list=PL123",
    "https://m.youtube.com/watch?v=dQw4w9WgXcQ#t=42s",
    "https://youtube.com/watch?v=dQw4w9WgXcQ&start=90",
    "https://www.youtube.com/live/dQw4w9WgXcQ?t=90s",
    "https://www.youtube.com/shorts/dQw4w9WgXcQ",
  ]) assert.equal(await openPage(url), `xdytube://open?url=${encodeURIComponent(url)}`);
});

test("automatic handoff leaves non-video pages and other domains alone", async () => {
  for (const url of [
    "https://www.youtube.com/playlist?list=PL123",
    "https://www.youtube.com/watch?v=invalid",
    "https://www.youtube.com.evil.example/watch?v=dQw4w9WgXcQ",
    "https://example.com/watch?v=dQw4w9WgXcQ",
  ]) assert.equal(await openPage(url), url);
});

test("automatic handoff is opt-in, and manual handoff uses the playing position", async () => {
  const url = "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=90s";
  assert.equal(await openPage(url, false), url);
  assert.equal(await openPage(url, false, true), `xdytube://open?url=${encodeURIComponent(url.replace("90s", "73s"))}`);
});

test("Safari Userscripts honors the asynchronous preference without a menu API", async () => {
  const url = "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=90s";
  assert.equal(await openPage(url, false, false, true), url);
  assert.equal(await openPage(url, true, false, true), `xdytube://open?url=${encodeURIComponent(url)}`);
});

test("Safari's page button saves opt-in and hands off the original URL", async () => {
  const url = "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=90s";
  const location = { href: url };
  const saved = new Map();
  let controls;
  const element = () => ({
    style: {}, children: [], handlers: {},
    setAttribute() {}, removeAttribute() {},
    append(...children) { this.children.push(...children); },
    appendChild(child) { this.children.push(child); },
    addEventListener(event, handler) { this.handlers[event] = handler; },
  });
  await vm.runInNewContext(script, {
    URL, location,
    document: {
      body: { appendChild: (child) => { controls = child; } },
      createElement: element, createElementNS: element,
      getElementById: () => controls,
      querySelector: () => null,
      addEventListener() {},
    },
    window: { addEventListener() {} },
    setInterval() {},
    GM: {
      getValue: async (key, fallback) => saved.get(key) ?? fallback,
      setValue: async (key, value) => saved.set(key, value),
    },
  });
  assert.equal(location.href, url);
  const auto = controls.children[1];
  assert.equal(auto.textContent, "Auto-open: Off");
  await auto.handlers.click();
  assert.equal(saved.get("autoOpen"), true);
  assert.equal(location.href, `xdytube://open?url=${encodeURIComponent(url)}`);
});
