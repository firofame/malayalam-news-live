import { test, expect } from "./fixtures.js";

test.beforeEach(async ({ page }) => {
    await page.goto("/index.html");
    await expect(page.locator("body")).toHaveClass(/api-ready/);
});

test("renders every channel with the first one active", async ({ page }) => {
    const chips = page.locator(".chip");
    await expect(chips).toHaveCount(11);
    await expect(chips.first()).toHaveAttribute("aria-current", "true");
    await expect(page.locator(".chip[aria-current]")).toHaveCount(1);
    await expect(page.locator(".chip-logo-fallback").first()).toHaveText("R");
});

test("clicking a channel plays it, updates the title and remembers it", async ({ page }) => {
    await page.locator(".chip", { hasText: "Asianet News" }).click();
    await expect(page.locator("#yt-player")).toHaveAttribute("src", /channel=UCf8w5m0YsRa8MHQ5bwSGmbw/);
    await expect(page.locator(".chip", { hasText: "Asianet News" })).toHaveAttribute("aria-current", "true");
    await expect(page).toHaveTitle(/^Asianet News · Malayalam News Live$/);
    await expect(page.locator("#announcer")).toHaveText("Playing Asianet News");
    await expect(page.locator("#playToggle")).toHaveAttribute("aria-label", "Pause stream");

    await page.reload();
    await expect(page.locator(".chip", { hasText: "Asianet News" })).toHaveAttribute("aria-current", "true");
});

test("pause then play resumes the same player instead of rebuilding it", async ({ page }) => {
    await page.locator("#poster").click();
    await expect(page.locator("#playToggle")).toHaveClass(/is-playing/);
    await page.locator("#playToggle").click();
    await expect(page.locator("#playToggle")).not.toHaveClass(/is-playing/);
    await page.locator("#playToggle").click();
    await expect(page.locator("#playToggle")).toHaveClass(/is-playing/);
    expect(await page.evaluate(() => window.__yt.created)).toBe(1);
    expect(await page.evaluate(() => window.__yt.calls.includes("destroy"))).toBe(false);
});

test("pausing before the player is ready doesn't call missing player methods", async ({ page }) => {
    await page.evaluate(() => { window.__yt.holdReady = true; });
    await page.locator("#poster").click();
    await expect(page.locator("#playToggle")).toHaveClass(/is-playing/);
    await page.locator("#playToggle").click(); // onReady hasn't fired yet
    await expect(page.locator("#playToggle")).not.toHaveClass(/is-playing/);
    await expect(page.locator("#poster")).not.toHaveClass(/hidden/);
    expect(await page.evaluate(() => window.__yt.calls)).not.toContain("pauseVideo");
    await page.evaluate(() => { window.__yt.holdReady = false; });
    await page.locator("#playToggle").click();
    await expect(page.locator("#playToggle")).toHaveClass(/is-playing/);
    expect(await page.evaluate(() => window.__yt.created)).toBe(2);
});

test("focused chip keeps focus after it starts playing", async ({ page }) => {
    const chip = page.locator(".chip").nth(2);
    await chip.focus();
    await page.keyboard.press("Enter");
    await expect(chip).toHaveAttribute("aria-current", "true");
    await expect(chip).toBeFocused();
});

test("arrow keys move focus through the channel list (TV remotes)", async ({ page }) => {
    await page.locator(".chip").first().focus();
    await page.keyboard.press("ArrowDown");
    await expect(page.locator(".chip").nth(1)).toBeFocused();
    await page.keyboard.press("ArrowLeft");
    await expect(page.locator(".chip").first()).toBeFocused();
    await page.keyboard.press("End");
    await expect(page.locator(".chip").last()).toBeFocused();
    // Moving focus alone must not switch channels.
    await expect(page.locator(".chip").first()).toHaveAttribute("aria-current", "true");
});

test("global shortcuts switch channels and adjust volume", async ({ page }) => {
    await page.locator("body").press("ArrowRight");
    await expect(page.locator(".chip").nth(1)).toHaveAttribute("aria-current", "true");
    await page.locator("body").press("ArrowLeft");
    await expect(page.locator(".chip").first()).toHaveAttribute("aria-current", "true");

    await page.locator("body").press("ArrowDown");
    await expect(page.locator("#volumeSlider")).toHaveValue("95");
    await page.locator("body").press("m");
    await expect(page.locator("#volumeBtn")).toHaveAttribute("aria-label", "Unmute stream");
    await expect(page.locator("#volumeSlider")).toHaveValue("0");
    await page.locator("body").press("M");
    await expect(page.locator("#volumeSlider")).toHaveValue("95");
});

