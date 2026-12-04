import pg from "pg";

type Database = {
    query: <Row extends pg.QueryResultRow = pg.QueryResultRow>(sql: string, values?: unknown[]) => Promise<{
        rows: Row[];
        rowCount: number | null;
    }>;
};

let pool: pg.Pool | undefined;
let localDatabase: Database | undefined;

export function setLocalDatabase(database: Database) {
    localDatabase = database;
}

export function postgres() {
    if (!pool) {
        const connectionString = process.env.DATABASE_URL;
        if (!connectionString) throw new Error("Falta DATABASE_URL");
        pool = new pg.Pool({
            connectionString,
            max: 4,
            connectionTimeoutMillis: 5000,
            idleTimeoutMillis: 10000,
            allowExitOnIdle: true,
        });
        pool.on("error", (error) => console.error("Connexió Postgres:", error.name));
    }
    return pool;
}

export function database(): Database {
    return localDatabase ?? postgres();
}
