import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { FamilyData } from "../src/types.ts";
import { pdfFileName } from "./pdf_html.ts";
import { formalName } from "./pdf_labels.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const data = JSON.parse(readFileSync(join(root, "data/family.json"), "utf8")) as FamilyData;

const BANNED = [
  "Клим",
  "Гріша",
  "Гриша",
  "Шура",
  "Женя",
  "Маруся",
  "Сянька",
  "Лена",
  "Люба",
  "Зіна",
  "Терешко",
  "Санька",
  "Сатир",
  "Klym",
  "Hrisha",
  "Hrysha",
  "Shura",
  "Zhenia",
  "Marusia",
  "Sianka",
  "Sanka",
  "Lena",
  "Liuba",
  "Zina",
  "Tereshko",
  "Satyr",
];

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

function pdfText(path: string): string {
  try {
    return execFileSync("pdftotext", [path, "-"], { encoding: "utf8" });
  } catch (error) {
    const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
    if (code === "ENOENT") throw new Error("pdftotext is required to check the generated PDFs");
    throw error;
  }
}

function hasBanned(text: string, word: string): boolean {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<!\\p{L})${escaped}(?!\\p{L})`, "u").test(text);
}

for (const lang of ["uk", "en"] as const) {
  const path = join(root, "public", pdfFileName(lang));
  const text = pdfText(path);
  const flat = text.replace(/\s+/g, " ");
  let pages = "";
  try {
    pages = execFileSync("pdfinfo", [path], { encoding: "utf8" });
  } catch (error) {
    const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
    if (code === "ENOENT") throw new Error("pdfinfo is required to check the generated PDFs");
    throw error;
  }
  assert(/Pages:\s+1\b/.test(pages), `${lang} PDF must be one page`);
  for (const person of data.people) {
    const name = formalName(person, lang);
    assert(flat.includes(name), `${lang} PDF is missing ${name}`);
    assert(!text.includes(person.id), `${lang} PDF still prints internal id ${person.id}`);
  }
  for (const word of BANNED) {
    assert(!hasBanned(text, word), `${lang} PDF contains banned diminutive ${word}`);
  }
  assert(!/(?<!\p{L})помер(ла)?(?!\p{L})/u.test(text), `${lang} PDF prints помер without relying on a death date`);
  assert(text.includes(lang === "en" ? "Nesterenko family tree" : "Родовід Нестеренків"), `${lang} PDF is missing the title`);
}

console.log("pdf tests passed");
