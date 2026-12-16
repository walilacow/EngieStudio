import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import subsetFont from "subset-font";

const root = import.meta.dirname;
const basic = Array.from({ length: 95 }, (_, index) => String.fromCharCode(32 + index)).join("");
const entities = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'" };
const fonts = [
  { source: "fonts/sign/WDXLLubrifontTC-Regular.ttf", file: "sign.woff2", pattern: /<(h[1-3]|dt)\b[\s\S]*?<\/\1>|<(\w+) class="type[ "][\s\S]*?<\/\2>/g },
  { source: "fonts/body/Huninn-Regular.ttf", file: "body.woff2", pattern: /<body[\s\S]*<\/body>/g }
];

export function characters(pages, pattern) {
  const text = pages
    .flatMap((page) => page.match(pattern) ?? [])
    .join("")
    .replace(/<[^>]+>/g, "")
    .replace(/&(?:amp|lt|gt|quot|#39);/g, (entity) => entities[entity]);
  return [...new Set(basic + text)].sort().join("");
}

export async function writeFonts(pages, output) {
  const folder = path.join(output, "assets/fonts");
  await mkdir(folder, { recursive: true });
  for (const font of fonts) {
    const source = await readFile(path.join(root, font.source));
    const data = await subsetFont(source, characters(pages, font.pattern), { targetFormat: "woff2", preserveNameIds: [13, 14] });
    await writeFile(path.join(folder, font.file), data);
    await copyFile(path.join(root, path.dirname(font.source), "OFL.txt"), path.join(folder, font.file.replace(".woff2", "-OFL.txt")));
  }
}
