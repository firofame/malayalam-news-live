/* Malayalam News Live — app.js (ES module) */

/* Channels are keyed on the stable channel ID (UC…). The embed resolves
   whatever stream is live right now via live_stream?channel=, so playback
   keeps working when a channel restarts its live stream and the video ID
   changes. */
const channels = [
    { display: "REPORTER LIVE", channelId: "UCFx1nseXKTc1Culiu3neeSQ", handle: "reporterlive" },
    { display: "Asianet News", channelId: "UCf8w5m0YsRa8MHQ5bwSGmbw", handle: "asianetnews" },
    { display: "24 News", channelId: "UCup3etEdjyF1L3sRbU-rKLw", handle: "24OnLive" },
    { display: "BIG TV", channelId: "UClFe5TPbW1MVrOPpbNHTDoQ", handle: "bigtv24x7live" },
    { display: "News Malayalam 24x7", channelId: "UCXp6JTdq7-WwBK09S7SzmxQ", handle: "newsmalayalamtv" },
    { display: "Manorama News", channelId: "UCP0uG-mcMImgKnJz-VjJZmQ", handle: "manoramanews" },
    { display: "Mathrubhumi News", channelId: "UCwXrBBZnIh2ER4lal6WbAHw", handle: "TVMathrubhumi" },
    { display: "Kairali News", channelId: "UCnEvxaWfVL91XIYuyQRO5QA", handle: "kairalinews" },
    { display: "MediaOne TV", channelId: "UC-f7r46JhYv78q5pGrO6ivA", handle: "MediaoneTVLive" },
    { display: "Janam TV", channelId: "UCNVkxRPqsBNejO6B9thG9Xw", handle: "tvjanam" },
    { display: "News18 Kerala", channelId: "UC-mMi78WJST4N5o8_i1FoXw", handle: "News18Kerala" }
];

const STORAGE_KEY = "mnl:lastChannelId";
const VOLUME_KEY = "mnl:volume";

const quickRail = document.getElementById("quickRail");
const videoShell = document.getElementById("videoShell");
const poster = document.getElementById("poster");
const clock = document.getElementById("clock");
const volumeControl = document.getElementById("volumeControl");
const volumeBtn = document.getElementById("volumeBtn");
const volumeDown = document.getElementById("volumeDown");
const volumeUp = document.getElementById("volumeUp");
const volumeSlider = document.getElementById("volumeSlider");
const announcer = document.getElementById("announcer");
const BASE_TITLE = document.title;
const IDLE_MS = 3500; // floating dock fades out after this long without input

let activeIndex = loadLastIndex();
let player = null; // YouTube IFrame API player (null until first play / fallback)
let playerReady = false; // volume/setVolume calls need onReady to have fired
let isPlaying = false;
let consecutiveErrors = 0;
let volume = 100; // 0–100, as persisted
let muted = false;
let volumeBeforeSilence = 100; // restores when unmuting from zero
let idleTimer = 0;

/* ── YouTube IFrame API loading ──
   Resolves with `window.YT` once ready, or null if the API can't load
   (e.g. offline) — in that case we fall back to plain iframe swapping. */
const ytApiPromise = new Promise(resolve => {
    if (window.YT && window.YT.Player) {
        resolve(window.YT);
        return;
    }
    window.onYouTubeIframeAPIReady = () => resolve(window.YT);
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.onerror = () => resolve(null);
    document.head.appendChild(script);
    // Settle anyway if the API never signals readiness.
    setTimeout(() => resolve(window.YT && window.YT.Player ? window.YT : null), 8000);
});

/* ── URL helpers ── */

function youtubeEmbedUrl(channel, forApi = false) {
    const params = new URLSearchParams({
        autoplay: "1",
        playsinline: "1",
        rel: "0",
        // Strip YouTube's own player chrome — the app provides the
        // play/pause control, keyboard shortcuts stay on Space/K and the
        // channel arrows.
        controls: "0",
        disablekb: "1",
        fs: "0",
        iv_load_policy: "3"
    });
    if (forApi) {
        params.set("enablejsapi", "1");
        params.set("origin", window.location.origin);
    }
    return `https://www.youtube.com/embed/live_stream?channel=${channel.channelId}&${params}`;
}

