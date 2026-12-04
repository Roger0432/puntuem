import { mkdir } from "node:fs/promises";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import app from "./app.ts";
import { database, setLocalDatabase } from "./database.ts";
import { seedDatabase } from "./seed.ts";

const port = Number(process.env.PORT ?? 3001);
let ready = false;
const server = createServer((request, response) => {
    if (ready) {
        app(request, response);
        return;
    }
    response.writeHead(503, { "Content-Type": "application/json; charset=utf-8" });
    response.end(JSON.stringify({ error: "S'està preparant la base de dades local." }));
});

server.once("error", (error: NodeJS.ErrnoException) => {
    console.error(error.code === "EADDRINUSE"
        ? `El port ${port} està ocupat. Tanca la instància anterior de Puntuem o tria un altre PORT.`
        : error.message);
    process.exitCode = 1;
});

server.once("listening", async () => {
    try {
        if (!process.env.DATABASE_URL) {
            const directory = new URL("./.data/", import.meta.url);
            await mkdir(directory, { recursive: true });
            const local = await PGlite.create(fileURLToPath(new URL("postgres", directory)));
            await local.transaction(seedDatabase);
            setLocalDatabase({
                async query<Row extends Record<string, unknown>>(sql: string, values?: unknown[]) {
                    const { rows, affectedRows } = await local.query<Row>(sql, values);
                    return { rows, rowCount: affectedRows ?? null };
                },
            });
        }
        await database().query("SELECT 1 FROM games LIMIT 1");
        ready = true;
        console.log(`Puntuem API · http://127.0.0.1:${port}`);
    } catch (error) {
        console.error("No s'ha pogut iniciar la base de dades local.", error instanceof Error ? error.name : "");
        server.close();
        process.exitCode = 1;
    }
});
server.listen(port, "127.0.0.1");
