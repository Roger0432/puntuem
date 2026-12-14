import { Analytics } from "@vercel/analytics/react";
import { useEffect, useState } from "react";
import { AvatarLightbox } from "./components/AvatarLightbox";
import { AppHeader } from "./components/AppHeader";
import { games as initialGames } from "./data/games";
import { useAppData } from "./data/useAppData";
import { GamesPage } from "./features/games/GamesPage";
import { LibraryPage } from "./features/library/LibraryPage";
import { PlayersPage } from "./features/players/PlayersPage";
import { RankingPage } from "./features/ranking/RankingPage";
import { getGlobalRanking } from "./features/ranking/model";
import { ScoreGamePage } from "./features/score-game/ScoreGamePage";
import { NewMatchPage } from "./features/score-game/NewMatchPage";
import { TrashPage } from "./features/score-game/TrashPage";
import type { Page } from "./types/page";
import type { Player } from "./types/player";

function pageFromHash(): Page {
    if (window.location.hash === "#ranking") return "ranking";
    if (window.location.hash === "#jugadors") return "players";
    if (window.location.hash === "#ludoteca") return "library";
    if (window.location.hash === "#paperera") return "paperera";
    const setup = initialGames.find((game) => window.location.hash === `#${game.id}/nova`);
    if (setup) return `${setup.id}/nova`;
    return initialGames.find((game) => window.location.hash === `#${game.id}`)?.id ?? "games";
}

function initialTheme() {
    try {
        const saved = localStorage.getItem("puntuem.theme");
        if (saved === "dark" || saved === "light") return saved;
    } catch {
        // The system preference still works without browser storage.
    }
    return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function App() {
    const [page, setPage] = useState<Page>(pageFromHash);
    // Hash navigation needs explicit paths for Vercel page views.
    const analyticsPath = page === "games" ? "/" : page === "players" ? "/jugadors"
        : page === "library" ? "/ludoteca" : `/${page}`;
    const [activeMatchId, setActiveMatchId] = useState<string | null>(null);
    const [selectedPlayer, setSelectedPlayer] = useState<Player | null>(null);
    const [theme, setTheme] = useState(initialTheme);
    const store = useAppData();
    const { data } = store;
    const games = data?.games ?? initialGames;
    const game = games.find((item) => item.id === page);
    const setup = games.find((item) => `${item.id}/nova` === page);
    const matches = data?.matches ?? [];
    const inMatch = !!game && matches.some((item) => item.gameId === game.id && item.id === activeMatchId);
    const players = data?.players ?? [];
    const ranking = page === "ranking" && data ? getGlobalRanking(players, games, matches) : null;

    useEffect(() => {
        function updatePage() {
            setPage(pageFromHash());
            setActiveMatchId(null);
            window.scrollTo({ top: 0, behavior: "instant" });
        }
        window.addEventListener("hashchange", updatePage);
        return () => window.removeEventListener("hashchange", updatePage);
    }, []);

    useEffect(() => {
        document.documentElement.dataset.theme = theme;
        try {
            localStorage.setItem("puntuem.theme", theme);
        } catch {
            // The chosen theme remains active in this tab.
        }
    }, [theme]);

    return (
        <div className="app-shell">
            {import.meta.env.PROD && <Analytics route={analyticsPath} path={analyticsPath} />}
            {!inMatch && !setup && <AppHeader page={page} dark={theme === "dark"} onToggleTheme={() =>
                setTheme((current) => current === "dark" ? "light" : "dark")} />}
            <main className={`page-content${inMatch || setup ? " match-content" : ""}`} id="inici">
                {store.loadError && (
                    <div className="app-notice">
                        <p role="alert">{store.loadError}</p>
                        <button className="control secondary" disabled={store.loading} onClick={() => void store.refresh()}>Torna-ho a provar</button>
                    </div>
                )}
                {store.loading && !data && <p className="app-notice" role="status">S'estan carregant les dades…</p>}
                {store.saveError && <p className="app-notice error-message" role="alert">{store.saveError}</p>}
                {page === "games" && <GamesPage games={games} matches={matches} />}
                {setup && data && <NewMatchPage key={setup.id} game={setup} players={players} onStart={async (match) => {
                    await store.createMatch(setup.id, match);
                    if (pageFromHash() !== page) return;
                    window.history.replaceState(null, "", `#${setup.id}`);
                    setPage(setup.id);
                    setActiveMatchId(match.id);
                    window.scrollTo({ top: 0, behavior: "instant" });
                }} />}
                {game && <ScoreGamePage key={game.id} game={game} store={store}
                    activeId={activeMatchId} onActiveChange={setActiveMatchId} onViewPhoto={setSelectedPlayer} />}
                {page === "paperera" && data && <TrashPage games={games} players={[...players, ...data.formerPlayers]}
                    onRestore={store.recoverMatch} />}
                {page === "players" && data && (
                    <PlayersPage players={players} onViewPhoto={setSelectedPlayer} onSave={store.editPlayer}
                        onDelete={store.deletePlayer} />
                )}
                {page === "library" && data && <LibraryPage players={players} />}
                {ranking && <RankingPage players={ranking.rankedPlayers} wins={ranking.wins} onViewPhoto={setSelectedPlayer} />}
            </main>
            {selectedPlayer && <AvatarLightbox player={selectedPlayer} onClose={() => setSelectedPlayer(null)} />}
        </div>
    );
}

export default App;
