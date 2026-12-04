import { readFile } from "node:fs/promises";
import { database } from "./database.ts";
import { games } from "./domain/games.ts";
import players from "./domain/players.json" with { type: "json" };

const pool = database();
const client = await pool.connect();
try {
    await client.query("BEGIN");
    await client.query(await readFile(new URL("./schema.sql", import.meta.url), "utf8"));
    for (const [position, game] of games.entries()) {
        await client.query(
            "INSERT INTO games (id, position, details) VALUES ($1, $2, $3) " +
            "ON CONFLICT (id) DO UPDATE SET position = EXCLUDED.position, details = EXCLUDED.details",
            [game.id, position, game],
        );
    }
    for (const player of players) {
        await client.query(
            "INSERT INTO players (id, name, avatar) VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING",
            [player.id, player.name, player.avatar],
        );
    }
    await client.query("COMMIT");
    console.log("Esquema, catàleg i jugadors inicials preparats.");
} catch (error) {
    await client.query("ROLLBACK");
    throw error;
} finally {
    client.release();
    await pool.end();
}
