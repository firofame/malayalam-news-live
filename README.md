# Malayalam News Live Dashboard

A modern, high-performance web dashboard containing top Malayalam news channels streaming live on YouTube.

## Features
- **In-App Playback**: Stream channels directly inside a responsive player card without leaving the page, powered by the YouTube IFrame Player API.
- **Never Goes Stale**: Channels are keyed on their stable YouTube channel ID; the player embeds whatever stream is live right now via `live_stream?channel=` — no more dead video IDs when a channel restarts its stream.
- **Real Play/Pause**: The transport bar reflects actual player state — pause holds your position instead of tearing the stream down.
- **Glassmorphic UI**: Sleek, immersive dark mode design featuring smooth micro-animations.
- **Stage Layout**: The video docks edge to edge at its native 16:9 — no letterboxing — on every screen. Desktop puts all channels in a side dock with play/pause below the list; portrait phones get the same stage rotated: the space under the video becomes a dock with channel rows, the volume control and the play/pause row. Short or landscape screens fall back to a floating dock for easy reach.
- **Minimal Controls**: A single play/pause button plus a compact volume control (mute toggle, −/+ steppers, slider) that follows the layout — at the end of the transport pill on floating layouts, above the play/pause row in the stage docks (desktop side dock and phones), where a too-thin dock stacks the slider under the buttons instead of squeezing it out. YouTube's own player chrome (progress bar, volume, menus) is hidden on the embed. Keyboard shortcuts (`Space`/`K`, `←`/`→`, `↑`/`↓` volume, `M` mute) still work, and the volume preference is remembered across visits.
- **Auto-Skip Broken Streams**: If a channel's embed is unavailable (embedding disabled, stream down), playback hops to the next channel automatically.
- **Remembers Your Channel**: The last watched channel is restored on the next visit (and the tab title shows what's playing).
- **Keyboard, Remote & Screen Reader Friendly**: Visible focus rings; arrow keys / `Home` / `End` walk the channel list while a channel has focus (TV remotes and D-pads); `Alt`/`Ctrl`/`⌘` browser shortcuts are never hijacked; channel changes and outages are announced to screen readers; animations respect `prefers-reduced-motion`.
- **TV / 16:9 Screens**: On exactly-16:9 screens the floating dock fades away after a few idle seconds while playing and comes back on any mouse, touch or key input. Large screens get bigger targets for the 10-foot view.

## How to Run
To prevent browser security policies from blocking local YouTube iframe embeds (Error 153), host the dashboard on a local port:

1. Open your terminal in this directory.
2. Run the launcher script:
   ```bash
   python3 start_dashboard.py
   ```
3. The dashboard will automatically launch at `http://localhost:8000/index.html` (the next free port if 8000 is busy). Set `PORT=…` to pick a port, or pass `--no-browser` to skip opening a browser.

## Tests
Playwright tests run against a local server with the YouTube IFrame API stubbed out (no network needed):

```bash
npm install
npx playwright install chromium
npm test                 # behaviour + layout checks
npm run screenshots      # refresh screenshots/ (phone, tablet, desktop docks, 1080p TV)
```

## Project Structure
- `index.html` — page markup
- `style.css` — styles
- `app.js` — playback logic, loaded as a native ES module (no build step, no runtime dependencies)
- `tests/` — Playwright tests (`fixtures.js` holds the fake IFrame API)
- `screenshots/` — layout snapshots produced by `tests/screenshots.spec.js`
