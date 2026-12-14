import { Router } from "express";
import type { ErrorRequestHandler } from "express";
import { database } from "./database.ts";
import type { LibraryGame } from "./domain/contracts.ts";
import { getRevision, isId, parseLibraryGame } from "./validation.ts";

export const libraryRouter = Router();

const validOwners = `(SELECT count(*) FROM players WHERE id = ANY($3::text[]) AND deleted_at IS NULL)
    = cardinality($3::text[])`;

libraryRouter.get("/", async (_request, response) => {
    const { rows } = await database().query<LibraryGame>(`
        SELECT id, name, revision, ARRAY(
            SELECT player_id FROM library_owners JOIN players ON players.id = player_id
            WHERE game_id = library_games.id AND players.deleted_at IS NULL ORDER BY player_id
        ) AS "ownerIds"
        FROM library_games ORDER BY lower(name), id
    `);
    response.json(rows);
});

libraryRouter.post("/", async (request, response) => {
    const game = parseLibraryGame(request.body);
    if (!game) {
        response.status(400).json({ error: "El nom del joc o la selecció de jugadors no són vàlids." });
        return;
    }

    const { rows: [saved] } = await database().query<LibraryGame>(`
        WITH saved AS (
            INSERT INTO library_games (id, name) SELECT $1, $2 WHERE ${validOwners} RETURNING id, name, revision
        ), owners AS (
            INSERT INTO library_owners (game_id, player_id)
            SELECT saved.id, player_id FROM saved CROSS JOIN unnest($3::text[]) AS owner(player_id)
        )
        SELECT id, name, revision, $3::text[] AS "ownerIds" FROM saved
    `, [game.id, game.name, game.ownerIds]);
    if (!saved) {
        response.status(400).json({ error: "Algun dels jugadors seleccionats ja no existeix." });
        return;
    }
    response.status(201).json(saved);
});

libraryRouter.put("/:id", async (request, response) => {
    const game = parseLibraryGame(request.body);
    const revision = getRevision(request.get("If-Match"));
    if (!game || game.id !== request.params.id || !revision) {
        response.status(400).json({ error: "Les dades del joc no són vàlides." });
        return;
    }

    const { rows: [saved] } = await database().query<LibraryGame>(`
        WITH saved AS (
            UPDATE library_games SET name = $2, revision = revision + 1
            WHERE id = $1 AND revision = $4 AND ${validOwners} RETURNING id, name, revision
        ), removed AS (
            DELETE FROM library_owners USING saved
            WHERE game_id = saved.id AND NOT (player_id = ANY($3::text[]))
        ), owners AS (
            INSERT INTO library_owners (game_id, player_id)
            SELECT saved.id, player_id FROM saved CROSS JOIN unnest($3::text[]) AS owner(player_id)
            ON CONFLICT (game_id, player_id) DO NOTHING
        )
        SELECT id, name, revision, $3::text[] AS "ownerIds" FROM saved
    `, [game.id, game.name, game.ownerIds, revision]);
    if (!saved) {
        response.status(409).json({ error: "El joc s'ha modificat o eliminat. Torna a obrir l'edició." });
        return;
    }
    response.json(saved);
});

libraryRouter.delete("/:id", async (request, response) => {
    const revision = getRevision(request.get("If-Match"));
    if (!isId(request.params.id) || !revision) {
        response.status(400).json({ error: "Les dades del joc no són vàlides." });
        return;
    }

    const { rowCount } = await database().query(
        "DELETE FROM library_games WHERE id = $1 AND revision = $2",
        [request.params.id, revision],
    );
    if (!rowCount) {
        response.status(409).json({ error: "El joc s'ha modificat o eliminat. Actualitza la llista." });
        return;
    }
    response.sendStatus(204);
});

const handleLibraryError: ErrorRequestHandler = (error, _request, response, next) => {
    if (error.code === "23505") {
        response.status(409).json({ error: "Aquest joc ja és a la ludoteca." });
    } else if (error.code === "23503") {
        response.status(400).json({ error: "Algun dels jugadors seleccionats ja no existeix." });
    } else {
        next(error);
    }
};

libraryRouter.use(handleLibraryError);
