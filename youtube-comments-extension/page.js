// Functions that run INSIDE the YouTube tab (chrome.scripting, MAIN world).
// Chrome serializes them, so each must be fully self-contained: no imports, no
// outer variables. They never scroll or change the page; `seekTo` is the only
// one that touches it, and only when the user clicks a timestamp.

/**
 * POST to YouTube's own `next` endpoint, as the page itself does.
 * @param {{videoId?: string, continuation?: string}} body
 * @returns {Promise<{data?: object, status?: number, error?: string}>}
 */
export async function askYouTube(body) {
  const cfg = window.ytcfg;
  const read = (key) => {
    try {
      const v = cfg && typeof cfg.get === "function" ? cfg.get(key) : undefined;
      return v !== undefined ? v : cfg && cfg.data_ && cfg.data_[key];
    } catch (e) {
      return undefined;
    }
  };
  const context = read("INNERTUBE_CONTEXT");
  if (!context) return { error: "page-not-ready" };

  // Always ask in English, whatever language the site is in, so like counts
  // ("4.9K") and dates ("2 weeks ago") have one known format to sort by.
  const ctx = { ...context, client: { ...context.client, hl: "en" } };
  const key = read("INNERTUBE_API_KEY");
  const url =
    "https://www.youtube.com/youtubei/v1/next?prettyPrint=false" +
    (key ? "&key=" + encodeURIComponent(key) : "");

  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 20000);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ context: ctx, ...body }),
      signal: abort.signal,
    });
    if (!res.ok) return { status: res.status, error: "http-" + res.status };
    const data = await res.json();
    // Drop bulky parts the panel never reads (e.g. suggested videos).
    delete data.responseContext;
    const watch = data.contents && data.contents.twoColumnWatchNextResults;
    if (watch) delete watch.secondaryResults;
    return { status: res.status, data };
  } catch (e) {
    return { error: e && e.name === "AbortError" ? "timeout" : "network" };
  } finally {
    clearTimeout(timer);
  }
}

/** Length of the given video in seconds, or 0 if the player can't say. */
export function videoLength(videoId) {
  try {
    const d = document.getElementById("movie_player").getPlayerResponse().videoDetails;
    return d.videoId === videoId ? Number(d.lengthSeconds) || 0 : 0;
  } catch (e) {
    return 0;
  }
}

/** Jump the player to a moment in the video. Returns false if it can't. */
export function seekTo(videoId, seconds) {
  const u = new URL(location.href);
  const here = u.searchParams.get("v") || u.pathname.split("/")[2];
  const video =
    document.querySelector("#movie_player video") || document.querySelector("video");
  if (here !== videoId || !video) return false;
  video.currentTime = seconds;
  const p = video.play && video.play();
  if (p) p.catch(() => {});
  return true;
}
