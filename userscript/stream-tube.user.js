// ==UserScript==
// @name         xdytube: open in app
// @namespace    https://github.com/Avaneesh-Inamdar/Stream-Tube-Desktop
// @version      1.0.2
// @description  Adds an "Open in xdytube" button to YouTube, so videos, Shorts, channels and playlists open in the xdytube desktop app (no ads, SponsorBlock, DeArrow, Return YouTube Dislike) and continue from where you were.
// @author       xdytube
// @license      MIT
// @match        https://www.youtube.com/*
// @match        https://youtube.com/*
// @match        https://m.youtube.com/*
// @match        https://music.youtube.com/*
// @homepageURL  https://github.com/dirasx/xdytube
// @supportURL   https://github.com/dirasx/xdytube/issues
// @downloadURL  https://raw.githubusercontent.com/dirasx/xdytube/main/userscript/stream-tube.user.js
// @updateURL    https://raw.githubusercontent.com/dirasx/xdytube/main/userscript/stream-tube.user.js
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        GM.getValue
// @grant        GM.setValue
// @run-at       document-idle
// @noframes
// ==/UserScript==

// xdytube registers the xdytube:// link scheme when it is installed (or the
// first time the portable build runs). The browser asks once whether to open it.
(async function () {
  "use strict";

  const BUTTON_ID = "stream-tube-open";
  const hasMenu = typeof GM_registerMenuCommand === "function";
  const modernStorage = typeof GM !== "undefined" && typeof GM.getValue === "function" && typeof GM.setValue === "function";
  const get = (k, d) => typeof GM_getValue === "function" ? GM_getValue(k, d) : modernStorage ? GM.getValue(k, d) : d;
  const set = (k, v) => typeof GM_setValue === "function" ? GM_setValue(k, v) : modernStorage ? GM.setValue(k, v) : undefined;
  const options = { autoOpen: false, hideButton: false };
  try {
    options.autoOpen = (await get("autoOpen", false)) === true;
    options.hideButton = (await get("hideButton", false)) === true;
  } catch (error) {
    console.warn("xdytube could not read userscript settings", error);
  }

  /** The YouTube page this tab shows, if xdytube can open it. */
  function target() {
    const u = new URL(location.href);
    if (u.protocol !== "https:" || !["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com"].includes(u.hostname)) return null;
    const p = u.pathname;
    if (p === "/watch" && /^[\w-]{11}$/.test(u.searchParams.get("v") ?? "")) return { kind: "video", url: u };
    if (/^\/(shorts|live)\/[\w-]{11}\/?$/.test(p)) return { kind: "video", url: u };
    if (p === "/playlist" && u.searchParams.get("list")) return { kind: "playlist", url: u };
    if (/^\/(@[^/]+|channel\/[^/]+|c\/[^/]+|user\/[^/]+)/.test(p)) return { kind: "channel", url: u };
    return null;
  }

  function playingVideo() {
    return document.querySelector("#movie_player video, video.html5-main-video, ytd-reel-video-renderer[is-active] video, video");
  }

  /** The link xdytube opens: the page's URL, with the current position for videos. */
  function appLink(t, usePlaybackPosition) {
    const url = new URL(t.url.href);
    if (t.kind === "video" && usePlaybackPosition) {
      const v = playingVideo();
      if (v && v.currentTime > 5 && !(v.duration && v.duration - v.currentTime < 5)) {
        url.searchParams.set("t", Math.floor(v.currentTime) + "s");
      }
    }
    return "xdytube://open?url=" + encodeURIComponent(url.href);
  }

  function openInApp(usePlaybackPosition = true) {
    const t = target();
    if (!t) return;
    const v = playingVideo();
    const link = appLink(t, usePlaybackPosition);
    if (v && !v.paused) v.pause();
    location.href = link;
  }

  function button() {
    const b = document.createElement("button");
    b.id = BUTTON_ID;
    b.type = "button";
    b.title = "Open in xdytube";
    b.setAttribute("aria-label", "Open in xdytube");
    const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    icon.setAttribute("viewBox", "0 0 24 24");
    icon.setAttribute("width", "18");
    icon.setAttribute("height", "18");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", "M8 5.14v13.72a1 1 0 0 0 1.5.86l11-6.86a1 1 0 0 0 0-1.72l-11-6.86A1 1 0 0 0 8 5.14z");
    path.setAttribute("fill", "currentColor");
    icon.appendChild(path);
    const label = document.createElement("span");
    label.textContent = "Open in xdytube";
    b.append(icon, label);
    Object.assign(b.style, {
      position: "fixed",
      right: "20px",
      bottom: "20px",
      zIndex: "2147483647",
      display: "flex",
      alignItems: "center",
      gap: "8px",
      padding: "10px 16px",
      border: "none",
      borderRadius: "999px",
      background: "#ff0033",
      color: "#fff",
      font: "500 14px/1 Roboto, Arial, sans-serif",
      boxShadow: "0 4px 14px rgba(0,0,0,.35)",
      cursor: "pointer",
      opacity: "0.92",
      transition: "opacity .15s, transform .15s",
    });
    b.addEventListener("mouseenter", () => { b.style.opacity = "1"; b.style.transform = "translateY(-1px)"; });
    b.addEventListener("mouseleave", () => { b.style.opacity = "0.92"; b.style.transform = ""; });
    b.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      openInApp();
    });
    if (hasMenu || !modernStorage) return b;

    const controls = document.createElement("div");
    controls.id = BUTTON_ID;
    Object.assign(controls.style, {
      position: "fixed", right: "20px", bottom: "20px", zIndex: "2147483647",
      display: "flex", alignItems: "center", gap: "8px",
    });
    b.removeAttribute("id");
    b.style.position = "static";
    const auto = document.createElement("button");
    auto.type = "button";
    auto.textContent = options.autoOpen ? "Auto-open: On" : "Auto-open: Off";
    auto.addEventListener("click", async () => {
      await toggle("autoOpen");
      auto.textContent = options.autoOpen ? "Auto-open: On" : "Auto-open: Off";
    });
    controls.append(b, auto);
    return controls;
  }

  let lastAuto = "";

  /** Shows the button where it applies, and hands videos over by itself when asked to. */
  function update() {
    const t = target();
    const existing = document.getElementById(BUTTON_ID);
    const hidden = options.hideButton && hasMenu;
    if (!t || hidden) {
      if (existing) existing.remove();
    } else if (!existing && document.body) {
      document.body.appendChild(button());
    }
    if (t && t.kind === "video" && options.autoOpen && lastAuto !== location.href) {
      lastAuto = location.href;
      openInApp(false);
    }
  }

  async function toggle(key, on, off) {
    const v = !options[key];
    try {
      await set(key, v);
    } catch (error) {
      console.warn("xdytube could not save userscript settings", error);
      return;
    }
    options[key] = v;
    if (key === "autoOpen" && !v) lastAuto = "";
    if (on && off) alert(v ? on : off);
    update();
  }

  if (hasMenu) {
    GM_registerMenuCommand("Open this page in xdytube", openInApp);
    GM_registerMenuCommand("Always open videos in xdytube (on/off)", () =>
      toggle("autoOpen", "Videos now open in xdytube by themselves.", "Videos stay in the browser again."));
    GM_registerMenuCommand("Show or hide the button", () =>
      toggle("hideButton", "The button is hidden. Use this menu to open pages in xdytube.", "The button is back."));
  }

  // Alt+S opens the current page in the app
  document.addEventListener("keydown", (e) => {
    if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key === "s" || e.key === "S")) {
      const el = document.activeElement;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA)$/.test(el.tagName))) return;
      e.preventDefault();
      openInApp();
    }
  }, true);

  // YouTube is a single-page app: follow its navigations
  window.addEventListener("yt-navigate-finish", update);
  window.addEventListener("popstate", update);
  let href = location.href;
  setInterval(() => {
    if (href !== location.href) {
      href = location.href;
      update();
    }
  }, 700);
  update();
})();
