import { defineConfig, devices } from "@playwright/test";

const PORT = 8731;

export default defineConfig({
    testDir: "tests",
    fullyParallel: true,
    reporter: process.env.CI ? "github" : "list",
    use: {
        baseURL: `http://localhost:${PORT}`,
        ...devices["Desktop Chrome"]
    },
    webServer: {
        command: `python3 start_dashboard.py --no-browser`,
        env: { PORT: String(PORT) },
        url: `http://localhost:${PORT}/index.html`,
        reuseExistingServer: false,
        stdout: "ignore",
        stderr: "ignore"
    }
});
