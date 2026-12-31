// Side panel: decides which video to show, loads its comments, draws the list.
import { askYouTube, videoLength, seekTo } from "./page.js";
import {
  clock, insights, matchRanges, moments, parsePage, parseWatch,
  select, sortBy, toCsv, toJson, toText, videoIdFromUrl,
} from "./core.js";

const VERSION = chrome.runtime.getManifest().version;
const REPLY_STEP = 10;
const LIST_STEP = 40;
const RETRY_WAITS = [700, 1500, 3000, 6000];

const $ = (id) => document.getElementById(id);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const num = (n) => Math.round(n).toLocaleString("en-US");
const compact = (n) => new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(n);
const plural = (n, one, many = one + "s") => `${num(n)} ${n === 1 ? one : many}`;

/** Tiny DOM builder. Text always goes in as text, never as HTML. */
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k in node && !k.startsWith("aria-")) node[k] = v;
    else node.setAttribute(k, v);
  }
  node.append(...children.filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}
function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  use.setAttribute("href", "#i-" + name);
  svg.append(use);
  return svg;
}

// ------------------------------------------------------------------- sessions
// One session per video. Everything loaded for a video lives on its own session,
// so comments from two videos can never mix, and going back to a video is instant.

const sessions = new Map();
let current = null;
const ui = { view: "all", query: "", minLikes: 0, sort: "likes", limit: LIST_STEP, insights: false };

function newSession(videoId, tab) {
  return {
    videoId,
    tabId: tab.id,
    title: (tab.title || "").replace(/^\(\d+\)\s*/, "").replace(/\s*-\s*YouTube$/, ""),
    comments: [],
    byId: new Map(),
    pins: new Set(),
    status: "new", // new | loading | paused | stopped | failed | off | done
    message: "",
    note: "",
    total: null,
    length: 0,
    token: null,
    used: new Set(),
    run: null,
    log: [],
  };
}

const CANCELLED = Symbol("cancelled");

async function inPage(tabId, func, ...args) {
  const [r] = await chrome.scripting.executeScript({ target: { tabId }, world: "MAIN", func, args });
  return r ? r.result : null;
}

/** One request, with retries. Throws CANCELLED once its run is cancelled. */
async function request(s, run, body) {
  for (let attempt = 0; ; attempt++) {
    let r;
    try {
      r = (await inPage(s.tabId, askYouTube, body)) || { error: "no-answer" };
    } catch (e) {
      r = { error: String(e.message || e) };
    }
    if (run.cancelled) throw CANCELLED;
    if (r.data) {
      if (s.note) s.note = "";
      return r.data;
    }
    s.log.push(r.error);
    if (attempt >= RETRY_WAITS.length || /http-40[04]|No tab with id/.test(r.error)) throw new Error(r.error);
    if (attempt > 0) {
      s.note = "YouTube isn't answering. Trying again…";
      draw();
    }
    await sleep(RETRY_WAITS[attempt]);
    if (run.cancelled) throw CANCELLED;
  }
}

function halt(s, status) {
  if (!s || s.status !== "loading") return;
  s.run.cancelled = true;
  s.status = status;
  s.note = "";
}

/** Load a session, or carry on from where it stopped. */
async function load(s) {
  if (s.status === "loading") return;
  const run = (s.run = { cancelled: false });
  s.status = "loading";
  s.message = "";
  draw();
  try {
    if (!s.token) {
      for (let tries = 0; ; tries++) {
        // Asking by video id is what guarantees these are this video's comments.
        // The data already in the page can still belong to an earlier video.
        const watch = parseWatch(await request(s, run, { videoId: s.videoId }));
        if (watch.title) s.title = watch.title;
        if (watch.token) {
          s.token = watch.token;
          break;
        }
        if (watch.message) {
          s.status = "off";
          s.message = watch.message;
          draw();
          return;
        }
        if (tries === 2) throw new Error("no-comments-section");
        await sleep(800);
        if (run.cancelled) throw CANCELLED;
      }
      inPage(s.tabId, videoLength, s.videoId).then((n) => ((s.length = n || 0), draw()), () => {});
    }
    let blanks = 0;
    while (s.token) {
      const page = parsePage(await request(s, run, { continuation: s.token }));
      const added = addComments(s, page.items);
      if (page.total !== null) s.total = page.total;
      s.used.add(s.token);
      if (page.token && s.used.has(page.token)) throw new Error("repeated-page");
      blanks = added ? 0 : blanks + 1;
      if (blanks === 4 && page.token) throw new Error("empty-pages");
      s.token = page.token;
      draw();
    }
    s.status = "done";
  } catch (e) {
    if (e === CANCELLED) return; // whoever cancelled has already set the status
    s.status = "failed";
    s.message = String(e.message || e);
  }
  s.note = "";
  draw();
}

