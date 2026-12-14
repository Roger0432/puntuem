import type { Game, GameId } from "./games.ts";
import type { Player } from "./player.ts";
import type { ScoreGameMatch } from "./scoreGame.ts";

export type SavedMatch = ScoreGameMatch & { gameId: GameId; revision: number };
export type TrashedMatch = Pick<SavedMatch, "id" | "gameId" | "createdAt" | "playerIds" | "revision"> & { deletedAt: string };
export type SavedPlayer = Player & { revision: number };
export type PlayerStats = { gameId: GameId; playerId: string; played: number; wins: number };
export type LibraryGameInput = { id: string; name: string; ownerIds: string[] };
export type LibraryGame = LibraryGameInput & { revision: number };
export type AppData = { games: Game[]; players: SavedPlayer[]; formerPlayers: Player[]; matches: SavedMatch[] };