function activeChannel() {
    return channels[activeIndex];
}

function loadLastIndex() {
    let saved = null;
    try {
        saved = localStorage.getItem(STORAGE_KEY);
    } catch {
        /* storage blocked (privacy mode, sandboxed iframe) — start at the top */
    }
    const index = channels.findIndex(channel => channel.channelId === saved);
    return index >= 0 ? index : 0;
}

function saveLastIndex() {
    try {
        localStorage.setItem(STORAGE_KEY, channels[activeIndex].channelId);
    } catch {
        /* storage unavailable (private mode etc.) — ignore */
    }
}

/* ── Volume (YouTube IFrame API only — the fallback iframe exposes no
   volume control, so the UI stays hidden in that mode) ── */

function loadVolumeState() {
    try {
        const saved = JSON.parse(localStorage.getItem(VOLUME_KEY));
        if (saved && Number.isFinite(saved.volume)) {
            volume = Math.min(100, Math.max(0, Math.round(saved.volume)));
        }
        if (saved && Number.isFinite(saved.volumeBeforeSilence)) {
            volumeBeforeSilence = Math.min(100, Math.max(0, Math.round(saved.volumeBeforeSilence)));
        }
        muted = saved?.muted === true;
    } catch {
        /* unreadable/no storage — keep defaults */
    }
}

function persistVolume() {
    try {
        localStorage.setItem(VOLUME_KEY, JSON.stringify({ volume, muted, volumeBeforeSilence }));
    } catch {
        /* storage unavailable — ignore */
    }
}

function applyVolume() {
    if (!player || !playerReady) return;
    // Keep the player's internal level at `volume` and drive silence via
    // the mute flag, so unmuting restores exactly what was set before.
    player.setVolume(volume);
    if (muted) {
        player.mute();
    } else {
        player.unMute();
    }
}

function setVolumeLevel(value) {
    volume = Math.min(100, Math.max(0, Math.round(value)));
    if (volume > 0) {
        muted = false; // dragging the slider while muted unmutes
        volumeBeforeSilence = volume;
    }
    applyVolume();
    persistVolume();
    updateVolumeUI();
}

function toggleMute() {
    if (muted || volume === 0) {
        muted = false;
        if (volume === 0) volume = Math.max(volumeBeforeSilence, 40);
    } else {
        volumeBeforeSilence = volume;
        muted = true;
    }
    applyVolume();
    persistVolume();
    updateVolumeUI();
}

function updateVolumeUI() {
    const shown = muted ? 0 : volume;
    const silent = muted || volume === 0;
    volumeSlider.value = String(shown);
    volumeSlider.style.setProperty("--fill", `${shown}%`);
    volumeControl.classList.toggle("is-muted", silent);
    volumeBtn.setAttribute("aria-label", silent ? "Unmute stream" : "Mute stream");
    volumeDown.disabled = volume <= 0;
    volumeUp.disabled = volume >= 100;
}

function updatePosterThumb(videoId) {
    if (!videoId) return;
    poster.style.backgroundImage =
        `linear-gradient(135deg, rgba(255, 75, 62, 0.78), rgba(9, 14, 24, 0.5)), ` +
        `url("https://i.ytimg.com/vi/${videoId}/hqdefault.jpg")`;
}

/* ── Player (YouTube IFrame API) ── */

/* A destroyed player's callbacks can still fire late (ready/state/error
   queued before a channel switch). Ignore them so a stale player can't
   flip playback state or skip the channel now playing. Events without a
   target (synthetic ones in tests) are let through. */
function isStalePlayerEvent(event) {
    // Also stale when player is null (pre-ready pause tore it down): any
    // targeted event then belongs to a player that no longer exists.
    return Boolean(event?.target && event.target !== player);
}