function addComments(s, items) {
  let added = 0;
  for (const c of items) {
    if (s.byId.has(c.id)) continue;
    c.order = s.comments.length;
    s.byId.set(c.id, c);
    s.comments.push(c);
    added++;
  }
  return added;
}

// ------------------------------------------------------------ choosing a video

let detecting = 0;

async function detect({ fresh = false } = {}) {
  const mine = ++detecting;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (mine !== detecting) return;
  const videoId = videoIdFromUrl(tab && tab.url);

  if (!videoId) {
    // Looking at another tab? Keep showing the video as long as its tab is still on it.
    if (current) {
      const t = await chrome.tabs.get(current.tabId).catch(() => null);
      if (mine !== detecting) return;
      if (t && videoIdFromUrl(t.url) === current.videoId) return fresh ? restart(t) : undefined;
    }
    return show(null);
  }
  if (fresh) return restart(tab);
  if (current && current.videoId === videoId) {
    current.tabId = tab.id;
    return;
  }
  let s = sessions.get(videoId);
  if (s) s.tabId = tab.id;
  else s = await open(videoId, tab);
  if (mine === detecting) show(s);
}

async function open(videoId, tab) {
  const s = newSession(videoId, tab);
  const key = "ycg_pins_" + videoId;
  const saved = await chrome.storage.local.get(key).catch(() => ({}));
  if (Array.isArray(saved[key])) s.pins = new Set(saved[key]);
  return s;
}

async function restart(tab) {
  const mine = detecting;
  const s = await open(videoIdFromUrl(tab.url), tab);
  if (mine === detecting) show(s, true);
}

function show(s, keepFilters = false) {
  halt(current, "paused");
  current = s;
  cards.clear();
  $("list").replaceChildren();
  if (!keepFilters) {
    Object.assign(ui, { view: "all", query: "", minLikes: 0, sort: "likes" });
    $("query").value = $("minLikes").value = "";
    $("sort").value = "likes";
  }
  ui.insights = false;
  ui.limit = LIST_STEP;
  $("scroller").scrollTop = 0;
  if (s) {
    sessions.delete(s.videoId);
    sessions.set(s.videoId, s);
    if (sessions.size > 6) sessions.delete(sessions.keys().next().value);
    if (["new", "paused", "failed"].includes(s.status)) return void load(s);
  }
  drawNow();
}

// -------------------------------------------------------------------- replies

async function loadReplies(s, c, want) {
  const t = c.thread;
  if (t.busy) return;
  t.busy = true;
  t.error = false;
  refreshCard(c);
  const run = { cancelled: false };
  try {
    while (t.items.length < want && t.tokens.length) {
      const token = t.tokens[0];
      const page = parsePage(await request(s, run, { continuation: token }));
      t.tokens.shift();
      t.used.add(token);
      addReplies(t, page.items);
      for (const next of [page.token, ...page.items.map((r) => r.replyToken)]) {
        if (next && !t.used.has(next) && !t.tokens.includes(next)) t.tokens.push(next);
      }
    }
  } catch {
    t.error = true;
    s.note = "";
  }
  t.busy = false;
  refreshCard(c);
}

function addReplies(t, items) {
  for (const r of items) {
    if (t.ids.has(r.id)) continue;
    t.ids.add(r.id);
    r.order = t.items.length;
    t.items.push(r);
    addReplies(t, r.firstReplies);
  }
}

function wantedReplies(t) {
  return t.sort === "likes" ? Infinity : t.shown;
}

