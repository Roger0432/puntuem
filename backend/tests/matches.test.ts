import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import app from "../app.ts";
import { setLocalDatabase } from "../database.ts";
import { seedDatabase } from "../seed.ts";
import { comparePlayers } from "../domain/player.ts";

test("Els jugadors amb foto apareixen primer, per ordre alfabètic", () => {
    const players = ["Anna", "Pau", "Joan"].map((name, index) => ({
        name, id: name, avatar: index ? "/api/players/" + name + "/avatar" : "/profile-photos/default.svg",
    }));
    assert.deepEqual(players.sort(comparePlayers).map(player => player.name), ["Joan", "Pau", "Anna"]);
});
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

    await t.test("La Cuenta reparteix el compte, valida el desempat i desa la victòria", async () => {
        const path = "/games/la-cuenta/matches/compte";
        await db.query("DELETE FROM games WHERE id = 'la-cuenta'");
        assert.ok((await request<AppData>("/data")).games.some(game => game.id === "la-cuenta"));
        const base = { ...match, id: "compte", playerIds: [...playerIds, "cabra"] };
        const split = { id: "bar1", bill: 101, scores: { bernat: null, bonet: 51, cabra: 51 } };
        const end = { id: "bar2", bill: 900, scores: { bernat: 900, bonet: null, cabra: null } };
        await request(path, "PUT", 400, undefined, { ...base, playerIds, rounds: [] });
        await request(path, "PUT", 400, undefined, { ...base, rounds: [{ ...split, bill: 99 }] });
        await request(path, "PUT", 400, undefined, { ...base, rounds: [split, end] });
        await request(path, "PUT", 400, undefined, { ...base, rounds: [split, { ...end, tieWinner: "bernat" }] });
        const saved = await request<SavedMatch>(path, "PUT", 201, undefined, {
            ...base, rounds: [split, { ...end, tieWinner: "bonet" }],
        });
        assert.equal(saved.gameMode, "la-cuenta");
        assert.equal((await request<PlayerStats[]>("/statistics")).find(row =>
            row.gameId === "la-cuenta" && row.playerId === "bonet")?.wins, 1);
        await request(path, "DELETE", 204, saved.revision);
        await request("/trash/la-cuenta/compte", "DELETE", 204, saved.revision + 1);
    });

    const localFetch = globalThis.fetch;
    await t.test("El formulari conserva el POST i rebutja opcions addicionals", async () => {
        const body = new URLSearchParams({ name: "Roger", game: "Catan" });
        const submit = () => localFetch(url + "/game-requests", { method: "POST", redirect: "manual", body });
        const result = await submit();
        assert.equal(result.status, 307);
        assert.equal(result.headers.get("location"), "https://formsubmit.co/rogercastellacot@gmail.com");
        body.set("_cc", "ignored");
        assert.equal((await submit()).status, 400);
    });
    await t.test("Valida la sol·licitud i envia només el joc i el nom al destinatari fix", async context => {
        const messages: unknown[] = [];
        context.mock.method(globalThis, "fetch", async (input: string, init?: RequestInit) => {
            if (input.startsWith(url)) return localFetch(input, init);
            assert.equal(input, "https://formsubmit.co/ajax/rogercastellacot@gmail.com");
            messages.push(JSON.parse(String(init?.body)));
            return Response.json({ success: "true" });
        });
        const send = (name: string, status: number) => request("/game-requests", "POST", status, undefined,
            { name, game: " Catan ", _cc: "ignored" });
        await send(" ", 400);
        await send(" Laia ", 204);
        await send("Laia", 429);
        assert.deepEqual(messages, [{ _subject: "Puntuem · Nova sol·licitud de joc", Joc: "Catan", "Sol·licitant": "Laia" }]);
    });
    const image = Buffer.from([255, 216, 255, 224, 255, 217]);
    let downloads = 0;
    t.mock.method(globalThis, "fetch", async (input: URL | string, options?: RequestInit) => {
        if (String(input).startsWith(url + "/")) return localFetch(input, options);
        if (input instanceof URL && input.hostname === "juegosdelamesaredonda.com" && input.searchParams.get("s") === "Catán") {
            return new Response('<img src="/1-home_default/catan-expansion.jpg"><img src="/2-home_default/los-colonos-de-catan-edicion-2015.jpg">');
        }
        if (input === "https://juegosdelamesaredonda.com/2-home_default/los-colonos-de-catan-edicion-2015.jpg" ||
            input === "https://juegosdelamesaredonda.com/73348-home_default/skull-king-pack-de-expansion.jpg") {
            downloads++;
            return new Response(image, { headers: { "Content-Type": "image/jpeg" } });
        }
        throw new Error("Catàleg no disponible");
    });

    await t.test("Desa la imatge en crear el joc, la conserva en canviar propietaris i la retira en canviar de títol", async () => {
        const game = { id: "cover-test", name: "Catán", ownerIds: [] };
        await request("/library", "POST", 201, undefined, game);
        assert.equal(downloads, 1);
        await request("/library/cover-test", "PUT", 200, 1, { ...game, ownerIds: playerIds });
        const result = await fetch(url + "/library/cover-test/cover");
        assert.equal(result.headers.get("content-type"), "image/jpeg");
        assert.deepEqual(Buffer.from(await result.arrayBuffer()), image);
        assert.equal(downloads, 1);
        await request("/library/cover-test", "PUT", 200, 2, { ...game, name: "Joc desconegut" });
        assert.equal((await fetch(url + "/library/cover-test/cover")).status, 404);
        await request("/library/cover-test", "DELETE", 204, 3);
    });

    await t.test("Completa la portada d’una expansió ja existent una sola vegada", async () => {
        await db.query("INSERT INTO library_games (id, name) VALUES ('old', 'Expansió Skull King')");
        const before = downloads;
        for (let i = 0; i < 2; i++) {
            const result = await fetch(url + "/library/old/cover");
            assert.deepEqual(Buffer.from(await result.arrayBuffer()), image);
        }
        assert.equal(downloads, before + 1);
        await request("/library/old", "DELETE", 204, 1);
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
