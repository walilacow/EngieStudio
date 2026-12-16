import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { pathToFileURL } from "node:url";
import sharp from "sharp";
import subsetFont from "subset-font";
import { characters } from "../fonts.js";
import loadPages from "../src/_data/pages.js";

const root = path.resolve(import.meta.dirname, "..");
const assets = path.join(root, "src/assets");
const output = path.join(assets, "og");
const chrome = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const run = promisify(execFile);
const signFont = await readFile(path.join(root, "fonts/sign/WDXLLubrifontTC-Regular.ttf"));
const workspace = await mkdtemp(path.join(os.tmpdir(), "engiestudio-"));

const read = async (name) => JSON.parse(await readFile(path.join(root, "src/_data", name), "utf8"));
const inline = async (file) => `data:image/png;base64,${(await sharp(file).resize({ width: 420, withoutEnlargement: true }).png().toBuffer()).toString("base64")}`;
const iconFile = (slug, region) => path.join(assets, "apps", slug, region, "icon-512.webp");

const style = `
  * { box-sizing: border-box; margin: 0; }
  body { width: 1200px; height: 630px; overflow: hidden; font-family: Sign; color: #231815; background: linear-gradient(#a3c1b8 3px, transparent 3px) 0 0 / 60px 32px, linear-gradient(90deg, #a3c1b8 3px, transparent 3px) 0 0 / 60px 32px, #b9d3cb; }
  h1, p { font-weight: 400; line-height: 1.05; }
  h1 { text-wrap: balance; }
  img { display: block; }
  .shop { margin: 50px 60px 0; background: #f6f2e6; box-shadow: 0 14px 0 #0003; }
  .front { display: flex; align-items: center; gap: 48px; height: 388px; padding: 24px 48px 0; background: var(--band); }
  .front img { flex: none; width: 320px; border: 7px solid #f3f3ee; border-radius: 22%; }
  .awning { height: 64px; background: repeating-linear-gradient(90deg, var(--band) 0 36px, #fff 36px 72px); -webkit-mask: radial-gradient(circle at 18px 46px, #000 18px, transparent 18.5px) 0 0 / 36px 100%, linear-gradient(#000 0 0) 0 0 / 100% 46px no-repeat; }
  .studio { padding: 4px 48px 18px; font-size: 48px; color: #c01d18; }
  .banner { display: flex; justify-content: space-between; align-items: flex-end; height: 160px; margin: 30px 50px 0; padding: 0 36px 14px; background: #d3251f; color: #fff; box-shadow: 0 12px 0 #8f1511; }
  .banner img { margin-bottom: -14px; }
  .rail { display: flex; justify-content: space-between; margin: 34px 50px 0; border-top: 14px solid #44504e; }
  .sign { width: 122px; height: 366px; margin-top: 18px; padding: 6px 12px; background: var(--band); border: 6px solid #f3f3ee; box-shadow: 8px 9px 0 #0003; }
  .sign img { width: 100%; border-radius: 22%; }
  .sign p { writing-mode: vertical-rl; max-height: 234px; margin: 10px auto 0; font-size: 46px; text-align: center; text-wrap: balance; }
`;

async function render(name, body) {
  const font = await subsetFont(signFont, characters([`<body>${body}</body>`], /<body[\s\S]*<\/body>/g), { targetFormat: "woff2" });
  const face = `@font-face { font-family: Sign; src: url(data:font/woff2;base64,${font.toString("base64")}); }`;
  const html = `<!doctype html><meta charset="utf-8"><style>${face}${style}</style><body>${body}</body>`;
  const source = path.join(workspace, `${name}.html`);
  const raw = path.join(workspace, name);
  await writeFile(source, html);
  await run(chrome, [
    "--headless=new",
    "--hide-scrollbars",
    "--force-device-scale-factor=1",
    "--window-size=1200,800",
    `--screenshot=${raw}`,
    pathToFileURL(source).href
  ], { timeout: 120000 }).catch((error) => {
    const written = error.stderr?.includes("bytes written to file");
    const stuckClosing = error.killed || error.stderr?.includes("Teardown watchdog expired");
    if (!written || !stuckClosing) throw error;
  });
  await sharp(raw).extract({ left: 0, top: 0, width: 1200, height: 630 }).png({ palette: true }).toFile(path.join(output, name));
  console.log(name);
}

await mkdir(output, { recursive: true });
const [catalog, locales, pages] = await Promise.all([read("catalog.json"), read("locales.json"), loadPages()]);

const ink = (app) => (app.tone === "dark" ? "#fff8ec" : "#231815");

for (const { app, key, data, copy } of pages) {
  const icon = await inline(iconFile(app.slug, locales[key].region));
  const size = key === "zh" ? Math.min(150, Math.floor(800 / data.name.length)) : Math.min(112, Math.floor(2500 / data.name.length));
  await render(
    `${app.slug}-${key}.png`,
    `<main class="shop" lang="${locales[key].lang}" style="--band: ${app.color}">
      <div class="front" style="color: ${ink(app)}"><img src="${icon}">
      <div><p style="font-size: 62px">${copy.job}</p><h1 style="margin-top: 14px; font-size: ${size}px">${data.name}</h1></div></div>
      <div class="awning"></div><p class="studio">${locales[key].studio}</p>
    </main>`
  );
}

for (const key of ["zh", "en"]) {
  const signs = await Promise.all(
    catalog.map(async (app) => `<div class="sign" style="--band: ${app.color}; color: ${ink(app)}"><img src="${await inline(iconFile(app.slug, "tw"))}">${key === "zh" ? `<p>${app.zh.job}</p>` : `<p style="font-size: 40px">${app.en.job}</p>`}</div>`)
  );
  await render(
    `home-${key}.png`,
    `<main lang="${locales[key].lang}"><div class="banner"><h1 style="font-size: 124px">${locales[key].studio}</h1><img src="${await inline(path.join(assets, "brand/engie.png"))}" width="210"></div><div class="rail">${signs.join("")}</div></main>`
  );
}
