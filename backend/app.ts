import { randomUUID } from "node:crypto";
import express from "express";
import type { ErrorRequestHandler } from "express";
import { database } from "./database.ts";
import { gameIds } from "./domain/games.ts";
import type { GameId } from "./domain/games.ts";
import type { Player } from "./domain/player.ts";
import { getMatchWinners, isMatchFinished } from "./domain/scoring.ts";
import { isId, parseMatch, parseProfile } from "./validation.ts";

const app = express();
app.disable("x-powered-by");

const allowedOrigins = (process.env.FRONTEND_ORIGINS ?? "").split(",").map((origin) => origin.trim());
app.use("/api", (request, response, next) => {
    response.set("Cache-Control", "no-store").vary("Origin");
    const origin = request.get("Origin");
    if (origin && allowedOrigins.includes(origin)) {
        response.set({
            "Access-Control-Allow-Origin": origin,
            "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
            "Access-Control-Allow-Headers": "Content-Type, If-Match, If-None-Match",
        });
    }
    if (request.method === "OPTIONS") {
        response.sendStatus(204);
        return;
    }
    next();
});
app.use(express.json({ limit: "1mb" }));

const matchColumns = `id, game_id AS "gameId", created_at AS "createdAt",
    player_ids AS "playerIds", rounds, revision,
    CASE WHEN game_id = 'skull-king' THEN 'skull-king' END AS "gameMode"`;

function serializeMatch<T extends { gameMode: string | null }>(row: T) {
    const { gameMode, ...rest } = row;
    return gameMode ? { ...rest, gameMode } : rest;
}

app.get("/api/health", async (_request, response) => {
    await database().query("SELECT 1 FROM games LIMIT 1");
    response.json({ ok: true });
});

app.get("/api/data", async (_request, response) => {
    const { rows: [data] } = await database().query(`
        SELECT
            (SELECT coalesce(jsonb_agg(details ORDER BY position), '[]') FROM games) AS games,
            (SELECT coalesce(jsonb_agg(p ORDER BY name), '[]') FROM players AS p) AS players,
            (SELECT coalesce(jsonb_agg(m ORDER BY m."createdAt" DESC), '[]')
             FROM (SELECT ${matchColumns} FROM matches) AS m) AS matches
    `);
    response.json({ ...data, matches: data.matches.map(serializeMatch) });
});

app.get("/api/statistics", async (_request, response) => {
    const { rows } = await database().query(`
        SELECT game_id AS "gameId", player_id AS "playerId", played, wins
        FROM player_game_statistics ORDER BY game_id, wins DESC, player_id
    `);
    response.json(rows);
});

app.post("/api/players", async (request, response) => {
    const profile = parseProfile(request.body);
    if (!profile || !isId(request.body.id)) {
        response.status(400).json({ error: "El nom o l'adreça de la foto no són vàlids." });
        return;
    }
    const { rows: [player] } = await database().query(
        "INSERT INTO players (id, name, avatar) VALUES ($1, $2, $3) " +
        "ON CONFLICT (id) DO NOTHING RETURNING *",
        [request.body.id, profile.name, profile.avatar],
    );
    response.status(player ? 201 : 409).json(player ?? { error: "Aquest jugador ja existeix." });
});

app.put("/api/players/:id", async (request, response) => {
    const profile = parseProfile(request.body);
    const revision = getRevision(request.get("If-Match"));
    if (!profile || !revision || !isId(request.params.id)) {
        response.status(400).json({ error: "El nom o l'adreça de la foto no són vàlids." });
        return;
    }
    const { rows: [player] } = await database().query(
        "UPDATE players SET name = $1, avatar = $2, revision = revision + 1 " +
        "WHERE id = $3 AND revision = $4 RETURNING *",
        [profile.name, profile.avatar, request.params.id, revision],
    );
    response.status(player ? 200 : 409).json(player ?? { error: "Algú ha canviat aquest perfil. Torna'l a obrir per editar-lo." });
});

function getRevision(header: string | undefined) {
    const revision = Number(header?.match(/^"(\d+)"$/)?.[1]);
    return Number.isSafeInteger(revision) && revision > 0 ? revision : null;
}

function isGameId(value: string): value is GameId {
    return gameIds.some((id) => id === value);
}

app.put("/api/games/:gameId/matches/:id", async (request, response) => {
    const { gameId, id } = request.params;
    const revision = getRevision(request.get("If-Match"));
    const creating = request.get("If-None-Match") === "*";
    const match = isGameId(gameId) ? parseMatch(request.body, gameId) : null;
    if (!match || match.id !== id || (!revision && !creating)) {
        response.status(400).json({ error: "Les dades de la partida no són vàlides." });
        return;
    }

    const db = database();
    const [players, games] = await Promise.all([
        db.query<Player>("SELECT id, name, avatar FROM players WHERE id = ANY($1)", [match.playerIds]),
        db.query("SELECT (details->>'scoreLimit')::integer AS score_limit FROM games WHERE id = $1", [gameId]),
    ]);
    if (players.rows.length !== match.playerIds.length || !games.rows.length) {
        response.status(400).json({ error: "El joc o algun jugador de la partida no existeix." });
        return;
    }

    const limit = games.rows[0].score_limit;
    const finished = isMatchFinished(match, limit);
    const winnerIds = getMatchWinners(match, players.rows, limit).map((player) => player.id);
    const values = [gameId, id, match.createdAt, match.playerIds, JSON.stringify(match.rounds), finished, winnerIds];
    const query = creating
        ? `INSERT INTO matches (game_id, id, created_at, player_ids, rounds, finished, winner_ids)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           ON CONFLICT (game_id, id) DO NOTHING RETURNING ${matchColumns}`
        : `UPDATE matches SET player_ids = $4, rounds = $5, finished = $6, winner_ids = $7,
                revision = revision + 1
           WHERE game_id = $1 AND id = $2 AND created_at = $3 AND revision = $8 RETURNING ${matchColumns}`;
    const { rows: [saved] } = await db.query<{ gameMode: string | null }>(query, creating ? values : [...values, revision]);

    if (creating && !saved) {
        response.json({ imported: false });
        return;
    }
    if (!saved) {
        response.status(409).json({ error: "La partida ha canviat en un altre dispositiu. S'han descartat les edicions pendents." });
        return;
    }
    response.status(creating ? 201 : 200).json(serializeMatch(saved));
});

app.delete("/api/games/:gameId/matches/:id", async (request, response) => {
    const revision = getRevision(request.get("If-Match"));
    if (!revision || !isGameId(request.params.gameId) || !isId(request.params.id)) {
        response.status(400).json({ error: "La partida no és vàlida." });
        return;
    }
    const { rowCount } = await database().query(
        "DELETE FROM matches WHERE game_id = $1 AND id = $2 AND revision = $3",
        [request.params.gameId, request.params.id, revision],
    );
    if (!rowCount) {
        response.status(409).json({ error: "La partida ha canviat en un altre dispositiu. Actualitza la llista." });
        return;
    }
    response.sendStatus(204);
});

app.use((_request, response) => {
    response.status(404).json({ error: "Aquesta ruta no existeix." });
});

const handleError: ErrorRequestHandler = (error, _request, response, next) => {
    if (response.headersSent) {
        next(error);
        return;
    }
    if (error.status === 400 || error.status === 413) {
        response.status(error.status).json({ error: "Les dades enviades no són vàlides o són massa grans." });
        return;
    }
    const reference = randomUUID();
    console.error("Puntuem API", reference, error.code);
    response.status(503).json({ error: "El servidor no està disponible. Torna-ho a provar." });
};

app.use(handleError);
export default app;
