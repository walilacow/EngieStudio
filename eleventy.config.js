import { writeFonts } from "./fonts.js";

const numerals = {
  zh: ["零", "一", "兩", "三", "四", "五", "六", "七", "八", "九", "十"],
  en: ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"]
};
const languages = {
  zh: { ZH: "繁體中文", EN: "英文", JA: "日文", KO: "韓文", AR: "阿拉伯文" },
  en: { EN: "English", ZH: "Traditional Chinese", JA: "Japanese", KO: "Korean", AR: "Arabic" }
};
const categories = {
  Music: "MusicApplication",
  Games: "GameApplication",
  Utilities: "UtilitiesApplication",
  "Food & Drink": "LifestyleApplication",
  "Health & Fitness": "HealthApplication"
};

function price(item, key) {
  if (item.price === 0) return key === "zh" ? "免費" : "Free";
  return item.currency === "TWD" ? `NT$${item.price}` : item.formattedPrice;
}

export default function (config) {
  config.addPassthroughCopy({ "src/assets": "assets" });

  config.on("eleventy.after", async ({ directories, results }) => {
    const pages = results.filter((page) => page.outputPath.endsWith(".html")).map((page) => page.content);
    await writeFonts(pages, directories.output);
  });

  config.addFilter("numeral", (count, key) => numerals[key][count] ?? String(count));
  config.addFilter("price", price);
  config.addFilter("clauses", (text) => text.split(/(?<=，)/));
  config.addFilter("osVersion", (value) => value.replace(/\.0$/, ""));
  config.addFilter("list", (items, key) =>
    key === "zh" ? items.join("、") : new Intl.ListFormat("en", { type: "conjunction" }).format(items)
  );
  config.addFilter("languageNames", (codes, key) => {
    const order = Object.keys(languages[key]);
    return [...codes].sort((a, b) => order.indexOf(a) - order.indexOf(b)).map((code) => languages[key][code] ?? code);
  });
  config.addFilter("longDate", (value, key) => {
    const timeZone = key === "zh" ? "Asia/Taipei" : "America/Los_Angeles";
    const date = new Date(value);
    if (key === "en") return date.toLocaleDateString("en-US", { dateStyle: "long", timeZone });
    const [year, month, day] = date.toLocaleDateString("en-CA", { timeZone }).split("-").map(Number);
    return `${year} 年 ${month} 月 ${day} 日`;
  });
  config.addFilter("appSchema", (entry, url, image) =>
    JSON.stringify({
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: entry.data.name,
      description: entry.copy.line,
      url,
      image,
      operatingSystem: `iOS ${entry.data.minimumOs}`,
      applicationCategory: categories[entry.data.genre] ?? "MobileApplication",
      softwareVersion: entry.data.version,
      offers: { "@type": "Offer", price: entry.data.price, priceCurrency: entry.data.currency },
      author: { "@type": "Organization", name: "EngieStudio" }
    }).replaceAll("<", "\\u003c")
  );

  return {
    pathPrefix: "/EngieStudio/",
    htmlTemplateEngine: "njk",
    dir: { input: "src", output: "_site" }
  };
}