function toggleReplies(c) {
  if (!c.thread) {
    c.thread = {
      open: false, shown: REPLY_STEP, sort: "posted", items: [], ids: new Set(),
      tokens: c.replyToken ? [c.replyToken] : [], used: new Set(), busy: false, error: false,
    };
    addReplies(c.thread, c.firstReplies);
  }
  const t = c.thread;
  t.open = !t.open;
  if (t.open) loadReplies(current, c, wantedReplies(t));
  else refreshCard(c);
}

function threadEl(c) {
  const t = c.thread;
  const box = el("div", { className: "thread" });
  if (c.replyCount > 3) {
    const pick = (value, label) =>
      el("button", { "data-act": "order", "data-order": value, "aria-pressed": String(t.sort === value) }, label);
    box.append(el("div", { className: "order" }, pick("posted", "As posted"), pick("likes", "Most liked")));
  }
  // "Most liked" needs every reply before it can show the right first ten.
  const waiting = t.sort === "likes" && t.tokens.length > 0;
  const list = waiting ? [] : t.sort === "likes" ? sortBy(t.items, "likes") : t.items;
  const visible = list.slice(0, t.shown);
  for (const r of visible) box.append(commentEl(r, true));

  if (t.busy) {
    const got = waiting && t.items.length ? ` ${num(t.items.length)} so far` : "";
    box.append(el("div", { className: "busy", role: "status" }, "Loading replies…" + got));
  } else if (t.error) {
    box.append(el("div", { className: "busy" }, "Couldn't load the replies. ", el("button", { className: "more", "data-act": "retry" }, "Try again")));
  } else {
    const left = (t.tokens.length ? Math.max(c.replyCount, t.items.length + 1) : t.items.length) - visible.length;
    if (left > 0) {
      const n = Math.min(REPLY_STEP, left);
      box.append(el("button", { className: "replies", "data-act": "more-replies" }, `Show ${n} more`, el("span", { className: "note" }, `\u00a0of ${num(left)} left`)));
    } else if (!visible.length) {
      box.append(el("div", { className: "busy" }, "These replies are no longer available."));
    }
  }
  return box;
}

// ------------------------------------------------------------------- comments

const cards = new Map(); // comment id → its element, reused between draws

function textNodes(c) {
  const out = [];
  const times = c.times;
  const marks = matchRanges(c.text, ui.query.trim());
  const run = (from, to) => {
    let at = from;
    for (const [a, b] of marks) {
      const x = Math.max(a, from), y = Math.min(b, to);
      if (y <= x) continue;
      if (x > at) out.push(c.text.slice(at, x));
      out.push(el("mark", {}, c.text.slice(x, y)));
      at = y;
    }
    if (at < to) out.push(c.text.slice(at, to));
  };
  let at = 0;
  for (const t of times) {
    run(at, t.start);
    out.push(el("button", { className: "time", "data-act": "seek", "data-s": t.seconds, title: "Jump to this moment" }, c.text.slice(t.start, t.end)));
    at = t.end;
  }
  run(at, c.text.length);
  return out;
}

const isLong = (c) => c.text.length > 420 || c.text.split("\n").length > 8;

function nameEl(c) {
  const b = el("b");
  let at = 0;
  for (const [x, y] of matchRanges(c.author, ui.query.trim())) {
    b.append(c.author.slice(at, x), el("mark", {}, c.author.slice(x, y)));
    at = y;
  }
  b.append(c.author.slice(at));
  return b;
}

