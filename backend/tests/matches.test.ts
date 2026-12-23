import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import app from "../app.ts";
import { setLocalDatabase } from "../database.ts";
import { seedDatabase } from "../seed.ts";
import type { AppData, SavedMatch, TrashedMatch, PlayerStats, LibraryGame } from "../domain/contracts.ts";

test("Partides, paperera i perfils", async (t) => {
    const db = await PGlite.create();
    t.after(() => db.close());
    await db.transaction(seedDatabase);
    setLocalDatabase({
        async query<Row extends Record<string, unknown>>(sql: string, values?: unknown[]) {
            const { rows, affectedRows } = await db.query<Row>(sql, values);
            return { rows, rowCount: affectedRows ?? null };
        },
    });
    const server = app.listen(0, "127.0.0.1");
    t.after(() => { server.close(); });
    await once(server, "listening");
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    const url = `http://127.0.0.1:${address.port}/api`;

    async function request<T>(path: string, method = "GET", status = 200, revision?: number, body?: unknown): Promise<T> {
        const response = await fetch(url + path, {
            method,
            headers: {
                "Content-Type": "application/json",
                ...(revision !== undefined ? { "If-Match": `"${revision}"` } : method === "PUT" ? { "If-None-Match": "*" } : {}),
            },
            body: JSON.stringify(body),
        });
        const text = await response.text();
        assert.equal(response.status, status, `${method} ${path} · ${text}`);
        return text ? JSON.parse(text) : undefined;
    }

    const playerIds = ["bernat", "bonet"];
    const path = "/games/bang/matches/test";
    const match = {
        id: "test", playerIds, createdAt: new Date().toISOString(),
        rounds: [{ id: "first", scores: { bernat: 1, bonet: 0 } }],
    };

    await t.test("Una partida eliminada deixa de comptar i es recupera intacta", async () => {
        const saved = await request<SavedMatch>(path, "PUT", 201, undefined, match);
        const stats = await request<PlayerStats[]>("/statistics");
        assert.equal(stats.find((row) => row.playerId === "bernat")?.wins, 1);
        await request(path, "DELETE", 409, 99);
        await request(path, "DELETE", 204, saved.revision);
        assert.deepEqual((await request<AppData>("/data")).matches, []);
        assert.deepEqual(await request("/statistics"), []);
        const trash = await request<TrashedMatch[]>("/trash");
        assert.equal(trash.length, 1);
        assert.equal(trash[0].revision, saved.revision + 1);
        await request(path, "PUT", 409, trash[0].revision, match);
        await request(path + "/restore", "POST", 409, saved.revision);
        const restored = await request<SavedMatch>(path + "/restore", "POST", 200, trash[0].revision);
        assert.deepEqual(restored, { ...saved, revision: saved.revision + 2 });
        assert.deepEqual(await request("/trash"), []);
        assert.deepEqual(await request("/statistics"), stats);
        await request(path + "/restore", "POST", 409, restored.revision);
    });

    await t.test("Només es pot eliminar definitivament la revisió actual d’una partida a la paperera", async () => {
        const purge = "/trash/bang/test-purge";
        const original = path + "-purge";
        await request(original, "PUT", 201, undefined, { ...match, id: "test-purge" });
        await request(purge, "DELETE", 409, 1);
        await request(original, "DELETE", 204, 1);
        await request(purge, "DELETE", 400);
        await request(purge, "DELETE", 409, 1);
        await request(purge, "DELETE", 204, 2);
        assert.deepEqual(await request("/trash"), []);
        await request(original + "/restore", "POST", 409, 2);
        assert.equal((await request<AppData>("/data")).matches.length, 1);
    });

    await t.test("La portada d’un joc nou ignora les expansions i accepta accents", async (t) => {
        await request("/library", "POST", 201, undefined, { id: "cover-test", name: "Catán", ownerIds: [] });
        const localFetch = globalThis.fetch;
        t.mock.method(globalThis, "fetch", async (input: URL | string, options?: RequestInit) => {
            if (input instanceof URL && input.hostname === "juegosdelamesaredonda.com") {
                assert.equal(input.searchParams.get("s"), "Catán");
                return new Response('<img src="/1-home_default/catan-expansion.jpg"><img src="/2-home_default/los-colonos-de-catan-edicion-2015.jpg">');
            }
            return localFetch(input, options);
        });
        const result = await fetch(url + "/library/cover-test/cover", { redirect: "manual" });
        assert.equal(result.status, 302);
        assert.equal(result.headers.get("location"), "https://juegosdelamesaredonda.com/2-home_default/los-colonos-de-catan-edicion-2015.jpg");
        await request("/library/cover-test", "DELETE", 204, 1);
    });

    await t.test("Eliminar un perfil no trenca les partides i impedeix noves assignacions", async () => {
        const game = { id: "game1", name: "Joc", ownerIds: playerIds };
        await request("/library", "POST", 201, undefined, game);
        await request("/players/bernat", "DELETE", 409, 12);
        await request("/players/bernat", "DELETE", 200, 1);
        await db.transaction(seedDatabase);
        const data = await request<AppData>("/data");
        assert.ok(!data.players.some((player) => player.id === "bernat"));
        assert.equal(data.formerPlayers[0].name, "Bernat");
        assert.deepEqual(data.matches[0].playerIds, playerIds);
        assert.deepEqual((await request<LibraryGame[]>("/library"))[0].ownerIds, ["bonet"]);
        assert.deepEqual((await request<PlayerStats[]>("/statistics")).map((stat) => stat.playerId), ["bonet"]);
        await request("/library", "POST", 400, undefined, { ...game, id: "game2", name: "Joc 2" });
        await request("/library/game1", "PUT", 409, 2, game);
        await request("/players/bernat", "PUT", 409, 2, { name: "Un altre nom" });
        await request(path, "PUT", 200, data.matches[0].revision, match);
        await request(path + "-new", "PUT", 400, undefined, { ...match, id: "test-new" });
    });

    await t.test("Una ronda en curs conserva la fase i les apostes en passar per la paperera", async () => {
        const skullPath = "/games/skull-king/matches/skull";
        const round = { id: "r1", skullKingPhase: "bids", bids: { bonet: 1, uri: 0 },
            bidHits: { bonet: true, uri: true }, scores: { bonet: null, uri: null } };
        const skull = { ...match, id: "skull", playerIds: ["bonet", "uri"], rounds: [round] };
        await request(skullPath, "PUT", 201, undefined, skull);
        await request(skullPath, "DELETE", 204, 1);
        const saved = await request<SavedMatch>(skullPath + "/restore", "POST", 200, 2);
        assert.deepEqual(saved.rounds, [round]);
        await request(skullPath, "PUT", 400, 3, { ...skull, rounds: [{ ...round, skullKingPhase: "unknown" }] });
    });
});
