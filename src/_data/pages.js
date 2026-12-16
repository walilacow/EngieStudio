import { readFile } from "node:fs/promises";

const read = async (name) => JSON.parse(await readFile(new URL(name, import.meta.url), "utf8"));

export default async function () {
  const [catalog, store, locales] = await Promise.all(["catalog.json", "store.json", "locales.json"].map(read));
  return ["zh", "en"].flatMap((key) =>
    catalog
      .filter((app) => !app[key].card)
      .map((app) => {
        const locale = locales[key];
        const other = key === "zh" ? "en" : "zh";
        const paired = !app[other].card;
        const data = store.apps[app.slug][locale.region];
        if (!data) throw new Error(`${app.slug} has a full ${key} page but is not in the ${locale.region} store`);
        return {
          app,
          key,
          data,
          copy: app[key],
          url: `${locale.apps}${app.slug}/`,
          title: `${data.name}${key === "zh" ? "｜" : " | "}${locale.studio}`,
          translated: paired,
          switchUrl: paired ? `${locales[other].apps}${app.slug}/` : "/en/#also"
        };
      })
  );
}
