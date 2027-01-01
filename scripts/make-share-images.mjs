// Draws the pictures shown when a link is shared, plus the PNG and ICO icons.
// Run with "npm run share-images" after changing a headline. Needs Playwright with Chromium.
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
const { chromium } = createRequire(import.meta.url)("playwright");

const root = new URL("../public/", import.meta.url);
const data = (path, type) => `data:${type};base64,${readFileSync(new URL(path, root)).toString("base64")}`;
const fonts = `@font-face{font-family:Figtree;font-weight:300 900;src:url(${data("fonts/figtree.woff2", "font/woff2")})}`;

const YELLOW = ["#f7c41c", "#1b1a12"], PETROL = ["#06363d", "#ffffff"];
const cards = {
  home: ["Car insurance and money exchange in Kigamboni", PETROL, "both"],
  "about-us": ["One owner, two trades, three counters", PETROL, "both"],
  services: ["Motor insurance and currency exchange", PETROL, "both"],
  "motor-insurance": ["Motor vehicle insurance: compare the cover", YELLOW, "plate"],
  "currency-exchange": ["Bank of Tanzania rates and converter", PETROL, "money"],
  contacts: ["Find us at SIDO and Kisiwani, Kigamboni", YELLOW, "both"],
  faq: ["Questions people ask at the counter", PETROL, "both"],
  advice: ["Advice on motor insurance and changing money", YELLOW, "plate"],
};
const names = { both: "Kenny Lian Insurance, ZENA and GAMBINO Bureau de Change", plate: "Kenny Lian Insurance, SIDO, Kigamboni", money: "ZENA and GAMBINO Bureau de Change, Kigamboni" };
const mark = readFileSync(new URL("favicon.svg", root), "utf8");

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
for (const [file, [title, [bg, ink], kind]] of Object.entries(cards)) {
  const lines = bg === PETROL[0] ? `url(${data("assets/lines.svg", "image/svg+xml")}) 620px -140px/900px no-repeat,` : "";
  await page.setContent(`<style>${fonts}*{box-sizing:border-box;margin:0}body{width:1200px;height:630px;background:${lines}${bg};color:${ink};padding:64px 72px;display:flex;flex-direction:column;justify-content:space-between;font-family:Figtree}
    header{display:flex;align-items:center;gap:22px;font-size:40px;font-weight:800;letter-spacing:-.03em}svg{width:84px;height:84px;flex:none}svg rect{stroke:rgb(255 255 255/.35);stroke-width:${bg === PETROL[0] ? 1.5 : 0}}
    h1{font-size:96px;line-height:1;font-weight:800;letter-spacing:-.04em;max-width:1000px;text-wrap:balance}footer{font-size:29px;font-weight:600}</style><header>${mark}BK Investment</header><h1>${title}</h1><footer>${names[kind]}</footer>`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: new URL(`og/${file}.jpg`, root).pathname, type: "jpeg", quality: 82 });
}
const icon = async (size, style = "") => {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>*{margin:0}svg{display:block;width:${size}px;height:${size}px}${style}</style>${mark}`);
  return page.screenshot({ omitBackground: true });
};
for (const [file, size] of [["apple-touch-icon", 180], ["icon-192", 192], ["icon-512", 512]]) writeFileSync(new URL(`${file}.png`, root), await icon(size));
// Phones cut their own shape out of this one, so the tile fills the square and the letters stay near the middle.
writeFileSync(new URL("icon-maskable.png", root), await icon(512, "body{background:#06363d}svg{transform:scale(.8)}"));
const png = await icon(32);
const head = Buffer.alloc(22);
head.writeUInt16LE(1, 2); head.writeUInt16LE(1, 4); head[6] = 32; head[7] = 32;
head.writeUInt16LE(1, 10); head.writeUInt16LE(32, 12); head.writeUInt32LE(png.length, 14); head.writeUInt32LE(22, 18);
writeFileSync(new URL("favicon.ico", root), Buffer.concat([head, png]));
await browser.close();