function commentEl(c, isReply = false) {
  const face = el("div", { className: "avatar" }, el("span", { "aria-hidden": "true" }, (c.author.replace(/^@/, "")[0] || "?").toUpperCase()));
  if (c.avatar) {
    const img = el("img", { alt: "", loading: "lazy", referrerPolicy: "no-referrer", src: c.avatar });
    img.addEventListener("error", () => img.remove());
    face.append(img);
  }
  const link = `https://www.youtube.com/watch?v=${current.videoId}&lc=${encodeURIComponent(c.id)}`;
  const who = el(
    "div",
    { className: "who" },
    c.creator ? el("span", { className: "badge", title: "Made this video" }, c.author) : nameEl(c),
    el("a", { href: link, target: "_blank", rel: "noopener", title: "Open this comment on YouTube" }, c.when || "Open"),
    c.hearted && el("span", { className: "note heart", title: "Liked by the creator" }, icon("heart")),
    c.channelPin && el("span", { className: "note" }, "Pinned by creator")
  );

  const cut = isLong(c) && !c.expanded && !ui.query.trim();
  const body = el("div", {}, who, el("div", { className: "text" + (cut ? " cut" : "") + (c.text.length > 160 ? " long" : "") }, ...textNodes(c)));
  if (isLong(c) && !ui.query.trim()) {
    body.append(el("button", { className: "more", "data-act": "expand" }, c.expanded ? "Show less" : "Read more"));
  }

  const acts = el(
    "div",
    { className: "acts" },
    el("span", { className: "likes", title: plural(c.likes, "like") }, icon("like"), c.likeLabel)
  );
  if (!isReply) {
    const open = !!(c.thread && c.thread.open);
    if (c.replyCount || c.replyToken || c.firstReplies.length) {
      const n = c.replyCount || c.firstReplies.length;
      acts.append(el("button", { className: "replies", "data-act": "replies", "aria-expanded": String(open) }, n ? plural(n, "reply", "replies") : "Replies", icon("down")));
    }
    const pinned = current.pins.has(c.id);
    acts.append(
      el("button", { className: "icon push", "data-act": "copy", "aria-label": "Copy comment", title: "Copy comment" }, icon("copy")),
      el("button", { className: "icon pin", "data-act": "pin", "aria-pressed": String(pinned), "aria-label": "Pin comment", title: pinned ? "Unpin" : "Pin" }, icon("pin"))
    );
  }
  body.append(acts);
  const card = el("article", { className: "comment", "data-id": c.id }, face, body);
  if (!isReply && c.thread && c.thread.open) card.append(threadEl(c));
  return card;
}

/** Everything that changes how a card looks, apart from its reply thread. */
const cardKey = () => ui.query.trim();

function cardFor(c) {
  let card = cards.get(c.id);
  if (!card || card.key !== cardKey()) {
    const fresh = commentEl(c);
    if (card && card.isConnected) card.replaceWith(fresh);
    fresh.key = cardKey();
    cards.set(c.id, fresh);
    card = fresh;
  }
  return card;
}

/** Rebuild one card in place (reply thread, pin, read more), keeping focus. */
function refreshCard(c) {
  const old = cards.get(c.id);
  if (!old) return;
  const act = old.contains(document.activeElement) && document.activeElement.dataset.act;
  const order = act === "order" && document.activeElement.dataset.order;
  const fresh = commentEl(c);
  fresh.key = cardKey();
  fresh.classList.toggle("hero", old.classList.contains("hero"));
  fresh.classList.toggle("loud", old.classList.contains("loud"));
  old.replaceWith(fresh);
  cards.set(c.id, fresh);
  if (act) fresh.querySelector(`[data-act="${act}"]${order ? `[data-order="${order}"]` : ""}`)?.focus({ preventScroll: true });
}

// -------------------------------------------------------------------- drawing

let drawTimer = 0;
/** Ask for a redraw soon. Pages arrive fast, so several share one redraw. */
function draw() {
  if (!drawTimer) drawTimer = setTimeout(drawNow, current && current.comments.length ? 300 : 0);
}

function drawNow({ toTop = false } = {}) {
  clearTimeout(drawTimer);
  drawTimer = 0;
  const s = current;
  const loading = !!s && s.status === "loading";
  const reading = toTop ? null : readingSpot(); // measured before anything moves
  const has = !!s && s.comments.length > 0;
  $("video").hidden = !s;
  $("bar").hidden = !has;
  $("insightsBtn").disabled = $("exportBtn").disabled = !has;
  $("skeleton").hidden = !(loading && !has);
  $("progress").classList.toggle("on", loading);

  drawEmpty(s, has);
  if (!s) {
    for (const id of ["notice", "end", "insights", "track"]) $(id).hidden = true;
    return;
  }

  const replies = s.comments.reduce((n, c) => n + c.replyCount, 0);
  const covered = s.comments.length + replies;
  const pct = s.status === "done" ? 100 : s.total ? Math.min(98, (covered / s.total) * 100) : 5;
  $("progress").firstElementChild.style.width = pct + "%";
  $("progress").setAttribute("aria-valuenow", Math.round(pct));
  if ($("title").textContent !== s.title) $("title").textContent = s.title;
  const thumb = `https://i.ytimg.com/vi/${s.videoId}/mqdefault.jpg`;
  if ($("thumb").src !== thumb) $("thumb").src = thumb;
  $("totals").textContent = !has
    ? loading ? "Loading comments…" : ""
    : loading && s.total
      ? `Loading… ${num(covered)} of ${num(s.total)}`
      : `${plural(s.comments.length, "comment")}, ${plural(replies, "reply", "replies")}`;

  drawNotice(s, has, loading);
  $("insightsBtn").setAttribute("aria-pressed", String(ui.insights));
  $("insights").hidden = !ui.insights;
  $("filters").hidden = ui.insights;
  $("list").hidden = ui.insights;
  if (ui.insights) {
    $("track").hidden = $("end").hidden = $("empty").hidden = true;
    drawInsights(s);
    return;
  }
  if (has) drawList(s, loading, covered, toTop, reading);
  else $("track").hidden = $("end").hidden = true;
}