test("browser shortcuts with modifiers are left alone", async ({ page }) => {
    await page.locator("body").press("Alt+ArrowRight");
    await page.locator("body").press("Control+k");
    await expect(page.locator(".chip").first()).toHaveAttribute("aria-current", "true");
    await expect(page.locator("#yt-player")).toHaveCount(0);
});

test("volume preference persists across visits", async ({ page }) => {
    await page.locator("#volumeDown").click();
    await page.locator("#volumeDown").click();
    await page.reload();
    await expect(page.locator("#volumeSlider")).toHaveValue("90");
});

test("a broken stream skips to the next channel; all broken shows the poster", async ({ page }) => {
    await page.locator("#poster").click();
    await expect(page.locator("#playToggle")).toHaveClass(/is-playing/);
    await page.evaluate(() => window.__yt.players.at(-1).events.onError({ data: 150 }));
    await expect(page.locator(".chip").nth(1)).toHaveAttribute("aria-current", "true");

    // Every channel down: it tries each once, then gives up on the poster.
    await page.evaluate(() => { window.__yt.failing = true; });
    await page.evaluate(() => window.__yt.players.at(-1).events.onError({ data: 150 }));
    await expect(page.locator("#poster")).toBeVisible();
    await expect(page.locator("#announcer")).toHaveText("No channel is streaming right now");
    await expect(page.locator("#playToggle")).toHaveAttribute("aria-label", "Play stream");
    expect(await page.evaluate(() => window.__yt.created)).toBeLessThanOrEqual(13);
});

test("floating dock fades out while idle on a 16:9 screen", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.clock.install();
    await page.reload();
    await page.locator("#poster").click();
    await expect(page.locator("#playToggle")).toHaveClass(/is-playing/);
    await page.mouse.move(10, 10);
    await page.clock.runFor(4000);
    await expect(page.locator("body")).toHaveClass(/is-idle/);
    await page.mouse.move(200, 200);
    await expect(page.locator("body")).not.toHaveClass(/is-idle/);
});

test("survives blocked localStorage", async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.addInitScript(() => {
        Object.defineProperty(window, "localStorage", { get() { throw new DOMException("blocked", "SecurityError"); } });
    });
    await page.route("https://www.youtube.com/iframe_api", route => route.abort());
    await page.route(/unavatar|fonts\./, route => route.abort());
    await page.goto("/index.html");
    await expect(page.locator(".chip")).toHaveCount(11);
    await context.close();
});

test("events from a replaced player can't hijack the new one", async ({ page }) => {
    await page.locator("#poster").click();
    await expect(page.locator("#playToggle")).toHaveClass(/is-playing/);
    await page.locator(".chip").nth(2).click();
    await expect(page.locator(".chip").nth(2)).toHaveAttribute("aria-current", "true");
    await expect(page.locator("#playToggle")).toHaveClass(/is-playing/);

    // Late callbacks queued by the destroyed first player.
    await page.evaluate(() => {
        const stale = window.__yt.players[0];
        stale.events.onStateChange({ data: 2, target: stale }); // PAUSED
        stale.events.onError({ data: 150, target: stale });
    });
    await expect(page.locator(".chip").nth(2)).toHaveAttribute("aria-current", "true");
    await expect(page.locator("#playToggle")).toHaveAttribute("aria-label", "Pause stream");
    await expect(page.locator("#announcer")).toHaveText("Playing 24 News");
});

test("stale ready after a pre-ready pause can't resurrect playback", async ({ page }) => {
    await page.evaluate(() => { window.__yt.holdReady = true; });
    await page.locator("#poster").click();
    await expect(page.locator("#playToggle")).toHaveClass(/is-playing/);
    await page.locator("#playToggle").click(); // destroys the not-ready player
    await expect(page.locator("#playToggle")).not.toHaveClass(/is-playing/);

    // The destroyed player's queued onReady fires late, with no current player.
    await page.evaluate(() => { window.__yt.players[0].fireReady(); });
    await page.waitForTimeout(200);
    await expect(page.locator("#playToggle")).not.toHaveClass(/is-playing/);
    await expect(page.locator("#poster")).not.toHaveClass(/hidden/);
});

