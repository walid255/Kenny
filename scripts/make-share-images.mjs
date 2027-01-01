// Draws the pictures shown when a link is shared, plus the PNG and ICO icons.
// Run with "npm run share-images" after changing a headline. Needs Playwright with Chromium.
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
const { chromium } = createRequire(import.meta.url)("playwright");

const root = new URL("../public/", import.meta.url);
const data = (path, type) => `data:${type};base64,${readFileSync(new URL(path, root)).toString("base64")}`;
const font = (family, weight, file) => `@font-face{font-family:${family};font-weight:${weight};src:url(${data(`fonts/${file}.woff2`, "font/woff2")})}`;
const fonts = font("Semi", 700, "barlow-semi-condensed-latin-700") + font("Body", 600, "barlow-latin-600") + font("Plate", 600, "barlow-condensed-latin-600");

const YELLOW = ["#f7c41c", "#1b1a12"], PETROL = ["#0a4a55", "#ffffff"];
const cards = {
  home: ["Car insurance and money exchange in Kigamboni", YELLOW, "both"],
  "about-us": ["One owner, two trades, three counters", PETROL, "both"],
  services: ["Motor insurance and currency exchange", PETROL, "both"],
  "motor-insurance": ["Motor vehicle insurance: compare the cover", YELLOW, "plate"],
  "currency-exchange": ["Bank of Tanzania rates and converter", PETROL, "money"],
  contacts: ["Find us at SIDO and Kisiwani, Kigamboni", YELLOW, "both"],
  faq: ["Questions people ask at the counter", PETROL, "both"],
  advice: ["Advice on motor insurance and changing money", YELLOW, "plate"],
};
const names = { both: "Kenny Lian Insurance. ZENA and GAMBINO Bureau de Change.", plate: "Kenny Lian Insurance, SIDO, Kigamboni", money: "ZENA and GAMBINO Bureau de Change, Kigamboni" };
const mark = readFileSync(new URL("favicon.svg", root), "utf8");

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
for (const [file, [title, [bg, ink], kind]] of Object.entries(cards)) {
  await page.setContent(`<style>${fonts}*{box-sizing:border-box;margin:0}body{width:1200px;height:630px;background:${bg};color:${ink};padding:64px 72px;display:flex;flex-direction:column;justify-content:space-between;border-bottom:36px solid;border-image:repeating-linear-gradient(90deg,#15130c 0 100px,#f4f4ee 100px 200px) 36}
    h1{font:700 104px/.98 Semi;letter-spacing:-.01em;max-width:1000px;text-wrap:balance}footer{display:flex;align-items:center;gap:24px;font:600 31px/1.2 Body}svg{width:76px;height:76px;flex:none;border:3px solid ${ink};border-radius:10px}</style><h1>${title}</h1><footer>${mark}${names[kind]}</footer>`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: new URL(`og/${file}.jpg`, root).pathname, type: "jpeg", quality: 82 });
}
const icon = async (size) => {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>*{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${mark}`);
  return page.screenshot({ omitBackground: true });
};
for (const [file, size] of [["apple-touch-icon", 180], ["icon-192", 192], ["icon-512", 512]]) writeFileSync(new URL(`${file}.png`, root), await icon(size));
const png = await icon(32);
const head = Buffer.alloc(22);
head.writeUInt16LE(1, 2); head.writeUInt16LE(1, 4); head[6] = 32; head[7] = 32;
head.writeUInt16LE(1, 10); head.writeUInt16LE(32, 12); head.writeUInt32LE(png.length, 14); head.writeUInt32LE(22, 18);
writeFileSync(new URL("favicon.ico", root), Buffer.concat([head, png]));
await browser.close();
