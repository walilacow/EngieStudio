import { readFile, readdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const output = path.join(root, "_site");
const prefix = "/EngieStudio/";
const origin = "https://walilacow.github.io";
const offline = process.argv.includes("--offline");
const problems = [];
const limited = [];
const external = new Set();
const catalog = JSON.parse(await readFile(path.join(root, "src/_data/catalog.json"), "utf8"));
const store = JSON.parse(await readFile(path.join(root, "src/_data/store.json"), "utf8"));

const entries = await readdir(output, { recursive: true });
const pages = entries.filter((file) => file.endsWith(".html"));
for (const page of pages) {
  const html = await readFile(path.join(output, page), "utf8");
  const references = [...html.matchAll(/\s(?:href|src|srcset|content)="([^"]*)"/g)].flatMap((match) =>
    match[0].trim().startsWith("srcset") ? match[1].split(",").map((part) => part.trim().split(" ")[0]) : [match[1]]
  );
  for (const found of references) {
    const reference = found.startsWith(origin + prefix) ? found.slice(origin.length) : found;
    if (!/^(\/|https:|http:|\.)/.test(reference)) continue;
    if (reference.startsWith("https://")) {
      external.add(reference);
      continue;
    }
    if (!reference.startsWith(prefix)) {
      problems.push(`${page}: path outside ${prefix}: ${reference}`);
      continue;
    }
    const [file, anchor] = reference.slice(prefix.length).split("#");
    const target = path.join(output, file, file === "" || file.endsWith("/") ? "index.html" : "");
    if (!existsSync(target)) problems.push(`${page}: missing ${reference}`);
    else if (anchor && !(await readFile(target, "utf8")).includes(`id="${anchor}"`)) problems.push(`${page}: missing anchor ${reference}`);
  }
  if ((html.match(/<h1/g) ?? []).length !== 1) problems.push(`${page}: needs exactly one h1`);
  if (/<img(?![^>]*\salt=)/.test(html)) problems.push(`${page}: image without alt`);
}
for (const app of catalog) {
  for (const [copy, region] of [[app.zh, "tw"], [app.en, "us"]]) {
    if (copy.card) continue;
    const count = store.apps[app.slug][region].images.shots.length;
    const used = [...copy.features.map((feature) => feature.shot), ...copy.gallery, app.peek];
    if (used.some((number) => number < 1 || number > count)) problems.push(`${app.slug}/${region}: screenshot number out of range`);
  }
}
for (const url of offline ? [] : external) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) }).catch((error) => ({ status: error.message }));
  if (response.status === 429) limited.push(url);
  else if (response.status !== 200) problems.push(`${response.status} ${url}`);
}
limited.forEach((url) => console.warn(`rate limited, not checked: ${url}`));
console.log(`${pages.length} pages, ${offline ? 0 : external.size - limited.length} of ${external.size} external links checked, ${problems.length} problems`);
problems.forEach((problem) => console.error(problem));
process.exitCode = problems.length ? 1 : 0;
