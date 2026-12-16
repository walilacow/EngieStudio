import { readFile, writeFile, mkdir, rename } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const root = path.resolve(import.meta.dirname, "..");
const storeFile = path.join(root, "src/_data/store.json");
const imageRoot = path.join(root, "src/assets/apps");
const regions = { tw: "zh", us: "en" };
const refreshImages = process.argv.includes("--images");

const catalog = JSON.parse(await readFile(path.join(root, "src/_data/catalog.json"), "utf8"));
const previous = existsSync(storeFile) ? JSON.parse(await readFile(storeFile, "utf8")) : null;

async function get(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return response;
}

async function lookup(region) {
  const ids = catalog.map((app) => app.id).join(",");
  const response = await get(`https://itunes.apple.com/lookup?id=${ids}&country=${region}`);
  const body = await response.json();
  return new Map(body.results.map((item) => [item.trackId, item]));
}

async function download(url) {
  return Buffer.from(await (await get(url)).arrayBuffer());
}

async function cropped(source, crop) {
  if (!crop) return source;
  const { width, height } = await sharp(source).metadata();
  const left = Math.round(width * crop.left);
  const top = Math.round(height * crop.top);
  return sharp(source)
    .extract({
      left,
      top,
      width: Math.round(width * (1 - crop.right)) - left,
      height: Math.round(height * (1 - crop.bottom)) - top
    })
    .png()
    .toBuffer();
}

async function resized(source, folder, name, widths, files) {
  const entries = [];
  for (const width of widths) {
    const file = `${name}-${width}.webp`;
    const { data, info } = await sharp(source).resize({ width }).webp({ quality: 80 }).toBuffer({ resolveWithObject: true });
    files.push({ path: path.join(folder, file), data });
    entries.push({ file, width: info.width, height: info.height });
  }
  return entries;
}

async function prepareImages(app, region, item, files) {
  const folder = path.join(imageRoot, app.slug, region);
  const icon = await resized(await download(item.artworkUrl512), folder, "icon", [160, 512], files);
  const shots = [];
  for (const [index, url] of item.screenshotUrls.entries()) {
    const source = await cropped(await download(url.replace(/\/[^/]+$/, "/1290x2796bb.png")), app.crop);
    shots.push(await resized(source, folder, String(index + 1).padStart(2, "0"), [360, 720], files));
  }
  return { icon, shots };
}

function validate(app, region, item) {
  const text = ["trackName", "currency", "formattedPrice", "version", "minimumOsVersion", "contentAdvisoryRating", "primaryGenreName", "artworkUrl512"];
  const broken = text.filter((field) => typeof item[field] !== "string" || !item[field]);
  if (!Number.isFinite(item.price)) broken.push("price");
  if (Number.isNaN(Date.parse(item.currentVersionReleaseDate))) broken.push("currentVersionReleaseDate");
  const codes = item.languageCodesISO2A;
  if (!Array.isArray(codes) || !codes.length || codes.some((code) => typeof code !== "string" || !/^[A-Z]{2,3}$/.test(code))) broken.push("languageCodesISO2A");
  const copy = app[regions[region]];
  const needed = copy.card ? 0 : Math.max(app.peek, ...copy.gallery, ...copy.features.map((feature) => feature.shot));
  if (!Array.isArray(item.screenshotUrls) || (refreshImages && item.screenshotUrls.length < needed)) broken.push("screenshotUrls");
  if (broken.length) throw new Error(`${app.slug}/${region} has missing or invalid store fields: ${broken.join(", ")}`);
}

async function describe(app, region, item, files) {
  validate(app, region, item);
  const old = previous?.apps?.[app.slug]?.[region];
  const source = [item.artworkUrl512, ...item.screenshotUrls];
  const keep = old && !refreshImages;
  if (keep && JSON.stringify(old.source) !== JSON.stringify(source)) {
    console.warn(`::warning::${app.slug}/${region} has new store images. Run "npm run fetch -- --images" and recheck the captions.`);
  }
  return {
    name: item.trackName,
    price: item.price,
    currency: item.currency,
    formattedPrice: item.formattedPrice,
    version: item.version,
    updated: item.currentVersionReleaseDate,
    minimumOs: item.minimumOsVersion,
    rating: item.contentAdvisoryRating,
    languages: item.languageCodesISO2A,
    genre: item.primaryGenreName,
    source: keep ? old.source : source,
    images: keep ? old.images : await prepareImages(app, region, item, files)
  };
}

async function refresh() {
  const files = [];
  const apps = Object.fromEntries(catalog.map((app) => [app.slug, { id: app.id }]));
  for (const [region, key] of Object.entries(regions)) {
    const results = await lookup(region);
    for (const app of catalog) {
      const item = results.get(app.id);
      if (!item && !app[key].card) throw new Error(`${app.slug} has a full ${key} page but is missing from the ${region} store`);
      apps[app.slug][region] = item ? await describe(app, region, item, files) : null;
    }
  }
  for (const file of files) {
    await mkdir(path.dirname(file.path), { recursive: true });
    await writeFile(file.path, file.data);
  }
  await writeFile(`${storeFile}.new`, JSON.stringify({ fetched: new Date().toISOString(), apps }, null, 2) + "\n");
  await rename(`${storeFile}.new`, storeFile);
  console.log(`Updated ${catalog.length} apps, wrote ${files.length} images`);
}

try {
  await refresh();
} catch (error) {
  if (!previous || refreshImages) throw error;
  console.warn(`::warning::Store refresh failed, keeping data from ${previous.fetched}: ${error.message}`);
}