test("manual channel choice resets the error streak", async ({ page }) => {
    await page.evaluate(() => { window.__yt.holdReady = true; });
    await page.locator("#poster").click();
    await expect(page.locator("#playToggle")).toHaveClass(/is-playing/);
    // Ten error hops with no successful play in between: chip 10, streak 10.
    for (let i = 1; i <= 10; i++) {
        await page.evaluate(() => {
            const p = window.__yt.players.at(-1);
            p.events.onError({ data: 150, target: p });
        });
        await expect(page.locator(".chip").nth(i)).toHaveAttribute("aria-current", "true");
    }

    await page.evaluate(() => { window.__yt.holdReady = false; window.__yt.failing = true; });
    await page.locator(".chip").nth(0).click();
    await expect(page.locator("#announcer")).toHaveText("No channel is streaming right now");
    // The manual pick reset the streak, so every channel was tried again
    // and it gave up on the last one — not immediately back on chip 0.
    await expect(page.locator(".chip").nth(10)).toHaveAttribute("aria-current", "true");
});

test("held toggle keys don't repeat playback or mute", async ({ page }) => {
    await page.locator("#poster").click();
    await expect(page.locator("#playToggle")).toHaveClass(/is-playing/);
    for (const key of ["k", " ", "m"]) {
        await page.evaluate(key => {
            document.body.dispatchEvent(new KeyboardEvent("keydown", { key, repeat: true, bubbles: true }));
        }, key);
        await expect(page.locator("#playToggle")).toHaveClass(/is-playing/);
        await expect(page.locator("#volumeBtn")).toHaveAttribute("aria-label", "Mute stream");
    }
    await page.keyboard.press("k");
    await expect(page.locator("#playToggle")).not.toHaveClass(/is-playing/);
});

test("volume clamps at the ends; unmute from zero restores the prior level after reload", async ({ page }) => {
    await expect(page.locator("#volumeUp")).toBeDisabled();
    await expect(page.locator("#volumeDown")).toBeEnabled();
    await page.evaluate(() => {
        const slider = document.getElementById("volumeSlider");
        slider.value = "30";
        slider.dispatchEvent(new Event("input", { bubbles: true }));
        slider.value = "0";
        slider.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await expect(page.locator("#volumeSlider")).toHaveValue("0");
    await expect(page.locator("#volumeDown")).toBeDisabled();

    await page.reload();
    await page.locator("#volumeBtn").click();
    await expect(page.locator("#volumeSlider")).toHaveValue("40");
    await expect(page.locator("#volumeBtn")).toHaveAttribute("aria-label", "Mute stream");
});

test("corrupt or out-of-range persisted state falls back to sane defaults", async ({ page }) => {
    await page.addInitScript(() => {
        localStorage.setItem("mnl:lastChannelId", "UCdoes-not-exist");
        localStorage.setItem("mnl:volume", "{not json");
    });
    await page.goto("/index.html");
    await expect(page.locator(".chip").first()).toHaveAttribute("aria-current", "true");
    await expect(page.locator("#volumeSlider")).toHaveValue("100");

    await page.addInitScript(() => {
        localStorage.setItem("mnl:volume", JSON.stringify({ volume: 250, muted: true }));
    });
    await page.goto("/index.html");
    await expect(page.locator("#volumeSlider")).toHaveValue("0");
    await expect(page.locator("#volumeBtn")).toHaveAttribute("aria-label", "Unmute stream");
});

test("fallback iframe playback works when the IFrame API can't load", async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.route("https://www.youtube.com/iframe_api", route => route.abort());
    await page.route(/unavatar|fonts\./, route => route.abort());
    await page.goto("/index.html");
    await expect(page.locator(".chip")).toHaveCount(11);
    await expect(page.locator("body")).not.toHaveClass(/api-ready/);

    await page.locator("#poster").click();
    const frame = page.locator("#videoShell iframe");
    await expect(frame).toHaveCount(1);
    await expect(frame).toHaveAttribute("src", /channel=UCFx1nseXKTc1Culiu3neeSQ/);
    await expect(page.locator("#playToggle")).toHaveAttribute("aria-label", "Pause stream");

    await page.locator("#playToggle").click();
    await expect(frame).toHaveCount(0);
    await expect(page.locator("#poster")).not.toHaveClass(/hidden/);

    await page.locator("#playToggle").click();
    await expect(frame).toHaveCount(1);

    await page.locator(".chip", { hasText: "Asianet News" }).click();
    await expect(frame).toHaveAttribute("src", /channel=UCf8w5m0YsRa8MHQ5bwSGmbw/);
    await context.close();
});
