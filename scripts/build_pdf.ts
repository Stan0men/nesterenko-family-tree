import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import type { FamilyData } from "../src/types.ts";
import { buildPrintHtml, pdfFileName } from "./pdf_html.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const data = JSON.parse(readFileSync(join(root, "data/family.json"), "utf8")) as FamilyData;
const generatedOn = new Intl.DateTimeFormat("uk-UA", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "Europe/Kyiv",
}).format(new Date());

const publicDir = join(root, "public");
mkdirSync(publicDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
try {
  for (const lang of ["uk", "en"] as const) {
    const { html, widthPx, heightPx } = buildPrintHtml(data, lang, generatedOn);
    const page = await browser.newPage({ viewport: { width: widthPx, height: heightPx } });
    await page.setContent(html, { waitUntil: "load" });
    const pdfPath = join(publicDir, pdfFileName(lang));
    await page.pdf({
      path: pdfPath,
      width: `${(widthPx / 96) * 25.4}mm`,
      height: `${(heightPx / 96) * 25.4}mm`,
      printBackground: true,
      margin: { top: "0", right: "0", bottom: "0", left: "0" },
      preferCSSPageSize: true,
    });
    const previewDir = process.env.PDF_PREVIEW_DIR;
    if (previewDir) {
      mkdirSync(previewDir, { recursive: true });
      writeFileSync(join(previewDir, pdfFileName(lang).replace(/\.pdf$/, ".html")), html);
    }
    await page.close();
    console.log(`wrote ${pdfPath}`);
  }
} finally {
  await browser.close();
}
