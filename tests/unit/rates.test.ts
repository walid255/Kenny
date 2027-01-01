import test from "node:test";
import assert from "node:assert/strict";
import { currentRates, formatRate, parseBotTable, parseTradeDate } from "../../src/rates.ts";

const row = (n: number, code: string, buy: string, sell: string, mean: string, date = "01-Jan-27") =>
  `<tr><td>${n}</td><td> <b>${code}</b>&nbsp;</td><td class="x">${buy}</td><td>${sell}</td><td>${mean}</td><td>${date}</td></tr>`;
const page = (rows: string) => `<table><thead><tr><th>S/NO</th><th>Sarafu</th><th>Kununua</th><th>Kuuza</th><th>Wastani</th><th>Tarehe</th></tr></thead><tbody>${rows}</tbody></table>`;

test("reads rows, thousands separators and the trade date", () => {
  const [usd, kes] = parseBotTable(page(row(1, "USD", "2,769.8119", "2,797.51", "2,783.6609") + row(2, "KES", "21.2899", "21.5028", "21.3963")));
  assert.deepEqual(usd, { code: "USD", buy: 2769.8119, sell: 2797.51, mean: 2783.6609, trade_date: "2027-01-01" });
  assert.equal(kes.code, "KES");
});
test("reads rows with no closing tags", () => {
  assert.equal(parseBotTable("<table><tr><td>1<td>USD<td>2769.8119<td>2797.51<td>2783.6609<td>01-Jan-27<tr><td>2<td>EUR<td>2936.0006<td>2965.3606<td>2950.6806<td>01-Jan-27</table>").length, 2);
});
test("refuses rows whose numbers do not agree, such as swapped columns", () => {
  assert.equal(parseBotTable(page(row(1, "USD", "2797.51", "2769.8119", "2783.6609"))).length, 0);
  assert.equal(parseBotTable(page(row(1, "USD", "2769.8119", "2783.6609", "2797.51"))).length, 0);
  assert.equal(parseBotTable(page(row(1, "USD", "abc", "2797.51", "2783.66"))).length, 0);
  assert.equal(parseBotTable(page(row(1, "USD", "2769.8119", "2797.51", "2783.6609", "soon"))).length, 0);
});
test("leaves out gold and unknown codes", () => {
  assert.equal(parseBotTable(page(row(1, "GOLD", "9767021.4479", "9864691.6624", "9815856.5552") + row(2, "XDR", "3700", "3737", "3718.5"))).length, 0);
});
test("gives nothing for an error page", () => assert.deepEqual(parseBotTable("<h1>Service unavailable</h1>"), []));
test("reads the date formats a bank site may use", () => {
  for (const d of ["01-Jan-27", "1 January 2027", "01/01/2027", "2027-01-01T00:00"]) assert.equal(parseTradeDate(d), "2027-01-01");
  assert.equal(parseTradeDate("45-Jan-27"), null);
});
test("shows only the newest table", () => {
  const base = { buy: 1, sell: 1, mean: 1, fetched_at: "" };
  assert.deepEqual(currentRates([{ ...base, code: "KES", trade_date: "2027-01-02" }, { ...base, code: "CAD", trade_date: "2026-12-01" }, { ...base, code: "USD", trade_date: "2027-01-02" }]).map((r) => r.code), ["USD", "KES"]);
});
test("keeps small rates readable", () => { assert.equal(formatRate(0.923), "0.9230"); assert.equal(formatRate(2769.8119), "2,769.81"); });
