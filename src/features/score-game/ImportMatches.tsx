import { useState } from "react";
import { saveMatch } from "../../data/api";
import { readLocalMatches } from "./storage";

export function ImportMatches({ onRefresh }: { onRefresh: () => Promise<void> }) {
    const [{ matches, invalid }] = useState(readLocalMatches);
    const [importing, setImporting] = useState(false);
    const [result, setResult] = useState("");
    const [done, setDone] = useState(false);

    async function importMatches() {
        setImporting(true);
        let copied = 0;
        let existing = 0;
        let failed = 0;
        for (const { gameId, match } of matches) {
            try {
                const saved = await saveMatch(gameId, match);
                if ("id" in saved) copied++;
                else existing++;
            } catch {
                failed++;
            }
        }
        await onRefresh();
        setDone(failed === 0);
        setResult(`Importades: ${copied}. Ja al servidor: ${existing}.${failed ? ` Pendents: ${failed}.` : ""}`);
        setImporting(false);
    }

    if (!matches.length && !invalid) return null;
    return (
        <section className="app-notice import-notice">
            {!done && matches.length > 0 && (
                <button className="control secondary" type="button" disabled={importing} onClick={() => void importMatches()}>
                    {importing ? "Important partides…" : `Importa les partides d’aquest navegador (${matches.length})`}
                </button>
            )}
            {invalid > 0 && <p>S'han trobat dades locals que cal revisar abans de poder-les importar.</p>}
            {result && <p role="status">{result}</p>}
        </section>
    );
}
