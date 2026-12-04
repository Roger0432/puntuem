import pg from "pg";

let pool: pg.Pool | undefined;

export function database() {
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