function createPlayer(channel, YT) {
    const iframe = document.createElement("iframe");
    iframe.id = "yt-player";
    iframe.title = `${channel.display} live stream`;
    iframe.src = youtubeEmbedUrl(channel, true);
    iframe.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
    iframe.allowFullscreen = true;
    videoShell.appendChild(iframe);

    // The target element is an existing iframe, so the API attaches to it
    // instead of replacing it.
    playerReady = false;
    player = new YT.Player("yt-player", {
        events: {
            onReady: event => {
                if (isStalePlayerEvent(event)) return;
                playerReady = true;
                applyVolume(); // fresh embed starts unmuted at 100 — restore preference
                event.target.playVideo();
            },
            onStateChange: onPlayerStateChange,
            onError: onPlayerError
        }
    });
}

function onPlayerStateChange(event) {
    if (isStalePlayerEvent(event)) return;
    switch (event.data) {
        case window.YT.PlayerState.PLAYING: {
            isPlaying = true;
            consecutiveErrors = 0;
            poster.classList.add("hidden");
            // live_stream embeds resolve to the current live video —
            // grab its ID for the poster thumbnail.
            const videoId = player?.getVideoData?.()?.video_id;
            updatePosterThumb(videoId);
            break;
        }
        case window.YT.PlayerState.PAUSED:
            isPlaying = false;
            break;
        case window.YT.PlayerState.ENDED:
            goNext(); // stream ended — hop to the next channel
            break;
    }
    updatePlayState();
}

function onPlayerError(event) {
    if (isStalePlayerEvent(event)) return;
    // Stream unavailable (embedding disabled, offline, etc.) — move on.
    consecutiveErrors += 1;
    if (consecutiveErrors >= channels.length) {
        consecutiveErrors = 0;
        isPlaying = false;
        poster.classList.remove("hidden");
        announce("No channel is streaming right now");
        updatePlayState();
        return;
    }
    goNext(true);
}

/* ── Fallback playback (no IFrame API — plain iframe swap) ── */

function fallbackPlay(channel) {
    videoShell.querySelectorAll("iframe").forEach(iframe => iframe.remove());
    const iframe = document.createElement("iframe");
    iframe.title = `${channel.display} live stream`;
    iframe.src = youtubeEmbedUrl(channel);
    iframe.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
    iframe.allowFullscreen = true;
    videoShell.appendChild(iframe);
    poster.classList.add("hidden");
    isPlaying = true;
}

function fallbackPause() {
    videoShell.querySelectorAll("iframe").forEach(iframe => iframe.remove());
    poster.classList.remove("hidden");
    isPlaying = false;
}

/* ── Playback control ── */

async function playChannel(index, shouldScroll = true, keepErrorStreak = false) {
    if (index < 0 || index >= channels.length) return;

    // A fresh choice (click, arrow key, stream ended) starts a new error
    // streak; only error-driven hops keep counting towards giving up.
    if (!keepErrorStreak) consecutiveErrors = 0;

    activeIndex = index;
    const channel = activeChannel();
    saveLastIndex();

    updateActiveChip(shouldScroll);
    announce(`Playing ${channel.display}`);
    poster.classList.add("hidden");

    const YT = await ytApiPromise;
    if (YT && YT.Player) {
        // Channel-live embeds can't use loadVideoById — recreate instead.
        if (player) {
            player.destroy?.();
            player = null;
            playerReady = false;
        }
        videoShell.querySelectorAll("iframe").forEach(iframe => iframe.remove());
        createPlayer(channel, YT);
        isPlaying = true; // confirmed by onStateChange
    } else {
        fallbackPlay(channel);
    }

    updatePlayState();

    if (shouldScroll) {
        window.scrollTo({ top: 0, behavior: "smooth" });
    }
}

/* Resume the paused embed in place instead of rebuilding it, so pause
   really holds the position. A fresh start is only needed when there is
   no player yet (first play, fallback mode). */
function resumePlayback() {
    if (player && playerReady) {
        player.playVideo();
        poster.classList.add("hidden");
        isPlaying = true; // confirmed by onStateChange
        updatePlayState();
        return;
    }
    playChannel(activeIndex, false);
}

function togglePlayback() {
    if (isPlaying) {
        if (player && playerReady) {
            player.pauseVideo();
        } else if (player) {
            // Not ready yet: player methods don't exist, and the autoplaying
            // embed would start anyway — tear it down; play rebuilds it.
            player.destroy?.();
            player = null;
            playerReady = false;
            fallbackPause();
        } else {
            fallbackPause();
        }
        isPlaying = false;
    } else {
        resumePlayback();
    }
    updatePlayState();
}

