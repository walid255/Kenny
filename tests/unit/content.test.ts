import test from "node:test";
import assert from "node:assert/strict";
import * as seed from "../../src/seed.ts";
import { intlPhone, markdown, slugify, tidyPlate } from "../../src/util.ts";
import { openingHours } from "../../src/seo.ts";
import { hashPassword, verifyPassword } from "../../src/auth.ts";

test("page text has no raw HTML, unsafe links or second h1", () => {
  const html = markdown("# Title\n\n<script>alert(1)</script>\n\n[x](javascript:alert(1)) [y](//evil.test) ![a](https://evil.test/p.png)");
  assert.ok(!/<script|javascript:|href="\/\/|<h1|<img/.test(html), html);
  assert.match(html, /<h2 id="title">/);
});
test("starting content has no long dashes and no filler", () => {
  const all = JSON.stringify(seed);
  assert.ok(!/[\u2013\u2014]/.test(all));
  assert.ok(!/lorem|ipsum|tbd|xxx|placeholder/i.test(all));
});
test("search titles and descriptions are unique and a sensible length", () => {
  const items = [...seed.pages, ...seed.posts];
  for (const key of ["meta_title", "meta_description"] as const) assert.equal(new Set(items.map((i) => i[key])).size, items.length);
  for (const i of items) { assert.ok(i.meta_title.length <= 70, i.meta_title); assert.ok(i.meta_description.length >= 90 && i.meta_description.length <= 170, `${i.slug} ${i.meta_description.length}`); }
});
test("starting rates agree with their own mean", () => {
  for (const [code, buy, sell, mean] of seed.firstRates) assert.ok(Math.abs((buy + sell) / 2 - mean) < 0.001, code);
});
test("tidies plates and phone numbers", () => {
  assert.equal(tidyPlate("t123abc"), "T 123 ABC");
  assert.equal(tidyPlate("MC 456-DEF"), "MC 456 DEF");
  assert.equal(intlPhone("0712 345 678"), "255712345678");
  assert.equal(intlPhone("+255 712 345 678"), "255712345678");
  assert.equal(slugify("Renew Your Policy: What's new?"), "renew-your-policy-whats-new");
});
test("opening hours for search engines", () => {
  assert.deepEqual(openingHours("Mon to Fri 08:00 to 17:00\nSaturday: 9:00 - 13:00\nClosed on holidays"), ["Mo-Fr 08:00-17:00", "Sa 09:00-13:00"]);
});
test("passwords are checked correctly", async () => {
  const h = await hashPassword("a long password");
  assert.ok(await verifyPassword("a long password", h));
  assert.ok(!(await verifyPassword("a wrong password", h)));
  assert.ok(!(await verifyPassword("anything", null)));
});
