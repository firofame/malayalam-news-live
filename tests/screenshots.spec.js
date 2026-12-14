import { test, expect } from "./fixtures.js";

/* Layout snapshots for review — written to screenshots/, not asserted
   pixel-for-pixel (logos and fonts come from the network). */
const viewports = [
    { name: "phone-portrait", width: 390, height: 844, isMobile: true },
    { name: "phone-landscape", width: 844, height: 390, isMobile: true },
    { name: "tablet", width: 820, height: 1180 },
    { name: "desktop-side-dock", width: 1440, height: 700 },
    { name: "desktop-thin-dock", width: 1366, height: 720 },
    { name: "tv-1080p", width: 1920, height: 1080 }
];

for (const vp of viewports) {
    test(`layout: ${vp.name}`, async ({ page }) => {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.goto("/index.html");
        await expect(page.locator(".chip")).toHaveCount(11);
        // Keyboard focus on the second channel shows the focus ring.
        await page.locator(".chip").nth(1).focus();
        await page.keyboard.press("ArrowRight");
        await page.keyboard.press("ArrowLeft");
        // Nothing may overflow the viewport horizontally.
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow).toBeLessThanOrEqual(0);
        await page.screenshot({ path: `screenshots/${vp.name}.png` });
    });
}