/** The comment at the top of the view, so new ones arriving above don't move it. */
function readingSpot() {
  if ($("list").hidden || $("scroller").scrollTop <= $("video").offsetHeight) return null;
  const barEnd = $("bar").getBoundingClientRect().bottom;
  for (const card of $("list").children) {
    const box = card.getBoundingClientRect();
    if (box.bottom > barEnd) return { id: card.dataset.id, top: box.top };
  }
  return null;
}

function drawList(s, loading, covered, toTop, reading) {
  const found = select(s.comments, { ...ui, pins: s.pins });
  const scroller = $("scroller");
  const list = $("list");
  const at = reading ? found.findIndex((c) => c.id === reading.id) : -1;
  if (at !== -1) ui.limit = Math.max(ui.limit, at + 20);

  const visible = found.slice(0, ui.limit);
  const keep = new Set(visible.map((c) => c.id));
  for (const card of [...list.children]) if (!keep.has(card.dataset.id)) card.remove();
  const ranked = ui.sort === "likes" && ui.view === "all" && !ui.query.trim();
  let spot = list.firstElementChild;
  visible.forEach((c, i) => {
    const wasSpot = spot && spot.dataset.id === c.id;
    const card = cardFor(c);
    card.classList.toggle("hero", ranked && i === 0 && c.likes > 0);
    card.classList.toggle("loud", ranked && i > 0 && i < 3 && c.likes > 0 && c.text.length <= 280);
    if (wasSpot || card === spot) spot = card.nextElementSibling;
    else list.insertBefore(card, spot);
  });

  $("clearQuery").hidden = !ui.query;
  for (const b of document.querySelectorAll("[data-view]")) {
    b.setAttribute("aria-selected", String(b.dataset.view === ui.view));
  }
  const pinned = s.comments.filter((c) => s.pins.has(c.id)).length;
  document.querySelector('[data-view="pinned"]').textContent = pinned ? `Pinned ${pinned}` : "Pinned";
  const narrowed = found.length !== s.comments.length;
  $("shown").textContent = narrowed ? `${num(found.length)} found` : "";
  $("exportNote").textContent = narrowed
    ? `Exports the ${plural(found.length, "comment")} found by your filters.`
    : `Exports all ${plural(found.length, "comment")}, in this order.`;

  drawTrack(s);

  // Last, once everything above the list has its final height.
  if (at !== -1) {
    scroller.scrollTop += cards.get(reading.id).getBoundingClientRect().top - reading.top;
  } else if (toTop) {
    scroller.scrollTop = Math.min(scroller.scrollTop, $("video").offsetHeight);
  }

  const end = $("end");
  end.hidden = true;
  if (!found.length) {
    end.hidden = false;
    end.textContent =
      loading ? "Nothing yet. Still loading…"
      : ui.view === "pinned" && !pinned ? "Pin a comment and it's kept here, even after you close Chrome."
      : ui.view === "times" && !narrowedBeyondView() ? "Nobody mentions a time in this video."
      : "No comments match. Try a different search or a lower like count.";
  } else if (s.status === "done" && visible.length === found.length && !narrowed) {
    end.hidden = false;
    // Be honest when YouTube's own total is well above what it actually sent.
    end.textContent =
      s.total && covered < s.total * 0.95
        ? `That's everything YouTube sent. It counts ${num(s.total)} in total, which can include hidden or removed ones.`
        : "That's every comment.";
  }
}

