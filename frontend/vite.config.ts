import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const api = `http://127.0.0.1:${process.env.PORT || 3001}`;
const frontend = fileURLToPath(new URL(".", import.meta.url));
const domain = fileURLToPath(new URL("../backend/domain", import.meta.url));

export default defineConfig({
    plugins: [react()],
    server: {
        fs: { allow: [frontend, domain] },
        proxy: { "/api": api },
    },
    preview: {
        proxy: { "/api": api },
    },
});
