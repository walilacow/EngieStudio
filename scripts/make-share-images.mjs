import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { pathToFileURL } from "node:url";
import sharp from "sharp";
import loadPages from "../src/_data/pages.js";

const root = path.resolve(import.meta.dirname, "..");
const assets = path.join(root, "src/assets");
const output = path.join(assets, "og");
const chrome = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const run = promisify(execFile);
const workspace = await mkdtemp(path.join(os.tmpdir(), "engiestudio-"));

const read = async (name) => JSON.parse(await readFile(path.join(root, "src/_data", name), "utf8"));
const inline = async (file) => `data:image/png;base64,${(await sharp(file).resize({ width: 420, withoutEnlargement: true }).png().toBuffer()).toString("base64")}`;
const iconFile = (slug, region) => path.join(assets, "apps", slug, region, "icon-512.webp");

const style = `
  * { box-sizing: border-box; margin: 0; }
  body { width: 1200px; height: 630px; overflow: hidden; font-family: ui-rounded, system-ui, "PingFang TC", sans-serif; color: #231815; }
  main { width: 1200px; height: 630px; padding: 70px; display: grid; gap: 60px; align-items: center; }
  h1 { font-weight: 800; line-height: 1.1; text-wrap: balance; }
  p { font-weight: 700; }
  img { display: block; border: 5px solid currentColor; border-radius: 23%; }
`;

async function render(name, body) {
  const html = `<!doctype html><meta charset="utf-8"><style>${style}</style>${body}`;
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
  ]);
  await sharp(raw).extract({ left: 0, top: 0, width: 1200, height: 630 }).png({ palette: true }).toFile(path.join(output, name));
  console.log(name);
}

await mkdir(output, { recursive: true });
const [catalog, locales, pages] = await Promise.all([read("catalog.json"), read("locales.json"), loadPages()]);

for (const { app, key, data, copy } of pages) {
  const icon = await inline(iconFile(app.slug, locales[key].region));
  const ink = app.tone === "dark" ? "#fff8ec" : "#231815";
  await render(
    `${app.slug}-${key}.png`,
    `<main lang="${locales[key].lang}" style="grid-template-columns: 400px 1fr; background: ${app.color}; color: ${ink}">
      <img src="${icon}" width="400" height="400">
      <div><h1 style="font-size: ${key === "zh" ? 104 : 84}px">${copy.job}</h1>
      <p style="margin-top: 28px; font-size: 42px; line-height: 1.3">${data.name}</p>
      <p style="margin-top: 36px; font-size: 28px">${locales[key].studio}</p></div>
    </main>`
  );
}

for (const [key, numeral] of [["zh", "八"], ["en", "eight"]]) {
  const icons = await Promise.all(catalog.map((app) => inline(iconFile(app.slug, "tw"))));
  await render(
    `home-${key}.png`,
    `<main lang="${locales[key].lang}" style="background: #fbf5e9; align-content: center">
      <h1 style="font-size: 112px">${locales[key].heroFirst}${key === "en" ? " " : ""}${numeral}${locales[key].heroLast}</h1>
      <div style="display: grid; grid-template-columns: repeat(8, 1fr); gap: 16px">${icons.map((icon) => `<img src="${icon}" style="width: 100%; border-width: 3px">`).join("")}</div>
      <p style="font-size: 34px">${locales[key].studio}</p>
    </main>`
  );
}