const narrowedBeyondView = () => !!(ui.query.trim() || ui.minLikes);

function drawNotice(s, has, loading) {
  const box = $("notice");
  const [text, button] = box.children;
  let msg = "";
  let act = "";
  if (loading && s.note) msg = s.note;
  else if (loading && s.comments.length >= 100) (msg = "Still loading. The order settles once everything is in."), (act = "stop");
  else if (has && s.status === "stopped") (msg = "Stopped. More comments are waiting."), (act = "resume");
  else if (has && s.status === "failed") (msg = "YouTube stopped answering, so some comments are missing."), (act = "resume");
  box.hidden = !msg;
  if (text.textContent !== msg) text.textContent = msg;
  button.hidden = !act;
  button.dataset.act = act;
  button.textContent = act === "stop" ? "Stop" : "Load the rest";
}

function drawEmpty(s, has) {
  const box = $("empty");
  const [, title, text, button] = box.children;
  let say = null;
  if (!s) say = ["Open a YouTube video", "Its comments show up here on their own, most liked first."];
  else if (has || s.status === "loading") say = null;
  else if (s.status === "off") say = ["Comments are off", s.message];
  else if (s.status === "done") say = ["No comments yet", "Nobody has commented on this video."];
  else if (s.message === "no-comments-section") say = ["No comments here", "YouTube didn't send a comment section for this video. They may be turned off."];
  else if (s.message === "page-not-ready") say = ["The page isn't ready", "Refresh the YouTube tab, then try again.", true];
  else if (s.status === "stopped") say = ["Stopped", "Loading was stopped before any comments arrived.", true];
  else say = ["Couldn't load comments", "YouTube didn't answer. Refresh the YouTube tab, then try again.", true];
  box.hidden = !say;
  if (!say) return;
  title.textContent = say[0];
  text.textContent = say[1];
  button.hidden = !say[2];
  button.textContent = "Try again";
}

let trackKey = "";
function drawTrack(s) {
  const box = $("track");
  const data = ui.view === "times" && !narrowedBeyondView() ? moments(s.comments, s.length) : null;
  box.hidden = !data || !data.bins.length;
  if (box.hidden) return;
  const key = [s.videoId, s.comments.length, s.length].join();
  if (key === trackKey && box.children.length) return;
  trackKey = key;
  const max = Math.max(...data.bins.map((b) => b.count));
  const hint = "Click a bar to jump there.";
  const read = el("p", { className: "read" }, hint);
  const bins = el("div", { className: "bins" });
  for (const b of data.bins) {
    const label = `${clock(b.from)} to ${clock(b.to)}: ${plural(b.count, "mention")}`;
    const bar = el("button", { tabIndex: -1, "data-act": "seek", "data-s": b.peak, "aria-label": label }, el("i"));
    bar.firstChild.style.height = b.count ? Math.max(6, (b.count / max) * 100) + "%" : "0";
    bar.addEventListener("pointerenter", () => (read.textContent = label));
    bins.append(bar);
  }
  bins.addEventListener("pointerleave", () => (read.textContent = hint));
  box.replaceChildren(
    el("h2", {}, "Most mentioned moments"),
    read,
    bins,
    el("div", { className: "ends" }, el("span", {}, "0:00"), el("span", {}, clock(data.span))),
    ...data.top.map((b) =>
      el("button", { className: "peak", "data-act": "seek", "data-s": b.peak }, el("b", {}, clock(b.peak)), el("span", {}, `${num(b.count)} mentions: ${b.best.text.replace(/\s+/g, " ")}`))
    )
  );
}

