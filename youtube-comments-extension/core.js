// Pure logic: reading YouTube's responses, sorting, filtering, insights, export.
// No DOM and no chrome.* here, so all of it runs under plain Node in tests.

// ------------------------------------------------------------ numbers & text

const UNITS = [
  [/^(mil\b|mila\b|k|b|tys|tsd|тыс|千)/i, 1e3], // "B" is Turkish "bin"; no comment has a billion likes
  [/^(m|млн)/i, 1e6],
  [/^[万萬만]/, 1e4],
];

/** "4.9K" → 4900, "1,234" → 1234, "4,9 B" → 4900, "" → 0. */
export function parseCount(value) {
  if (typeof value === "number") return value;
  const m = String(value ?? "").trim().match(/(\d[\d.,\s\u00a0\u202f]*)\s*(\p{L}*)/u);
  if (!m) return 0;
  const digits = m[1].replace(/[\s\u00a0\u202f]/g, "");
  const unit = UNITS.find(([re]) => re.test(m[2]));
  if (unit) return Math.round(parseFloat(digits.replace(",", ".")) * unit[1]) || 0;
  return parseInt(digits.replace(/[.,]/g, ""), 10) || 0;
}

/**
 * The visible label is rounded ("4.9K"). Some responses also carry the full
 * number in an accessibility label; use it when it agrees with the rounded one.
 */
export function bestCount(label, ...longLabels) {
  const base = parseCount(label);
  if (base < 1000) return base || parseCount(longLabels.find(Boolean));
  for (const text of longLabels) {
    for (const g of String(text ?? "").match(/\d{1,3}(?:[.,\s]\d{3})+|\d{4,}/g) || []) {
      const n = parseInt(g.replace(/\D/g, ""), 10);
      if (Math.abs(n - base) <= base * 0.1) return n;
    }
  }
  return base;
}

const foldChar = (ch) =>
  ch.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\p{M}/gu, "").replace(/ı/g, "i");

/** Lower-case, accent-free form, so "istanbul" finds "İstanbul". */
export const fold = (s) => Array.from(s, foldChar).join("");

/** [start, end) ranges in `text` that match `query`, ignoring case and accents. */
export function matchRanges(text, query) {
  const q = fold(query);
  if (!q) return [];
  let folded = "";
  const at = []; // folded index → original index
  let i = 0;
  for (const ch of text) {
    const f = foldChar(ch);
    for (let k = 0; k < f.length; k++) at.push(i);
    folded += f;
    i += ch.length;
  }
  at.push(text.length);
  const out = [];
  for (let p = folded.indexOf(q); p !== -1; p = folded.indexOf(q, p + q.length)) {
    out.push([at[p], at[p + q.length]]);
  }
  return out;
}

const TIME_RE = /(?<![\d:.])(?:(\d{1,2}):)?([0-5]?\d):([0-5]\d)(?![\d:])/g;

/** Every "2:35" / "1:02:35" in the text, with its position and seconds. */
export function findTimes(text) {
  return Array.from(text.matchAll(TIME_RE), (m) => ({
    start: m.index,
    end: m.index + m[0].length,
    seconds: (Number(m[1]) || 0) * 3600 + Number(m[2]) * 60 + Number(m[3]),
  }));
}

export function clock(total) {
  const s = Math.max(0, Math.round(total));
  const pad = (n) => String(n).padStart(2, "0");
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}

const AGE = { second: 1, minute: 60, hour: 3600, day: 86400, week: 604800, month: 2629800, year: 31557600 };

/** "3 months ago" → seconds, or null when it can't be read. */
export function ageOf(text) {
  const t = String(text ?? "").toLowerCase();
  if (/just now|moment/.test(t)) return 0;
  const m = t.match(/(\d+)\s*(second|minute|hour|day|week|month|year)/);
  return m ? Number(m[1]) * AGE[m[2]] : null;
}

export function videoIdFromUrl(url) {
  try {
    const u = new URL(url);
    if (u.hostname !== "www.youtube.com") return null;
    if (u.pathname === "/watch") return u.searchParams.get("v") || null;
    const m = u.pathname.match(/^\/(?:shorts|live)\/([\w-]+)/);
    return m ? m[1] : null;
  } catch {
    return null;
  }
}

// ------------------------------------------------- reading YouTube's responses

