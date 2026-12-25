export const gameIds = ["skull-king", "skyjo", "toma-6", "love-letter", "7-wonders", "bang", "la-cuenta"] as const;
export type GameId = (typeof gameIds)[number];

export type Game = {
    id: GameId;
    name: string;
    category: string;
    cover: string;
    available: boolean;
    scoreLimit: number;
    summary: string;
};

export const games: Game[] = [
    {
        id: "skull-king",
        name: "Skull King",
        category: "Cartes · Estratègia",
        cover: "/game-covers/skull-king.jpg",
        available: true,
        scoreLimit: 10,
        summary: "La partida dura 10 rondes. Guanya qui suma més punts. Una aposta encertada suma 20 punts per presa apostada i una de fallada en resta 10. Si apostes zero, sumes o restes 10 punts per número de ronda. Els bonus s'ajusten a cada ronda.",
    },
    {
        id: "skyjo",
        name: "Skyjo",
        category: "Cartes · Familiar",
        cover: "/game-covers/skyjo.jpeg",
        available: true,
        scoreLimit: 100,
        summary: "Intenta acabar cada ronda amb la puntuació més baixa. La partida s'acaba quan algú arriba als 100 punts. Guanya qui n'ha acumulat menys.",
    },
    {
        id: "toma-6",
        name: "Toma 6",
        category: "Cartes · Estratègia",
        cover: "/game-covers/toma-6.jpg",
        available: true,
        scoreLimit: 66,
        summary: "Evita recollir files amb caps de bou, que sumen punts de penalització. La partida s'acaba quan algú arriba als 66 punts. Guanya qui n'ha acumulat menys.",
    },
    {
        id: "love-letter",
        name: "Love Letter",
        category: "Cartes",
        cover: "/game-covers/love-letter.jpg",
        available: true,
        scoreLimit: 6,
        summary: "Cada ronda dona un o dos punts al guanyador. Guanya el primer jugador que arriba a l'objectiu de punts.",
    },
    {
        id: "7-wonders",
        name: "7 Wonders",
        category: "Cartes",
        cover: "/game-covers/7wonders.jpg",
        available: true,
        scoreLimit: 0,
        summary: "Suma els punts de cada jugador al final. Guanya qui té la puntuació més alta.",
    },
    {
        id: "bang",
        name: "Bang!",
        category: "Cartes",
        cover: "/game-covers/bang.jpg",
        available: true,
        scoreLimit: 0,
        summary: "Marca qui ha guanyat la partida.",
    },
    {
        id: "la-cuenta",
        name: "La Cuenta",
        category: "Cartes · Familiar",
        cover: "/game-covers/la-cuenta.jpg",
        available: true,
        scoreLimit: 0,
        summary: "De 3 a 8 jugadors. Resteu cada compte dels estalvis de qui paga. Quan algú es queda sense diners, guanya qui en conserva més.",
    },
];

export function getGameMode(gameId: GameId) {
    if (gameId === "skull-king" || gameId === "love-letter" || gameId === "7-wonders" || gameId === "bang" || gameId === "la-cuenta") return gameId;
    return undefined;
}