function drawInsights(s) {
  const box = $("insights");
  const d = insights(s.comments);
  const n = s.comments.length;
  const share = Math.round(d.topTenShare * 100);
  const fact = (label, value) => el("div", {}, el("dt", {}, label), el("dd", {}, value));
  const parts = [
    ["good", "Positive", d.tone.good, "var(--good)"],
    ["neutral", "Neither", d.tone.neutral, "var(--none)"],
    ["bad", "Negative", d.tone.bad, "var(--bad)"],
  ];
  const tone = el("div", { className: "tone" });
  const key = el("div", { className: "key" });
  for (const [, label, count, color] of parts) {
    const text = `${label} ${Math.round((count / n) * 100)}%`;
    const seg = el("i", { title: `${text}, ${plural(count, "comment")}` });
    seg.style.cssText = `flex:${count} 0 0;background:${color}`;
    if (count) tone.append(seg);
    const k = el("span", {}, text);
    k.style.setProperty("--c", color);
    key.append(k);
  }
  const max = d.words[0] ? d.words[0][1] : 1;
  const useTop = n > 10 && d.likes > 0;
  const focused = box.contains(document.activeElement) && document.activeElement.dataset.act;
  box.replaceChildren(
    el(
      "div",
      { className: "top" },
      el("header", {}, "Insights", el("button", { className: "icon", "data-act": "close-insights", "aria-label": "Close insights", title: "Close" }, icon("close"))),
      el("div", { className: "big" }, useTop ? share + "%" : compact(d.likes)),
      el("p", {}, useTop ? "of all likes went to just the 10 most liked comments." : "likes across every comment.")
    ),
    el("div", {}, el("dl", {}, fact("Comments", num(n)), fact("Replies", num(d.replies)), fact("Likes", compact(d.likes)))),
    d.words.length
      ? el(
          "div",
          {},
          el("h2", {}, "Words that keep coming up"),
          el("p", { className: "hint" }, "Number of comments using each. Click one to search it."),
          ...d.words.map(([w, count]) => {
            const bar = el("i");
            bar.style.width = `calc((100% - 44px) * ${count / max})`;
            return el("button", { className: "word", "data-act": "word", "data-word": w }, el("span", {}, w), el("div", {}, bar, num(count)));
          })
        )
      : "",
    el("div", {}, el("h2", {}, "Mood"), el("p", { className: "hint" }, "A rough guess from common English words."), tone, key)
  );
  if (focused) box.querySelector(`[data-act="${focused}"]`)?.focus({ preventScroll: true });
}

// -------------------------------------------------------------------- actions