const kids = (node) => (Array.isArray(node) ? node : Object.values(node));
const isObj = (v) => v !== null && typeof v === "object";
const plain = (t) => (t ? t.simpleText ?? t.content ?? (t.runs || []).map((r) => r.text).join("") : "");

/** First value `pick` returns while walking the tree depth-first. */
function search(node, pick) {
  if (!isObj(node)) return null;
  const hit = pick(node);
  if (hit) return hit;
  for (const v of kids(node)) {
    const r = search(v, pick);
    if (r) return r;
  }
  return null;
}

const tokenIn = (node) => search(node, (n) => n.continuationCommand && n.continuationCommand.token);

/** Read the "watch next" response: where the comments start, plus the title. */
export function parseWatch(data) {
  const section = search(data, (n) => {
    const s = n.itemSectionRenderer;
    return s && s.sectionIdentifier === "comment-item-section" ? s : null;
  });
  const panel = search(data.engagementPanels, (n) => {
    const p = n.engagementPanelSectionListRenderer;
    return p && /comments-section/.test(p.panelIdentifier || p.targetId || "") ? p : null;
  });
  const cont = search(section, (n) => n.continuationItemRenderer);
  const token = tokenIn(cont) || tokenIn(panel && panel.content);
  const message = search(section, (n) => n.messageRenderer);
  const title = search(data.contents, (n) => n.videoPrimaryInfoRenderer);
  const owner = search(data.contents, (n) => n.videoOwnerRenderer);
  return {
    token: token || null,
    message: token ? "" : plain(message && message.text),
    title: plain(title && title.title),
    channel: plain(owner && owner.title),
  };
}

/**
 * Read one page of comments or replies.
 *
 * YouTube keeps changing which wrapper holds the list, so this walks the whole
 * response and picks out comments wherever they are. Reply lists are read on
 * their own, so a thread's "more replies" token is never taken for the token of
 * the next page.
 * @returns {{items: object[], token: string|null, total: number|null}}
 */
export function parsePage(data) {
  const byKey = new Map();
  const state = new Map();
  search(data, (n) => {
    const list = n.entityBatchUpdate && n.entityBatchUpdate.mutations;
    for (const m of Array.isArray(list) ? list : []) {
      const c = m.payload && m.payload.commentEntityPayload;
      const t = m.payload && m.payload.engagementToolbarStateEntityPayload;
      if (c) for (const k of [c.properties && c.properties.commentId, c.key, m.entityKey]) k && byKey.set(k, c);
      if (t) for (const k of [t.key, m.entityKey]) k && state.set(k, t);
    }
    return null;
  });

  const fromEntity = (vm) => {
    const e = byKey.get(vm.commentId) || byKey.get(vm.commentKey);
    if (!e) return null;
    const p = e.properties || {};
    const a = e.author || {};
    const t = e.toolbar || {};
    const bar = state.get(vm.toolbarStateKey) || state.get(p.toolbarStateKey) || {};
    const label = String(t.likeCountNotliked || t.likeCountLiked || "").trim();
    return makeComment({
      id: p.commentId || e.key,
      author: a.displayName,
      avatar: a.avatarThumbnailUrl,
      verified: a.isVerified,
      creator: a.isCreator,
      hearted: bar.heartState === "TOOLBAR_HEART_STATE_HEARTED",
      channelPin: vm.pinnedText,
      text: p.content && p.content.content,
      likeLabel: label,
      likes: bestCount(label, t.likeButtonA11y, t.likeCountA11y),
      when: p.publishedTime,
      replyCount: parseCount(t.replyCount),
    });
  };

  // Older response shape, still served now and then.
  const fromRenderer = (r) => {
    const thumbs = (r.authorThumbnail && r.authorThumbnail.thumbnails) || [];
    const label = plain(r.voteCount);
    return makeComment({
      id: r.commentId,
      author: plain(r.authorText),
      avatar: thumbs.length ? thumbs[thumbs.length - 1].url : "",
      creator: r.authorIsChannelOwner,
      channelPin: !!r.pinnedCommentBadge,
      text: plain(r.contentText),
      likeLabel: label,
      likes: parseCount(label),
      when: plain(r.publishedTimeText),
      replyCount: parseCount(r.replyCount),
    });
  };

  const collect = (root) => {
    const out = { items: [], token: null };
    const add = (c) => c && c.id && out.items.push(c);
    const walk = (n) => {
      if (!isObj(n)) return;
      if (n.commentThreadRenderer) {
        const th = n.commentThreadRenderer;
        const vm = (th.commentViewModel && th.commentViewModel.commentViewModel) || th.commentViewModel;
        const old = th.comment && th.comment.commentRenderer;
        const c = (vm && fromEntity(vm)) || (old && fromRenderer(old));
        if (c && th.replies) {
          const inner = collect(th.replies);
          c.firstReplies = inner.items;
          c.replyToken = inner.token || (inner.items.length ? null : tokenIn(th.replies));
        }
        add(c);
        return;
      }
      const vm = n.commentViewModel;
      if (vm && (vm.commentId || vm.commentKey)) return add(fromEntity(vm));
      if (n.commentRenderer) return add(fromRenderer(n.commentRenderer));
      if (n.continuationItemRenderer) {
        out.token = tokenIn(n.continuationItemRenderer) || out.token;
        return;
      }
      kids(n).forEach(walk);
    };
    walk(root);
    return out;
  };

  const page = collect(data);
  // Comments were sent, but in a wrapper this code has never seen: use them anyway.
  if (!page.items.length && byKey.size) {
    for (const e of new Set(byKey.values())) {
      const id = e.properties && e.properties.commentId;
      if (id) page.items.push(fromEntity({ commentId: id }));
    }
  }
  const header = search(data, (n) => n.commentsHeaderRenderer);
  const count = header && plain(header.countText);
  return { ...page, total: count ? parseCount(count) : null };
}

