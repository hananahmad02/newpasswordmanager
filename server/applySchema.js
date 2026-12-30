import "dotenv/config";
import { applySchema, pool } from "./db.js";

await applySchema();
console.log("Database schema is up to date.");
await pool.end();