let toastTimer = 0;
function toast(text) {
  $("toast").textContent = text;
  $("toast").classList.add("on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $("toast").classList.remove("on"), 2200);
}

async function copy(text, done) {
  try {
    await navigator.clipboard.writeText(text);
    toast(done);
  } catch {
    toast("Chrome blocked the copy. Click inside the panel and try again.");
  }
}

function save(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  el("a", { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

function report(s) {
  return JSON.stringify(
    {
      version: VERSION,
      videoId: s.videoId,
      status: s.status,
      message: s.message,
      comments: s.comments.length,
      replies: s.comments.reduce((n, c) => n + c.replyCount, 0),
      youtubeTotal: s.total,
      pages: s.used.size,
      moreWaiting: !!s.token,
      errors: s.log.slice(-10),
      topLikes: sortBy(s.comments, "likes").slice(0, 5).map((c) => [c.likeLabel, c.likes]),
    },
    null,
    2
  );
}

function exportAs(kind) {
  const s = current;
  $("exportMenu").hidePopover();
  if (kind === "report") return copy(report(s), "Report copied");
  const list = select(s.comments, { ...ui, pins: s.pins });
  const name = "youtube-comments-" + s.videoId;
  if (kind === "copy") return copy(toText(list), `Copied ${plural(list.length, "comment")}`);
  if (kind === "csv") save(name + ".csv", toCsv(list), "text/csv");
  if (kind === "txt") save(name + ".txt", toText(list), "text/plain");
  if (kind === "json") save(name + ".json", toJson(list), "application/json");
  toast(`Saved ${plural(list.length, "comment")}`);
}

function togglePin(s, c) {
  if (!s.pins.delete(c.id)) s.pins.add(c.id);
  const key = "ycg_pins_" + s.videoId;
  (s.pins.size ? chrome.storage.local.set({ [key]: [...s.pins] }) : chrome.storage.local.remove(key)).catch(() =>
    toast("Couldn't save the pin")
  );
  refreshCard(c);
  drawNow();
}

function setInsights(on) {
  ui.insights = on;
  $("scroller").scrollTop = 0;
  drawNow();
}

function change(patch) {
  Object.assign(ui, patch, { limit: LIST_STEP });
  drawNow({ toTop: true });
}

document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-act], [data-view], [data-export]");
  if (!b || !current) return;
  if (b.dataset.view) return change({ view: b.dataset.view });
  if (b.dataset.export) return exportAs(b.dataset.export);
  const s = current;
  const card = b.closest("#list > .comment");
  const c = card && s.byId.get(card.dataset.id);

  switch (b.dataset.act) {
    case "seek": {
      const ok = await inPage(s.tabId, seekTo, s.videoId, Number(b.dataset.s)).catch(() => false);
      return toast(ok ? "Jumped to " + clock(Number(b.dataset.s)) : "That video isn't open any more");
    }
    case "pin":
      return togglePin(s, c);
    case "copy":
      return copy(`${c.author}: ${c.text}`, "Comment copied");
    case "expand": {
      const id = b.closest(".comment").dataset.id;
      const target = id === c.id ? c : c.thread.items.find((r) => r.id === id);
      target.expanded = !target.expanded;
      return refreshCard(c);
    }
    case "replies":
      return toggleReplies(c);
    case "more-replies":
      c.thread.shown += REPLY_STEP;
      return loadReplies(s, c, wantedReplies(c.thread));
    case "retry":
      return loadReplies(s, c, wantedReplies(c.thread));
    case "order":
      c.thread.sort = b.dataset.order;
      c.thread.shown = REPLY_STEP;
      return c.thread.busy ? refreshCard(c) : loadReplies(s, c, wantedReplies(c.thread));
    case "stop":
      halt(s, "stopped");
      return drawNow();
    case "resume":
      return load(s);
    case "close-insights":
      return setInsights(false);
    case "word":
      $("query").value = b.dataset.word;
      ui.insights = false;
      $("scroller").scrollTop = 0;
      return change({ query: b.dataset.word, view: "all", minLikes: ($("minLikes").value = "") || 0 });
  }
});

let typing = 0;
const later = (fn) => () => {
  clearTimeout(typing);
  typing = setTimeout(fn, 140);
};
$("query").addEventListener("input", later(() => change({ query: $("query").value })));
$("minLikes").addEventListener("input", later(() => change({ minLikes: Math.max(0, Number($("minLikes").value) || 0) })));
$("sort").addEventListener("change", () => change({ sort: $("sort").value }));
$("clearQuery").addEventListener("click", () => {
  $("query").value = "";
  $("query").focus();
  change({ query: "" });
});
$("exportMenu").addEventListener("beforetoggle", () => {
  $("exportMenu").style.top = $("exportBtn").getBoundingClientRect().bottom + 6 + "px";
});
$("insightsBtn").addEventListener("click", () => setInsights(!ui.insights));
$("reload").addEventListener("click", () => detect({ fresh: true }));
$("empty").querySelector("button").addEventListener("click", () => detect({ fresh: true }));
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && ui.insights) setInsights(false);
  if (e.key === "/" && !/INPUT|SELECT/.test(e.target.tagName) && !$("bar").hidden && !ui.insights) {
    e.preventDefault();
    $("query").focus();
  }
});

// Draw more of the list as the reader nears the end of what is drawn.
$("scroller").addEventListener(
  "scroll",
  () => {
    const s = $("scroller");
    if (ui.insights || !current || s.scrollHeight - s.scrollTop - s.clientHeight > 1200) return;
    if ($("list").children.length < ui.limit) return;
    ui.limit += LIST_STEP;
    drawNow();
  },
  { passive: true }
);

$("skeleton").append(...Array.from({ length: 6 }, () => el("div", { className: "ghost" }, el("b"), el("i"), el("i"), el("i"))));

// Follow the user between tabs and videos.
let following = 0;
const follow = () => {
  clearTimeout(following);
  following = setTimeout(detect, 150);
};
chrome.tabs.onActivated.addListener(follow);
chrome.tabs.onRemoved.addListener(follow);
chrome.tabs.onUpdated.addListener((id, info, tab) => {
  if ((tab.active || (current && id === current.tabId)) && (info.url || info.status)) follow();
});
detect();