function makeComment(c) {
  const text = c.text || "";
  const author = c.author || "";
  return {
    id: c.id,
    author,
    avatar: c.avatar || "",
    verified: !!c.verified,
    creator: !!c.creator,
    hearted: !!c.hearted,
    channelPin: !!c.channelPin,
    text,
    likeLabel: c.likeLabel || "0",
    likes: c.likes || 0,
    when: c.when || "",
    age: ageOf(c.when),
    replyCount: c.replyCount || 0,
    replyToken: null,
    firstReplies: [],
    times: findTimes(text),
    hay: fold(text + "\n" + author),
    order: 0, // position in YouTube's own list; set when the comment is stored
  };
}

// ---------------------------------------------------------- sorting & filters

const byOrder = (a, b) => a.order - b.order;
const lastIfNull = (a, b, f) => (a === null ? (b === null ? 0 : 1) : b === null ? -1 : f(a, b));

// Every sort ends in `order`, so equal values ("4.9K" vs "4.9K") always land the
// same way instead of shuffling.
const SORTS = {
  likes: (a, b) => b.likes - a.likes || byOrder(a, b),
  newest: (a, b) => lastIfNull(a.age, b.age, (x, y) => x - y) || byOrder(a, b),
  oldest: (a, b) => lastIfNull(a.age, b.age, (x, y) => y - x) || byOrder(a, b),
  replies: (a, b) => b.replyCount - a.replyCount || SORTS.likes(a, b),
  longest: (a, b) => b.text.length - a.text.length || byOrder(a, b),
  moment: (a, b) =>
    lastIfNull(a.times[0]?.seconds ?? null, b.times[0]?.seconds ?? null, (x, y) => x - y) ||
    SORTS.likes(a, b),
};

export const sortBy = (list, sort) => list.slice().sort(SORTS[sort] || SORTS.likes);

export function select(list, { view = "all", query = "", minLikes = 0, sort = "likes", pins = new Set() } = {}) {
  const q = fold(query.trim());
  return sortBy(
    list.filter(
      (c) =>
        (view !== "times" || c.times.length) &&
        (view !== "pinned" || pins.has(c.id)) &&
        c.likes >= minLikes &&
        (!q || c.hay.includes(q))
    ),
    sort
  );
}

// ------------------------------------------------------------------- insights

