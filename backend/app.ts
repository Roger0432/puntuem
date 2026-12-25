import { randomUUID } from "node:crypto";
import express from "express";
import type { ErrorRequestHandler } from "express";
import { database } from "./database.ts";
import { gameIds, games } from "./domain/games.ts";
import type { GameId } from "./domain/games.ts";
import type { Player } from "./domain/player.ts";
import { getMatchWinners, isMatchFinished } from "./domain/scoring.ts";
import { getRevision, isId, parseMatch, parseProfile } from "./validation.ts";
import { libraryRouter } from "./library.ts";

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
app.use("/api/library", libraryRouter);

// Bound notifications per running instance, including concurrent submissions.
let nextNotification = 0;
const recipient = "rogercastellacot@gmail.com";
app.post("/api/game-requests", express.urlencoded({ extended: false, limit: "4kb" }), async (request, response) => {
    const { name, game } = request.body ?? {};
    const valid = (value: unknown, limit: number) => typeof value === "string" &&
        value.trim().length > 0 && value.length <= limit && !/[\r\n]/.test(value);
    const browserForm = request.is("application/x-www-form-urlencoded");
    if ((!browserForm && !request.is("application/json")) || !valid(name, 50) || !valid(game, 80)) {
        response.status(400).json({ error: "Indica el teu nom i el nom del joc." });
        return;
    }
    // A native POST lets FormSubmit handle activation and CAPTCHA interactively.
    // Only forward the two fields, never provider options supplied by a client.
    if (browserForm) {
        if (Object.keys(request.body).length !== 2) {
            response.sendStatus(400);
            return;
        }
        response.redirect(307, "https://formsubmit.co/" + recipient);
        return;
    }
    if (Date.now() < nextNotification) {
        response.status(429).json({ error: "Espera uns segons abans d’enviar una altra sol·licitud." });
        return;
    }
    nextNotification = Date.now() + 15000;
    try {
        const result = await fetch("https://formsubmit.co/ajax/" + recipient, {
            method: "POST",
            headers: { "Content-Type": "application/json", Accept: "application/json",
                Referer: "https://puntuem.vercel.app/", Origin: "https://puntuem.vercel.app",
                "X-Requested-With": "XMLHttpRequest" },
            body: JSON.stringify({ _subject: "Puntuem · Nova sol·licitud de joc",
                Joc: game.trim(), "Sol·licitant": name.trim() }),
            signal: AbortSignal.timeout(10000),
        });
        const data = await result.json().catch(() => null);
        if (result.ok && (data?.success === true || data?.success === "true")) {
            response.sendStatus(204);
            return;
        }
        console.warn("FormSubmit rejected request", result.status, result.headers.get("content-type"));
    } catch (error) {
        console.warn("FormSubmit connection failed", error instanceof Error ? error.name : "unknown");
    }
    response.status(502).json({ error: "No s’ha pogut confirmar l’enviament. Torna-ho a provar més tard." });
});

const matchColumns = `id, game_id AS "gameId", created_at AS "createdAt",
    player_ids AS "playerIds", rounds, revision,
    CASE WHEN game_id IN ('skull-king', 'love-letter', '7-wonders', 'bang', 'la-cuenta') THEN game_id END AS "gameMode"`;
const playerColumns = "id, name, avatar, revision";

function avatarPath(id: string, revision: number) {
    return `/api/players/${id}/avatar?v=${revision}`;
}

