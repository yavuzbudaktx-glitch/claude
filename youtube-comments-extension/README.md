# YouTube Comment Grabber

A Chrome side panel that loads every comment on the YouTube video you're
watching, most liked first. No API key, no setup, and it never scrolls the page.

## Install

1. Unzip the folder somewhere permanent. Chrome runs it from there, so don't
   delete it afterwards.
2. Open `chrome://extensions` and turn on **Developer mode** (top right).
3. If an older version is listed, click **Remove** on it.
4. Click **Load unpacked** and choose the `youtube-comments-extension` folder.
5. Click the puzzle icon in Chrome's toolbar, then the pin next to
   **YouTube Comment Grabber**.
6. Refresh any YouTube tab that was already open.

Removing the old version also removes its saved pins. To keep them, replace the
files inside the old folder instead and click the reload arrow on its card.

## What it does

- Loads all comments and sorts them by likes, date, replies, length, or the
  moment in the video they mention.
- Searches comments and people, ignoring case and accents.
- **Timestamps** shows comments that mention a time, and a chart of the most
  mentioned moments. Click any time to jump the video there.
- Opens replies 10 at a time, as posted or most liked first.
- Pins comments per video and keeps them after Chrome closes.
- Insights: how likes are spread, common words, and a rough mood estimate.
- Copies or downloads what you see as text, CSV, or JSON.

## Files

| File | Job |
| --- | --- |
| `page.js` | Functions that run inside the YouTube tab: ask for comments, seek |
| `core.js` | Reads YouTube's responses; sorting, filters, insights, export |
| `sidepanel.*` | The panel: which video to show, loading, drawing |
| `background.js` | Makes the toolbar icon open the panel |

## Limits

- It uses YouTube's own undocumented comment requests, which can change. If
  comments stop loading, use **Copy problem report** in the download menu.
- YouTube rounds large like counts ("4.9K"). Comments with the same rounded
  count stay in YouTube's order.
- YouTube gives ages such as "3 months ago", so newest and oldest are approximate.
- Nothing is sent anywhere except to YouTube.

The Figtree font is included under the SIL Open Font License (`fonts/OFL.txt`).
