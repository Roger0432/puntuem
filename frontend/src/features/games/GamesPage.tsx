import type { Game } from "../../data/games";
import type { SavedMatch } from "../../../../backend/domain/contracts.ts";
import { isMatchFinished } from "../score-game/model";
import "./GamesPage.css";
import { useRef, useState } from "react";
import { ApiError, gameRequestFormUrl, requestGame } from "../../data/api";

function GameArrow() {
    return (
        <span className="game-arrow" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"
                strokeLinecap="round" strokeLinejoin="round">
                <path d="m9 5 7 7-7 7" />
            </svg>
        </span>
    );
}

function RequestCard() {
    const dialog = useRef<HTMLDialogElement>(null);
    const [status, setStatus] = useState<"idle" | "sending" | "sent" | "manual">("idle");
    const [error, setError] = useState("");
    const sending = status === "sending";
    return <>
        <button type="button" className="game-card request-card" onClick={() => {
            setStatus("idle");
            setError("");
            dialog.current?.showModal();
        }}>
            <span className="request-plus" aria-hidden="true">+</span>
            <span className="game-info">Demana un joc</span>
            <GameArrow />
        </button>
        <dialog ref={dialog} className="request-dialog" aria-labelledby="request-title"
            onCancel={event => { if (sending) event.preventDefault(); }}>
            <h2 id="request-title">Demana un joc</h2>
            {status === "sent" ? <>
                <p role="status">Sol·licitud enviada. Gràcies per la proposta!</p>
                <button className="control primary" autoFocus onClick={() => dialog.current?.close()}>Tanca</button>
            </> : <form method="post" action={gameRequestFormUrl} onSubmit={async event => {
                if (status === "manual") return;
                event.preventDefault();
                if (sending) return;
                const fields = new FormData(event.currentTarget);
                setError("");
                setStatus("sending");
                try {
                    await requestGame(String(fields.get("name")), String(fields.get("game")));
                    setStatus("sent");
                } catch (reason) {
                    if (!(reason instanceof ApiError) || reason.status >= 500) {
                        setStatus("manual");
                        return;
                    }
                    setError((reason as Error).message);
                    setStatus("idle");
                }
            }}>
                <label>Quin joc vols afegir?
                    <input className="control" name="game" required maxLength={80} pattern=".*\S.*" disabled={sending} />
                </label>
                <label>El teu nom
                    <input className="control" name="name" required maxLength={50} pattern=".*\S.*" disabled={sending} />
                </label>
                {status === "manual" ? <small role="status">No hem rebut confirmació. Continua a FormSubmit per completar l’enviament amb les mateixes dades.</small>
                    : <small>FormSubmit enviarà el teu nom i el joc al Roger.</small>}
                {error && <span role="alert" className="error-message">{error}</span>}
                <div>
                    <button className="control secondary" disabled={sending} type="button" onClick={() => dialog.current?.close()}>Cancel·la</button>
                    <button className="control primary" disabled={sending}>{sending ? "Enviant…" : status === "manual" ? "Continua a FormSubmit" : "Envia la sol·licitud"}</button>
                </div>
            </form>}
        </dialog>
    </>;
}

export function GamesPage({ games, matches }: { games: Game[]; matches: SavedMatch[] }) {
    return (
        <section className="games-panel" id="jocs" aria-labelledby="games-title">
            <header className="games-intro">
                <h1 id="games-title">Marcador de jocs</h1>
                <p>Anota les puntuacions i consulta el rànquing.</p>
            </header>
            <div className="games-grid">
                {games.map((game) => {
                    const open = matches.filter((match) =>
                        match.gameId === game.id && !isMatchFinished(match, game.scoreLimit),
                    ).length;
                    return (
                        <a className="game-card" href={`#${game.id}`} key={game.id}>
                            <img className="game-cover" src={game.cover} alt="" />
                            <div className="game-info">
                                <h2>{game.name}</h2>
                                {open > 0 && <span className="game-progress">{open} {open === 1 ? "partida en curs" : "partides en curs"}</span>}
                            </div>
                            <GameArrow />
                        </a>
                    );
                })}
                <RequestCard />
            </div>
        </section>
    );
}