function goNext(keepErrorStreak = false) {
    playChannel((activeIndex + 1) % channels.length, false, keepErrorStreak);
}

function goPrev() {
    playChannel((activeIndex - 1 + channels.length) % channels.length, false);
}

/* ── UI ── */

function renderRail() {
    const track = quickRail.querySelector(".rail-track");
    const scrollLeft = track.scrollLeft;
    track.innerHTML = channels.map((channel, index) => `
        <button class="chip" type="button" data-index="${index}" data-name="${channel.display}" title="${channel.display}">
            <img class="chip-logo" src="https://unavatar.io/youtube/${channel.handle}" alt="" loading="lazy" referrerpolicy="no-referrer">
            <span class="chip-name">${channel.display}</span>
        </button>
    `).join("");
    track.querySelectorAll(".chip").forEach((chip, index) => {
        const logo = chip.querySelector(".chip-logo");
        logo.addEventListener("error", () => {
            const fallback = document.createElement("span");
            fallback.className = "chip-logo-fallback";
            fallback.textContent = channels[index].display.charAt(0);
            logo.replaceWith(fallback);
        }, { once: true });
    });
    track.scrollLeft = scrollLeft;
    updateActiveChip(false);
}

/* Mark the active channel without rebuilding the list, so a focused chip
   keeps keyboard/remote focus when it starts playing. */
function updateActiveChip(reveal = true) {
    quickRail.querySelectorAll(".chip").forEach((chip, index) => {
        const active = index === activeIndex;
        chip.classList.toggle("active", active);
        if (active) {
            chip.setAttribute("aria-current", "true");
            if (reveal) chip.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
        } else {
            chip.removeAttribute("aria-current");
        }
    });
    document.title = `${activeChannel().display} · ${BASE_TITLE}`;
    updateRailFades();
}

function announce(message) {
    if (announcer) announcer.textContent = message;
}

/* Move focus between channel chips (TV remotes and D-pads send arrow
   keys). Returns true when the key was handled. */
function moveChipFocus(chip, key) {
    const chips = [...quickRail.querySelectorAll(".chip")];
    const index = chips.indexOf(chip);
    const steps = { ArrowDown: index + 1, ArrowRight: index + 1, ArrowUp: index - 1, ArrowLeft: index - 1, Home: 0, End: chips.length - 1 };
    if (!(key in steps)) return false;
    const next = Math.min(chips.length - 1, Math.max(0, steps[key]));
    chips[next].focus();
    chips[next].scrollIntoView({ block: "nearest", inline: "nearest" });
    return true;
}

/* Floating dock over a full-width video (16:9-ish screens, TVs): fade
   it out while playing and nothing is happening, bring it back on any
   pointer/key input or when it holds focus. */
function wake() {
    document.body.classList.remove("is-idle");
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
        const dock = quickRail.parentElement;
        const focused = document.activeElement;
        // Keep the dock up while a keyboard/remote user is inside it.
        if (isPlaying && !(dock.contains(focused) && focused.matches(":focus-visible"))) {
            document.body.classList.add("is-idle");
        }
    }, IDLE_MS);
}

/* Desktop floating rail: fade an edge while more chips are hidden in
   that direction. */
function updateRailFades() {
    const track = quickRail.querySelector(".rail-track");
    if (!track) return;
    const hidden = track.scrollWidth - track.clientWidth;
    quickRail.classList.toggle("can-scroll-left", track.scrollLeft > 2);
    quickRail.classList.toggle("can-scroll-right", track.scrollLeft < hidden - 2);
}

/* Desktop stage: when the window is wider than 16:9, the video docks to
   the left edge at its native ratio and the leftover strip becomes the
   channel dock — logos only when the strip is narrow. */
