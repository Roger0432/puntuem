import { readFile } from "node:fs/promises";
import { games } from "./domain/games.ts";
import players from "./domain/players.json" with { type: "json" };

type SeedConnection = {
    exec: (sql: string) => Promise<unknown>;
    query: (sql: string, values: unknown[]) => Promise<unknown>;
};

export async function seedDatabase(client: SeedConnection) {
    await client.exec(await readFile(new URL("./schema.sql", import.meta.url), "utf8"));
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
}
