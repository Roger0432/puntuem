import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const start = (directory, args) => spawn(process.execPath, args, {
    cwd: fileURLToPath(new URL(directory, import.meta.url)),
    stdio: "inherit",
});

const processes = [];

function stop(code) {
    process.exitCode = code;
    for (const child of processes) {
        if (child.exitCode === null && child.signalCode === null) child.kill();
    }
}

function watch(child) {
    processes.push(child);
    child.once("error", (error) => { console.error(error.message); stop(1); });
    child.once("exit", (code) => stop(process.exitCode ?? code ?? 1));
}
process.once("SIGINT", () => stop(0));
process.once("SIGTERM", () => stop(0));

watch(start("./backend/", ["--env-file-if-exists=.env.local", "dev.ts"]));
const health = `http://127.0.0.1:${process.env.PORT || 3001}/api/health`;
let ready = false;
for (let attempt = 0; attempt < 75 && process.exitCode === undefined; attempt++) {
    const response = await fetch(health, { signal: AbortSignal.timeout(1000) }).catch(() => null);
    if (response?.ok) {
        ready = true;
        break;
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
}
if (ready && process.exitCode === undefined) {
    watch(start("./frontend/", ["node_modules/vite/bin/vite.js"]));
} else if (process.exitCode === undefined) {
    console.error("L'API local no ha respost. Revisa el missatge del backend.");
    stop(1);
}
