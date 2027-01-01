// Reads a saved copy of the Bank of Tanzania page: node tests/live-rates.ts page.html
import { readFileSync } from "node:fs";
import { parseBotTable } from "../src/rates.ts";
const rates = parseBotTable(readFileSync(process.argv[2], "utf8"));
console.table(rates);
