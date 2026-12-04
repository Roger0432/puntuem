import type { Player } from "../../types/player";
import "./RankingPage.css";

type RankingPageProps = {
    players: Player[];
    wins: Record<string, number>;
    onViewPhoto: (player: Player) => void;
};

export function RankingPage({ players, wins, onViewPhoto }: RankingPageProps) {
    const first = players[0];
    const high = first ? wins[first.id] : 0;
    const leader = high > 0 && !players.slice(1).some((player) => wins[player.id] === high) ? first : null;
    const number = new Intl.NumberFormat("ca");

    return (
        <section className="ranking-page" id="ranking" aria-labelledby="ranking-title">
            <header className="ranking-heading">
                <h1 id="ranking-title">Rànquing</h1>
                <p>Victòries en partides acabades</p>
            </header>
            {leader && (
                <div className="ranking-leader">
                    <button className="leader-photo" type="button" onClick={() => onViewPhoto(leader)}
                        aria-label={`Amplia la foto de ${leader.name}`}>
                        <img src={leader.avatar} alt="" />
                    </button>
                    <div className="leader-info">
                        <span>Al capdavant</span>
                        <strong>{leader.name}</strong>
                    </div>
                    <div className="leader-total"><strong>{number.format(high)}</strong><span>{high === 1 ? "victòria" : "victòries"}</span></div>
                </div>
            )}
            {high === 0 && <p className="ranking-empty">Encara no s’ha acabat cap partida.</p>}
            {players.length > 0 && (
                <ol className="ranking-table" aria-label="Classificació per victòries">
                    {players.map((player) => {
                        const winsCount = wins[player.id];
                        const position = players.findIndex((entry) => wins[entry.id] === winsCount) + 1;
                        return (
                            <li className="ranking-entry" key={player.id} data-podium={high > 0 && position <= 3 ? position : undefined}>
                                <span className="rank-place">{high === 0 ? "—" : position}</span>
                                <button className="rank-photo" type="button" onClick={() => onViewPhoto(player)}
                                    aria-label={`Amplia la foto de ${player.name}`}>
                                    <img src={player.avatar} alt="" loading="lazy" />
                                </button>
                                <span className="rank-name">{player.name}</span>
                                <strong className="rank-wins">{number.format(winsCount)}
                                    <span className="visually-hidden"> {winsCount === 1 ? "victòria" : "victòries"}</span>
                                </strong>
                                <span className="rank-bar" aria-hidden="true">
                                    {high > 0 && <span style={{ width: `${winsCount / high * 100}%` }} />}
                                </span>
                            </li>
                        );
                    })}
                </ol>
            )}
        </section>
    );
}
