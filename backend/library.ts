import { Router } from "express";
import type { ErrorRequestHandler } from "express";
import { findCover } from "./coverLookup.ts";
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

type Cover = { image: Buffer; type: string };

async function fillCover(game: Pick<LibraryGame, "id" | "name">) {
    const cover = await findCover(game.name);
    if (!cover) return;
    // A rename or deletion during the lookup must not attach an outdated cover.
    await database().query(
        `UPDATE library_games SET cover_image = $3, cover_type = $4
         WHERE id = $1 AND name = $2 AND cover_image IS NULL`,
        [game.id, game.name, cover.image, cover.type],
    ).catch(() => console.warn("No s’ha pogut desar la portada del joc", game.id));
    return cover;
}

libraryRouter.get("/:id/cover", async (request, response) => {
    if (!isId(request.params.id)) return response.sendStatus(400);
    const { rows: [game] } = await database().query<Pick<LibraryGame, "id" | "name"> & Partial<Cover>>(
        "SELECT id, name, cover_image AS image, cover_type AS type FROM library_games WHERE id = $1",
        [request.params.id],
    );
    if (!game) return response.sendStatus(404);
    const cover = game.image && game.type ? game : await fillCover(game);
    if (!cover?.image || !cover.type) return response.sendStatus(404);
    response.set("Cache-Control", "public, max-age=86400").type(cover.type).send(Buffer.from(cover.image));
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
    await fillCover(saved);
    response.status(201).json(saved);
});

libraryRouter.put("/:id", async (request, response) => {
    const game = parseLibraryGame(request.body);
    const revision = getRevision(request.get("If-Match"));
    if (!game || game.id !== request.params.id || !revision) {
        response.status(400).json({ error: "Les dades del joc no són vàlides." });
        return;
    }

    const { rows: [saved] } = await database().query<LibraryGame & { missing: boolean }>(`
        WITH saved AS (
            UPDATE library_games SET name = $2, revision = revision + 1,
                cover_image = CASE WHEN name = $2 THEN cover_image END,
                cover_type = CASE WHEN name = $2 THEN cover_type END
            WHERE id = $1 AND revision = $4 AND ${validOwners} RETURNING id, name, revision, cover_image IS NULL AS missing
        ), removed AS (
            DELETE FROM library_owners USING saved
            WHERE game_id = saved.id AND NOT (player_id = ANY($3::text[]))
        ), owners AS (
            INSERT INTO library_owners (game_id, player_id)
            SELECT saved.id, player_id FROM saved CROSS JOIN unnest($3::text[]) AS owner(player_id)
            ON CONFLICT (game_id, player_id) DO NOTHING
        )
        SELECT id, name, revision, missing, $3::text[] AS "ownerIds" FROM saved
    `, [game.id, game.name, game.ownerIds, revision]);
    if (!saved) {
        response.status(409).json({ error: "El joc s'ha modificat o eliminat. Torna a obrir l'edició." });
        return;
    }
    const { missing, ...updated } = saved;
    if (missing) await fillCover(updated);
    response.json(updated);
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
