import { test as base, expect } from "@playwright/test";

/* A stand-in for the YouTube IFrame API: no network, deterministic
   state changes, and a log of every player call on window.__yt. */
const FAKE_IFRAME_API = `
window.__yt = { created: 0, calls: [], players: [], failing: false, holdReady: false };
const PLAYER_METHODS = ["playVideo", "pauseVideo", "setVolume", "mute", "unMute", "getVideoData"];
window.YT = {
    PlayerState: { ENDED: 0, PLAYING: 1, PAUSED: 2 },
    Player: class {
        constructor(id, { events }) {
            this.events = events;
            this.iframe = document.getElementById(id);
            window.__yt.created += 1;
            window.__yt.players.push(this);
            if (window.__yt.holdReady) {
                // Like the real API: control methods only exist once onReady fires.
                PLAYER_METHODS.forEach(m => { this[m] = undefined; });
                this.fireReady = () => { PLAYER_METHODS.forEach(m => delete this[m]); events.onReady({ target: this }); };
            } else {
                setTimeout(() => events.onReady({ target: this }), 0);
            }
        }
        emit(state) { this.events.onStateChange({ data: state, target: this }); }
        playVideo() {
            window.__yt.calls.push("playVideo");
            // A dead stream errors instead of playing.
            setTimeout(() => window.__yt.failing ? this.events.onError({ data: 150, target: this }) : this.emit(1), 0);
        }
        pauseVideo() { window.__yt.calls.push("pauseVideo"); setTimeout(() => this.emit(2), 0); }
        setVolume(v) { window.__yt.calls.push("setVolume:" + v); }
        mute() { window.__yt.calls.push("mute"); }
        unMute() { window.__yt.calls.push("unMute"); }
        getVideoData() { return { video_id: "testvideo" }; }
        destroy() { window.__yt.calls.push("destroy"); this.iframe?.remove(); }
    }
};
setTimeout(() => window.onYouTubeIframeAPIReady && window.onYouTubeIframeAPIReady(), 0);
`;

export const test = base.extend({
    page: async ({ page }, use) => {
        await page.route("https://www.youtube.com/iframe_api", route =>
            route.fulfill({ contentType: "text/javascript", body: FAKE_IFRAME_API }));
        await page.route("https://www.youtube.com/embed/**", route =>
            route.fulfill({ contentType: "text/html", body: "<body style='margin:0;background:#123'></body>" }));
        // Logos fail → exercises the letter fallback; fonts are irrelevant offline.
        await page.route("https://unavatar.io/**", route => route.fulfill({ status: 404, body: "" }));
        await page.route(/fonts\.(googleapis|gstatic)\.com/, route => route.abort());
        await page.route("https://i.ytimg.com/**", route => route.abort());
        const errors = [];
        page.on("pageerror", error => errors.push(error.message));
        await use(page);
        expect(errors, "uncaught page errors").toEqual([]);
    }
});

export { expect };