function updateStageLayout() {
    const leftover = window.innerWidth - window.innerHeight * (16 / 9);
    document.body.classList.toggle("stage-side", leftover >= 76);
    document.body.classList.toggle("stage-wide", leftover >= 208);
    // Side dock volume adapts: one row in a wide (stage-wide) dock,
    // slider stacked beneath mute + −/+ in a thinner dock, mute-only
    // below that. Stacked beats squeezed: the slider gets the full
    // dock width instead of ~50px beside the steppers.
    document.body.classList.toggle("dock-narrow", leftover < 104);
    document.body.classList.toggle("dock-stacked", leftover >= 104 && leftover < 208);
}

function updatePlayState() {
    if (!isPlaying) document.body.classList.remove("is-idle");
    document.querySelectorAll(".play-toggle").forEach(btn => {
        btn.classList.toggle("is-playing", isPlaying);
        btn.setAttribute("aria-label", isPlaying ? "Pause stream" : "Play stream");
    });
}

function triggerRipple(btn) {
    const ripple = btn.querySelector(".fab-ripple");
    if (!ripple) return;
    ripple.classList.remove("animate");
    void ripple.offsetWidth;
    ripple.classList.add("animate");
}

function updateClock() {
    clock.textContent = new Intl.DateTimeFormat("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false
    }).format(new Date());
}

/* ── Events ── */

quickRail.addEventListener("click", event => {
    const button = event.target.closest(".chip");
    if (!button) return;
    playChannel(Number(button.dataset.index));
});

poster.addEventListener("click", () => {
    playChannel(activeIndex, false);
});

volumeBtn.addEventListener("click", toggleMute);
volumeDown.addEventListener("click", () => setVolumeLevel(volume - 5));
volumeUp.addEventListener("click", () => setVolumeLevel(volume + 5));
volumeSlider.addEventListener("input", () => setVolumeLevel(Number(volumeSlider.value)));

["pointermove", "pointerdown", "focusin", "wheel"].forEach(type => {
    document.addEventListener(type, wake, { passive: true });
});

document.addEventListener("scroll", updateRailFades, { capture: true, passive: true });
window.addEventListener("resize", updateRailFades);
window.addEventListener("resize", updateStageLayout);

document.querySelectorAll(".play-toggle").forEach(btn => {
    btn.addEventListener("click", () => {
        triggerRipple(btn);
        togglePlayback();
    });
});

document.addEventListener("keydown", event => {
    wake();
    // Leave browser/OS shortcuts (Alt+← back, Ctrl+K search, …) alone.
    if (event.altKey || event.ctrlKey || event.metaKey) return;

    const target = event.target;
    const tag = target.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable) return;

    // Arrow keys walk the channel list while a chip has focus.
    const chip = target.closest?.(".chip");
    if (chip && moveChipFocus(chip, event.key)) {
        event.preventDefault();
        return;
    }
    // Space/Enter activate a focused button natively — don't double up.
    if ((tag === "BUTTON" || tag === "A") && (event.key === " " || event.key === "Enter")) return;

    // Holding a toggle key shouldn't flip playback/mute over and over;
    // the channel/volume arrows below are the ones meant to repeat.
    if (event.repeat && [" ", "k", "K", "m", "M"].includes(event.key)) return;

    switch (event.key) {
        case " ":
        case "k":
        case "K":
            event.preventDefault();
            togglePlayback();
            break;
        case "ArrowLeft":
            event.preventDefault();
            goPrev();
            break;
        case "ArrowRight":
            event.preventDefault();
            goNext();
            break;
        case "ArrowUp":
            event.preventDefault();
            setVolumeLevel(volume + 5);
            break;
        case "ArrowDown":
            event.preventDefault();
            setVolumeLevel(volume - 5);
            break;
        case "m":
        case "M":
            toggleMute();
            break;
    }
});

/* ── Init ── */

renderRail();
wake();
updateClock();
setInterval(updateClock, 30000);
updatePlayState();
loadVolumeState();
updateVolumeUI();
updateStageLayout();
// Volume needs the IFrame API — keep it hidden in fallback mode.
ytApiPromise.then(YT => document.body.classList.toggle("api-ready", Boolean(YT)));
if (document.fonts?.ready) {
    document.fonts.ready.then(updateRailFades); // chip widths settle after the font swap
}
