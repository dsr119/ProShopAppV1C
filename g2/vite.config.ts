import { readFileSync } from "node:fs";
import { defineConfig } from "vite";

const { version } = JSON.parse(readFileSync(new URL("./app.json", import.meta.url), "utf8"));

// Relative asset paths: the Even app loads the packed build from disk.
// The phone page shows the version from app.json.
export default defineConfig({ base: "./", server: { port: 5173 }, define: { __APP_VERSION__: JSON.stringify(version) } });
