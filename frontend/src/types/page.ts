import type { GameId } from "../data/games";

export type Page = "games" | "ranking" | "players" | "library" | "paperera" | GameId | `${GameId}/nova`;