function savePhotoFrom(playerQuery: string, photoParam: string) {
    return `WITH saved AS (${playerQuery}), photo AS (
        INSERT INTO player_photos (player_id, image)
        SELECT id, ${photoParam}::bytea FROM saved WHERE ${photoParam}::bytea IS NOT NULL
        ON CONFLICT (player_id) DO UPDATE SET image = EXCLUDED.image
    ) SELECT * FROM saved`;
}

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
            (SELECT coalesce(jsonb_agg(p ORDER BY name), '[]')
             FROM (SELECT ${playerColumns} FROM players WHERE deleted_at IS NULL) AS p) AS players,
            (SELECT coalesce(jsonb_agg(p), '[]')
             FROM (SELECT id, name, avatar FROM players WHERE deleted_at IS NOT NULL
                   AND EXISTS (SELECT 1 FROM matches WHERE players.id = ANY(player_ids))) AS p) AS "formerPlayers",
            (SELECT coalesce(jsonb_agg(m ORDER BY m."createdAt" DESC), '[]')
             FROM (SELECT ${matchColumns} FROM matches WHERE deleted_at IS NULL) AS m) AS matches
    `);
    response.json({ ...data, games, matches: data.matches.map(serializeMatch) });
});

app.get("/api/statistics", async (_request, response) => {
    const { rows } = await database().query(`
        SELECT game_id AS "gameId", player_id AS "playerId", played, wins
        FROM player_game_statistics ORDER BY game_id, wins DESC, player_id
    `);
    response.json(rows);
});

app.get("/api/players/:id/avatar", async (request, response) => {
    if (!isId(request.params.id)) {
        response.sendStatus(404);
        return;
    }
    const { rows: [photo] } = await database().query<{ image: Uint8Array }>(
        `SELECT image FROM player_photos JOIN players ON id = player_id
         WHERE player_id = $1 AND deleted_at IS NULL AND avatar LIKE '/api/players/%'`, [request.params.id],
    );
    if (!photo) {
        response.sendStatus(404);
        return;
    }
    response.set("Cache-Control", "public, max-age=300");
    response.set("X-Content-Type-Options", "nosniff");
    response.type("image/jpeg").send(Buffer.from(photo.image));
});

app.post("/api/players", async (request, response) => {
    const profile = parseProfile(request.body);
    if (!profile || !isId(request.body.id)) {
        response.status(400).json({ error: "El nom o la foto de perfil no són vàlids." });
        return;
    }
    const { rows: [player] } = await database().query(
        savePhotoFrom(`INSERT INTO players (id, name, avatar) VALUES ($1, $2, $3)
            ON CONFLICT (id) DO NOTHING RETURNING ${playerColumns}`, "$4"),
        [request.body.id, profile.name,
            profile.photo ? avatarPath(request.body.id, 1) : profile.avatar ?? "/profile-photos/default.svg", profile.photo],
    );
    response.status(player ? 201 : 409).json(player ?? { error: "Aquest jugador ja existeix." });
});

app.put("/api/players/:id", async (request, response) => {
    const profile = parseProfile(request.body);
    const revision = getRevision(request.get("If-Match"));
    if (!profile || !revision || !isId(request.params.id)) {
        response.status(400).json({ error: "El nom o la foto de perfil no són vàlids." });
        return;
    }
    const { rows: [player] } = await database().query(
        savePhotoFrom(`UPDATE players SET name = $1, avatar = COALESCE($2::text, avatar), revision = revision + 1
            WHERE id = $4 AND revision = $5 AND deleted_at IS NULL RETURNING ${playerColumns}`, "$3"),
        [profile.name, profile.photo ? avatarPath(request.params.id, revision + 1) : profile.avatar,
            profile.photo, request.params.id, revision],
    );
    response.status(player ? 200 : 409).json(player ?? { error: "Algú ha canviat aquest perfil. Torna'l a obrir per editar-lo." });
});

app.delete("/api/players/:id", async (request, response) => {
    const revision = getRevision(request.get("If-Match"));
    if (!revision || !isId(request.params.id)) {
        response.status(400).json({ error: "El jugador no és vàlid." });
        return;
    }
    const { rows: [removed] } = await database().query(`
        WITH removed AS (
            UPDATE players SET deleted_at = now(), avatar = '/profile-photos/default.svg', revision = revision + 1
            WHERE id = $1 AND revision = $2 AND deleted_at IS NULL RETURNING id, name, avatar
        ), photos AS (
            DELETE FROM player_photos USING removed WHERE player_id = removed.id
        ), ownership AS (
            DELETE FROM library_owners USING removed WHERE player_id = removed.id RETURNING game_id
        ), updated_games AS (
            UPDATE library_games SET revision = revision + 1 WHERE id IN (SELECT game_id FROM ownership)
        )
        SELECT * FROM removed
    `, [request.params.id, revision]);
    if (!removed) {
        response.status(409).json({ error: "El perfil ha canviat o ja s'ha eliminat. Actualitza la llista." });
        return;
    }
    response.json(removed);
});

function isGameId(value: string): value is GameId {
    return gameIds.some((id) => id === value);
}

const matchPath = "/api/games/:gameId/matches/:id";
app.put(matchPath, async (request, response) => {
    const { gameId, id } = request.params;
    const revision = getRevision(request.get("If-Match"));
    const creating = request.get("If-None-Match") === "*";
    const match = isGameId(gameId) ? parseMatch(request.body, gameId) : null;
    if (!match || match.id !== id || (!revision && !creating)) {
        response.status(400).json({ error: "Les dades de la partida no són vàlides." });
        return;
    }

    const db = database();
    const game = games.find(item => item.id === gameId);
    const players = await db.query<Player>(`SELECT id, name, avatar FROM players WHERE id = ANY($1) AND
            (deleted_at IS NULL OR EXISTS (
                SELECT 1 FROM matches WHERE game_id = $2 AND id = $3 AND players.id = ANY(player_ids)
            ))`, [match.playerIds, gameId, id]);
    if (players.rows.length !== match.playerIds.length || !game) {
        response.status(400).json({ error: "El joc o algun jugador de la partida no existeix." });
        return;
    }

    // New catalog entries may not have been seeded on an existing deployment.
    if (creating) {
        await db.query("INSERT INTO games (id, position, details) VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING",
            [game.id, games.indexOf(game), game]);
    }
    const limit = game.scoreLimit;
    const finished = isMatchFinished(match, limit);
    const winnerIds = getMatchWinners(match, players.rows, limit).map((player) => player.id);
    const values = [gameId, id, match.createdAt, match.playerIds, JSON.stringify(match.rounds), finished, winnerIds];
    const query = creating
        ? `INSERT INTO matches (game_id, id, created_at, player_ids, rounds, finished, winner_ids)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           ON CONFLICT (game_id, id) DO NOTHING RETURNING ${matchColumns}`
        : `UPDATE matches SET player_ids = $4, rounds = $5, finished = $6, winner_ids = $7,
                revision = revision + 1
           WHERE game_id = $1 AND id = $2 AND created_at = $3 AND revision = $8
             AND deleted_at IS NULL RETURNING ${matchColumns}`;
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

app.get("/api/trash", async (_request, response) => {
    const { rows } = await database().query(`
        SELECT id, game_id AS "gameId", created_at AS "createdAt", player_ids AS "playerIds",
            revision, deleted_at AS "deletedAt"
        FROM matches WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC
    `);
    response.json(rows);
});

app.delete("/api/trash/:gameId/:id", async (request, response) => {
    const revision = getRevision(request.get("If-Match"));
    const { gameId, id } = request.params;
    if (!revision || !isGameId(gameId) || !isId(id)) {
        response.status(400).json({ error: "La partida no és vàlida." });
        return;
    }
    const { rowCount } = await database().query(
        "DELETE FROM matches WHERE game_id = $1 AND id = $2 AND revision = $3 AND deleted_at IS NOT NULL",
        [gameId, id, revision],
    );
    if (!rowCount) {
        response.status(409).json({ error: "La partida ha canviat o ja no és a la paperera. Actualitza la paperera." });
        return;
    }
    response.sendStatus(204);
});

app.delete(matchPath, async (request, response) => {
    const revision = getRevision(request.get("If-Match"));
    if (!revision || !isGameId(request.params.gameId) || !isId(request.params.id)) {
        response.status(400).json({ error: "La partida no és vàlida." });
        return;
    }
    const { rowCount } = await database().query(
        `UPDATE matches SET deleted_at = now(), revision = revision + 1
         WHERE game_id = $1 AND id = $2 AND revision = $3 AND deleted_at IS NULL`,
        [request.params.gameId, request.params.id, revision],
    );
    if (!rowCount) {
        response.status(409).json({ error: "La partida ha canviat en un altre dispositiu. Actualitza la llista." });
        return;
    }
    response.sendStatus(204);
});

app.post(`${matchPath}/restore`, async (request, response) => {
    const revision = getRevision(request.get("If-Match"));
    if (!revision || !isGameId(request.params.gameId) || !isId(request.params.id)) {
        response.status(400).json({ error: "La partida no és vàlida." });
        return;
    }
    const { rows: [restored] } = await database().query<{ gameMode: string | null }>(
        `UPDATE matches SET deleted_at = NULL, revision = revision + 1
         WHERE game_id = $1 AND id = $2 AND revision = $3 AND deleted_at IS NOT NULL RETURNING ${matchColumns}`,
        [request.params.gameId, request.params.id, revision],
    );
    if (!restored) {
        response.status(409).json({ error: "La partida ha canviat o ja s'ha recuperat. Actualitza la paperera." });
        return;
    }
    response.json(serializeMatch(restored));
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
