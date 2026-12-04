import { postgres } from "./database.ts";
import { seedDatabase } from "./seed.ts";

const pool = postgres();
const client = await pool.connect();
try {
    await client.query("BEGIN");
    await seedDatabase({
        exec: (sql) => client.query(sql),
        query: (sql, values) => client.query(sql, values),
    });
    await client.query("COMMIT");
    console.log("Esquema, catàleg i jugadors inicials preparats.");
} catch (error) {
    await client.query("ROLLBACK");
    throw error;
} finally {
    client.release();
    await pool.end();
}