/** Split the video into `bins` slices and count the timestamps in each. */
export function moments(list, length, bins = 40) {
  const hits = [];
  for (const c of list) {
    for (const s of new Set(c.times.map((t) => t.seconds))) {
      if (!length || s <= length) hits.push({ s, c });
    }
  }
  if (!hits.length) return { bins: [], top: [], span: 0 };
  const span = length || Math.max(...hits.map((h) => h.s)) + 1;
  const width = Math.max(1, span / bins);
  const out = Array.from({ length: Math.ceil(span / width) }, (_, i) => ({
    from: i * width,
    to: Math.min(span, (i + 1) * width),
    count: 0,
    seconds: new Map(),
    best: null,
  }));
  for (const { s, c } of hits) {
    const b = out[Math.min(out.length - 1, Math.floor(s / width))];
    b.count++;
    b.seconds.set(s, (b.seconds.get(s) || 0) + 1);
    if (!b.best || c.likes > b.best.likes) b.best = c;
  }
  for (const b of out) {
    b.peak = [...b.seconds].sort((x, y) => y[1] - x[1] || x[0] - y[0])[0]?.[0] ?? b.from;
  }
  const top = out.filter((b) => b.count > 1).sort((a, b) => b.count - a.count).slice(0, 3);
  return { bins: out, top, span };
}

const words = (s) => new Set(s.split(/\s+/));
const STOP = words(
  "the and but for with this that these those was were are been being from about into over after before its it's you your he's she's they them their his her him who how why what when where which there here have has had will would can could should just out off very really more most than too also get got like one all any some not don't can't isn't didn't doesn't wasn't won't i'm i've i'll you're they're we're that's there's dont cant im ive thats youre did does doing done make makes made because then only even still every ever never back know think say said see way want need going gonna let our we us she he as at be by do go if in is it me my no of on or so to up an am video videos youtube comment comments people thing things much many now being same other another own few lot"
);
const GOOD = words(
  "love loved loving amazing awesome great good best beautiful perfect nice excellent wonderful fantastic incredible thank thanks helpful brilliant favorite favourite happy enjoyed enjoy fun funny hilarious cool masterpiece goat legend legendary inspiring epic underrated genius"
);
const BAD = words(
  "hate hated bad worst terrible awful boring waste horrible annoying disappointing disappointed cringe trash stupid dislike sad angry wrong fake ugly poor sucks worse dumb useless clickbait misleading overrated"
);

export function insights(list) {
  const freq = new Map();
  const tone = { good: 0, neutral: 0, bad: 0 };
  for (const c of list) {
    const seen = new Set(c.text.toLowerCase().replace(/’/g, "'").match(/[\p{L}\p{N}][\p{L}\p{N}']*/gu) || []);
    let score = 0;
    for (const w of seen) {
      if (GOOD.has(w)) score++;
      if (BAD.has(w)) score--;
      if (w.length > 2 && !STOP.has(w) && !/^\d+$/.test(w)) freq.set(w, (freq.get(w) || 0) + 1);
    }
    tone[score > 0 ? "good" : score < 0 ? "bad" : "neutral"]++;
  }
  const likes = list.reduce((n, c) => n + c.likes, 0);
  const topTen = sortBy(list, "likes").slice(0, 10).reduce((n, c) => n + c.likes, 0);
  return {
    likes,
    topTenShare: likes ? topTen / likes : 0,
    replies: list.reduce((n, c) => n + c.replyCount, 0),
    words: [...freq].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 10),
    tone,
  };
}

// --------------------------------------------------------------------- export

export function toText(list) {
  return list
    .map((c) => `${c.author} · ${c.when} · ${c.likeLabel} likes\n${c.text}\n`)
    .join("\n");
}

export function toJson(list) {
  const row = (c) => ({
    id: c.id,
    author: c.author,
    text: c.text,
    likes: c.likes,
    likesLabel: c.likeLabel,
    published: c.when,
    replyCount: c.replyCount,
    ...(c.thread && c.thread.items.length ? { loadedReplies: c.thread.items.map(row) } : {}),
  });
  return JSON.stringify(list.map(row), null, 2);
}

export function toCsv(list) {
  const cell = (v) => {
    let s = String(v ?? "");
    // Stop a comment such as "=HYPERLINK(...)" from running as a spreadsheet formula.
    if (/^[=+\-\t\r]|^@.*\(/.test(s) && typeof v !== "number") s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  };
  const rows = list.map((c) => [c.author, c.text, c.likes, c.when, c.replyCount].map(cell).join(","));
  // The BOM makes Excel read emoji and accents correctly.
  return "\ufeff" + ["author,text,likes,published,replies", ...rows].join("\r\n");
}
