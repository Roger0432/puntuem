import type { SavedMatch } from "../../../../backend/domain/contracts.ts";
import type { Game } from "../../data/games";
import type { Player } from "../../types/player";
import { getMatchWinners } from "../score-game/model";

export function getGlobalRanking(players: Player[], games: Game[], matches: SavedMatch[]) {
    const wins = Object.fromEntries(players.map((player) => [player.id, 0])) as Record<string, number>;
    const limits = new Map(games.map((game) => [game.id, game.scoreLimit]));
    for (const match of matches) {
        for (const winner of getMatchWinners(match, players, limits.get(match.gameId))) {
            wins[winner.id]++;
        }
    }
    const rankedPlayers = [...players].sort(
        (first, second) =>
            wins[second.id] - wins[first.id] || first.name.localeCompare(second.name, "ca"),
    );
    return { rankedPlayers, wins };
}
