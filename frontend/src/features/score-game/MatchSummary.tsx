import { useState } from "react";
import type { Player } from "../../types/player";
import type { ScoreGameMatch } from "../../types/scoreGame";
import { formatMatchDate, getMatchWinners } from "./model";
import "./MatchSummary.css";

const colors = [
    ["#135b9c", "#8bc6f7"], ["#9a4421", "#f7ad82"], ["#236c48", "#8ee2ad"],
    ["#743b95", "#dbadee"], ["#866000", "#ebd27b"], ["#9b365b", "#f3a5bf"],
    ["#006a74", "#81d8e2"], ["#584b53", "#cab7c6"],
];
const numberFormat = new Intl.NumberFormat("ca");
const width = 420;
const height = 220;
const plot = { left: 47, right: 399, top: 16, bottom: 181 };

function getAxis(minimum: number, maximum: number) {
    const roughStep = (maximum - minimum) / 4;
    const magnitude = 10 ** Math.floor(Math.log10(Math.max(roughStep, 1)));
    const step = ([1, 2, 5, 10].find((candidate) => candidate * magnitude >= roughStep) ?? 10) * magnitude;
    const low = Math.floor(minimum / step) * step;
    const high = Math.ceil(maximum / step) * step;
    return { low, high, ticks: Array.from({ length: Math.round((high - low) / step) + 1 }, (_, index) => low + index * step) };
}

function chartData(match: ScoreGameMatch, players: Player[]) {
    let minimum = 0;
    let maximum = 1;
    const series = players.map((player, index) => {
        const values = [0];
        let total = 0;
        for (const round of match.rounds) {
            total += round.scores[player.id] ?? 0;
            minimum = Math.min(minimum, total);
            maximum = Math.max(maximum, total);
            values.push(total);
        }
        return { player, values, colors: colors[index % colors.length] };
    });
    return { series, axis: getAxis(minimum, maximum) };
}

export function MatchSummary({ match, players, scoreLimit }: {
    match: ScoreGameMatch; players: Player[]; scoreLimit: number;
}) {
    const [selected, setSelected] = useState<string | null>(null);
    const winners = getMatchWinners(match, players, scoreLimit);
    const lastRound = match.rounds.length;
    const loveLetter = match.gameMode === "love-letter";
    const { series, axis } = chartData(match, players);
    const x = (round: number) => plot.left + round * (plot.right - plot.left) / lastRound;
    const y = (score: number) => plot.bottom - (score - axis.low) * (plot.bottom - plot.top) / (axis.high - axis.low);
    const step = Math.max(1, Math.ceil(lastRound / 5));
    const roundLabels = [0, ...Array.from({ length: Math.floor((lastRound - 1) / step) }, (_, index) => (index + 1) * step), lastRound];

    return (
        <section className="match-summary surface" aria-labelledby="match-summary-title">
            <header>
                <h2 id="match-summary-title">Resum de la partida</h2>
                <span>{formatMatchDate(match.createdAt)}</span>
            </header>
            {winners.length > 0 && (
                <p className="summary-winner">
                    {winners.length > 1 ? "Empat · " : "Guanya "}
                    <strong>{winners.map((player) => player.name).join(" i ")}</strong>
                </p>
            )}
            <figure className="match-chart">
                <figcaption>{loveLetter ? "Rondes guanyades acumulades" : "Punts acumulats per ronda"}</figcaption>
                <svg viewBox={`0 0 ${width} ${height}`} role="img"
                    aria-label={loveLetter ? "Evolució de les rondes guanyades" : "Evolució dels punts acumulats dels jugadors"}>
                    {axis.ticks.map((score) => (
                        <g key={score} className={score === 0 ? "chart-zero" : undefined}>
                            <line x1={plot.left} x2={plot.right} y1={y(score)} y2={y(score)} />
                            <text x={plot.left - 7} y={y(score)} textAnchor="end" dominantBaseline="central">{numberFormat.format(score)}</text>
                        </g>
                    ))}
                    {roundLabels.map((round) => (
                        <text key={round} x={x(round)} y={199} textAnchor="middle">{round === 0 ? "Inici" : round}</text>
                    ))}
                    <text x={(plot.left + plot.right) / 2} y={217} textAnchor="middle">Ronda</text>
                    {series.map(({ player, values, colors: [light, dark] }) => {
                        const active = selected === player.id;
                        return (
                            <g key={player.id} className="chart-series" data-muted={selected !== null && !active}
                                style={{ "--series-light": light, "--series-dark": dark } as React.CSSProperties}>
                                <polyline points={values.map((score, round) => `${x(round)},${y(score)}`).join(" ")}
                                    strokeWidth={active ? 3.5 : 2.2} />
                                {(selected ? (active ? values.map((value, round) => ({ value, round })) : [])
                                    : [{ value: values[lastRound], round: lastRound }]).map(({ value, round }) => (
                                    <circle key={round} cx={x(round)} cy={y(value)} r={active ? 3.2 : 2.7}>
                                        <title>{player.name} · {value} {loveLetter ? "rondes" : "punts"}</title>
                                    </circle>
                                ))}
                            </g>
                        );
                    })}
                </svg>
                <div className="chart-legend" aria-label="Destaca un jugador">
                    {series.map(({ player, colors: [light, dark] }) => (
                        <button key={player.id} type="button" aria-pressed={selected === player.id}
                            style={{ "--series-light": light, "--series-dark": dark } as React.CSSProperties}
                            onClick={() => setSelected(selected === player.id ? null : player.id)}>
                            <span aria-hidden="true" />{player.name}
                        </button>
                    ))}
                </div>
            </figure>
            <details className="summary-details">
                <summary>{loveLetter ? "Veure victòries per ronda" : "Veure punts per ronda"}</summary>
                <div className="summary-table">
                    <table aria-label={loveLetter ? "Rondes guanyades acumulades per jugador" : "Punts acumulats per jugador i ronda"}>
                        <thead><tr><th scope="col">Jugador</th>
                            {match.rounds.map((round, index) => <th scope="col" key={round.id}>R{index + 1}</th>)}
                        </tr></thead>
                        <tbody>{series.map(({ player, values }) => (
                            <tr key={player.id}><th scope="row">{player.name}</th>
                                {match.rounds.map((round, index) => <td key={round.id}>{values[index + 1]}</td>)}
                            </tr>
                        ))}</tbody>
                    </table>
                </div>
            </details>
        </section>
    );
}
