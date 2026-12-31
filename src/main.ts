import familyJson from "../data/family.json";
import "./styles.css";
import { LANG_KEY, isLang, readLang, t, type Lang } from "./i18n";
import {
  localizeCitation,
  localizeDate,
  localizePlace,
  nameExplanation,
  nameSubtitle,
  personName,
  personNotes,
  scanTitle,
  searchHaystack,
  sourceLabel as localizedSourceLabel,
} from "./localize";
import { transliterate } from "./translit";
import { highlightedEdgeIds, relationLines } from "./highlight";
import { buildLayout, nodeCenter, type TreeLayout } from "./layout";
import type { FamilyData, LayoutNode, Person, Scan } from "./types";

const data = familyJson as FamilyData;
const peopleById = new Map(data.people.map((p) => [p.id, p]));
const sourcesById = new Map(data.sources.map((s) => [s.id, s]));
const scansById = new Map(data.scans.map((s) => [s.id, s]));
const layout: TreeLayout = buildLayout(data.people);
const BASE = import.meta.env.BASE_URL;

const childrenOf = new Map<string, string[]>();
for (const person of data.people) {
  for (const parentId of [person.fatherId, person.motherId]) {
    if (!parentId) continue;
    const list = childrenOf.get(parentId) ?? [];
    list.push(person.id);
    childrenOf.set(parentId, list);
  }
}

let lang: Lang = readLang();
if (isLang(new URLSearchParams(location.search).get("lang"))) {
  localStorage.setItem(LANG_KEY, lang);
}
document.documentElement.lang = lang;
let selectedId: string | null = null;
let hoverId: string | null = null;
let branchFocus: "paternal" | "maternal" | null = null;
let viewAnim = 0;
let scale = 1;
let tx = 0;
let ty = 0;
let lightboxScale = 1;
let lightboxX = 0;
let lightboxY = 0;

const app = document.querySelector<HTMLDivElement>("#app");
if (!app) throw new Error("Missing #app");

const INTRO_TREE = `
  <svg class="ambient-tree" viewBox="0 0 800 640" preserveAspectRatio="xMidYMid meet">
    <g class="bloom-tree">
      <path class="ambient-trunk" d="M378 640 C372 540, 384 450, 392 360 C396 330, 404 330, 408 360 C416 450, 428 540, 422 640 Z"/>
      <path class="bloom-limb" pathLength="1" style="--limb-delay:700ms" d="M400 390 C340 350, 280 330, 210 300"/>
      <path class="bloom-limb" pathLength="1" style="--limb-delay:780ms" d="M400 370 C460 330, 530 310, 600 280"/>
      <path class="bloom-limb" pathLength="1" style="--limb-delay:900ms" d="M400 330 C360 280, 330 230, 300 180"/>
      <path class="bloom-limb" pathLength="1" style="--limb-delay:980ms" d="M400 320 C450 270, 490 220, 520 160"/>
      <path class="bloom-limb bloom-limb-extra" pathLength="1" style="--limb-delay:1200ms" d="M250 290 C210 260, 180 230, 150 190"/>
      <path class="bloom-limb bloom-limb-extra" pathLength="1" style="--limb-delay:1280ms" d="M560 270 C610 240, 650 210, 690 170"/>
      <path class="bloom-limb bloom-limb-extra" pathLength="1" style="--limb-delay:1360ms" d="M320 210 C290 170, 270 140, 250 100"/>
      <path class="bloom-limb bloom-limb-extra" pathLength="1" style="--limb-delay:1440ms" d="M500 190 C530 150, 555 120, 580 80"/>
      <g class="bloom-leaf" style="--leaf-delay:1750ms"><ellipse cx="230" cy="250" rx="46" ry="28"/><ellipse cx="190" cy="230" rx="28" ry="18"/></g>
      <g class="bloom-leaf" style="--leaf-delay:1880ms"><ellipse cx="590" cy="230" rx="50" ry="30"/><ellipse cx="640" cy="210" rx="30" ry="18"/></g>
      <g class="bloom-leaf" style="--leaf-delay:2000ms"><ellipse cx="300" cy="150" rx="42" ry="26"/><ellipse cx="250" cy="120" rx="26" ry="16"/></g>
      <g class="bloom-leaf" style="--leaf-delay:2120ms"><ellipse cx="520" cy="130" rx="44" ry="26"/><ellipse cx="570" cy="100" rx="28" ry="16"/></g>
      <g class="bloom-leaf bloom-leaf-extra" style="--leaf-delay:2240ms"><ellipse cx="150" cy="180" rx="32" ry="20"/><ellipse cx="690" cy="160" rx="34" ry="20"/></g>
      <g class="bloom-leaf bloom-leaf-extra" style="--leaf-delay:2360ms"><ellipse cx="400" cy="90" rx="54" ry="32"/><ellipse cx="400" cy="150" rx="36" ry="22"/></g>
    </g>
  </svg>`;

app.innerHTML = `
  <div class="page">
    <div class="intro-screen blooming" id="intro-screen" aria-hidden="true">${INTRO_TREE}</div>
    <header class="topbar">
      <div class="brand">
        <p class="eyebrow" data-i18n="eyebrow"></p>
        <h1></h1>
        <p class="short-title"></p>
        <div class="line-labels">
          <button class="line-label paternal" type="button" data-branch="paternal" aria-pressed="false"></button>
          <button class="line-label maternal" type="button" data-branch="maternal" aria-pressed="false"></button>
        </div>
      </div>
      <div class="lang-switch" id="lang-switch" role="group" aria-label="Language / Мова" title="Language / Мова">
        <button type="button" data-lang="uk" aria-pressed="true">UA</button>
        <span class="lang-sep" aria-hidden="true">|</span>
        <button type="button" data-lang="en" aria-pressed="false">EN</button>
      </div>
      <div class="toolbar">
        <button class="btn ghost icon-only" id="search-toggle" type="button" aria-label="Search">⌕</button>
        <label class="search">
          <span class="sr-only" data-i18n="search"></span>
          <input id="search" type="search" autocomplete="off" />
          <ul id="search-results" class="search-results" hidden></ul>
        </label>
        <div class="desktop-actions">
          <a class="btn pdf" id="pdf-link" download></a>
        </div>
        <div class="more-wrap">
          <button class="btn ghost icon-only" id="more-toggle" type="button" aria-expanded="false">⋮</button>
          <div class="more-menu" id="more-menu" hidden>
            <button class="btn ghost line-label paternal" type="button" data-branch="paternal" aria-pressed="false"></button>
            <button class="btn ghost line-label maternal" type="button" data-branch="maternal" aria-pressed="false"></button>
            <a class="btn pdf" id="pdf-link-mobile" download></a>
          </div>
        </div>
        <div class="mobile-lines">
          <button class="line-label paternal" type="button" data-branch="paternal" aria-pressed="false"></button>
          <button class="line-label maternal" type="button" data-branch="maternal" aria-pressed="false"></button>
        </div>
        <div class="mode-toggle" role="group" aria-label="Tree / List">
          <button class="btn ghost" id="mode-tree" type="button" data-i18n="treeMode"></button>
          <button class="btn ghost" id="mode-list" type="button" data-i18n="listMode"></button>
        </div>
      </div>
    </header>

    <section class="legend-bar" id="legend"></section>
    <button class="legend-toggle" id="legend-toggle" type="button"></button>
    <div class="legend-sheet" id="legend-sheet" hidden></div>

    <main class="list-wrap" id="list-wrap" hidden></main>

    <main class="stage-wrap" id="stage-wrap">
      <div class="stage" id="stage">
        <div class="ambient" aria-hidden="true">
          <svg class="ambient-tree" viewBox="0 0 800 640" preserveAspectRatio="xMidYMax meet">
            <g class="bloom-tree">
              <path class="ambient-trunk" d="M378 640 C372 540, 384 450, 392 360 C396 330, 404 330, 408 360 C416 450, 428 540, 422 640 Z"/>
              <path class="bloom-limb" pathLength="1" style="--limb-delay:700ms" d="M400 390 C340 350, 280 330, 210 300"/>
              <path class="bloom-limb" pathLength="1" style="--limb-delay:780ms" d="M400 370 C460 330, 530 310, 600 280"/>
              <path class="bloom-limb" pathLength="1" style="--limb-delay:900ms" d="M400 330 C360 280, 330 230, 300 180"/>
              <path class="bloom-limb" pathLength="1" style="--limb-delay:980ms" d="M400 320 C450 270, 490 220, 520 160"/>
              <path class="bloom-limb bloom-limb-extra" pathLength="1" style="--limb-delay:1200ms" d="M250 290 C210 260, 180 230, 150 190"/>
              <path class="bloom-limb bloom-limb-extra" pathLength="1" style="--limb-delay:1280ms" d="M560 270 C610 240, 650 210, 690 170"/>
              <path class="bloom-limb bloom-limb-extra" pathLength="1" style="--limb-delay:1360ms" d="M320 210 C290 170, 270 140, 250 100"/>
              <path class="bloom-limb bloom-limb-extra" pathLength="1" style="--limb-delay:1440ms" d="M500 190 C530 150, 555 120, 580 80"/>
              <g class="bloom-leaf" style="--leaf-delay:1750ms">
                <ellipse cx="230" cy="250" rx="46" ry="28"/>
                <ellipse cx="190" cy="230" rx="28" ry="18"/>
              </g>
              <g class="bloom-leaf" style="--leaf-delay:1880ms">
                <ellipse cx="590" cy="230" rx="50" ry="30"/>
                <ellipse cx="640" cy="210" rx="30" ry="18"/>
              </g>
              <g class="bloom-leaf" style="--leaf-delay:2000ms">
                <ellipse cx="300" cy="150" rx="42" ry="26"/>
                <ellipse cx="250" cy="120" rx="26" ry="16"/>
              </g>
              <g class="bloom-leaf" style="--leaf-delay:2120ms">
                <ellipse cx="520" cy="130" rx="44" ry="26"/>
                <ellipse cx="570" cy="100" rx="28" ry="16"/>
              </g>
              <g class="bloom-leaf bloom-leaf-extra" style="--leaf-delay:2240ms">
                <ellipse cx="150" cy="180" rx="32" ry="20"/>
                <ellipse cx="690" cy="160" rx="34" ry="20"/>
              </g>
              <g class="bloom-leaf bloom-leaf-extra" style="--leaf-delay:2360ms">
                <ellipse cx="400" cy="90" rx="54" ry="32"/>
                <ellipse cx="400" cy="150" rx="36" ry="22"/>
              </g>
            </g>
          </svg>
          <span class="drift drift-a"></span>
          <span class="drift drift-b"></span>
          <span class="drift drift-c"></span>
        </div>
        <svg id="tree" class="tree" xmlns="http://www.w3.org/2000/svg"></svg>
      </div>
      <div class="zoom-controls">
        <button type="button" id="zoom-in" data-i18n-title="zoomIn">+</button>
        <button type="button" id="zoom-out" data-i18n-title="zoomOut">−</button>
        <button type="button" id="zoom-fit" data-i18n-title="fullscreen">⤢</button>
        <button type="button" id="zoom-root" data-i18n-title="fit">◎</button>
      </div>
      <p class="hint" data-i18n="hint"></p>
    </main>

    <div class="sheet-backdrop" id="sheet-backdrop" hidden></div>
    <aside class="panel" id="panel" hidden></aside>
    <div class="tooltip" id="tooltip" hidden></div>
    <div class="hover-caption" id="hover-caption" hidden></div>
    <div class="lightbox" id="lightbox" hidden></div>
  </div>
`;

const stage = document.querySelector<HTMLDivElement>("#stage")!;
const svg = document.querySelector<SVGSVGElement>("#tree")!;
const panel = document.querySelector<HTMLElement>("#panel")!;
const tooltip = document.querySelector<HTMLElement>("#tooltip")!;
const listWrap = document.querySelector<HTMLElement>("#list-wrap")!;
const stageWrap = document.querySelector<HTMLElement>("#stage-wrap")!;
const sheetBackdrop = document.querySelector<HTMLElement>("#sheet-backdrop")!;
const lightbox = document.querySelector<HTMLElement>("#lightbox")!;
const searchInput = document.querySelector<HTMLInputElement>("#search")!;
const searchResults = document.querySelector<HTMLUListElement>("#search-results")!;

function asset(path: string): string {
  const base = BASE.endsWith("/") ? BASE : `${BASE}/`;
  return `${base}${path.replace(/^\//, "")}`;
}

type ViewMode = "tree" | "list";
const MODE_KEY = "nesterenko-view";

function isPhoneLayout(): boolean {
  return window.matchMedia("(max-width: 820px), (pointer: coarse), ((max-height: 500px) and (max-width: 960px))").matches;
}

function readMode(): ViewMode {
  const saved = localStorage.getItem(MODE_KEY);
  if (saved === "tree" || saved === "list") return saved;
  return "tree";
}

let viewMode: ViewMode = readMode();

function ui() {
  return t(lang);
}

type Evidence = "archive" | "family" | "hypothesis";

function statusClass(person: Person): Evidence {
  if (person.status === "hypothesis" || person.parentLink === "hypothesis") return "hypothesis";
  if (person.status === "archive") return "archive";
  return "family";
}

function evidenceRank(level: Evidence): number {
  if (level === "hypothesis") return 2;
  if (level === "family") return 1;
  return 0;
}

function weakerEvidence(a: Evidence, b: Evidence): Evidence {
  return evidenceRank(a) >= evidenceRank(b) ? a : b;
}

function personEvidence(id: string): Evidence {
  const person = peopleById.get(id);
  return person ? statusClass(person) : "family";
}

function evidenceBadge(level: Evidence): string {
  if (level === "archive") return "✓";
  if (level === "hypothesis") return "?";
  return "💬";
}

const RELATION_EN: Record<string, string> = {
  "Головна особа": "Main person",
  "Рідна сестра": "Sister",
  "Дружина": "Wife",
  "Племінник": "Nephew",
  "Батько Святослава": "Father of Sviatoslav",
  "Батько": "Father",
  "Мати": "Mother",
  "Дядько по батькові": "Uncle on the father's side",
  "Тітка по батькові": "Aunt on the father's side",
  "Тітка по матері": "Aunt on the mother's side",
  "Дідусь по батькові": "Paternal grandfather",
  "Бабуся по батькові": "Paternal grandmother",
  "Сестра діда Василя": "Sister of grandfather Vasyl",
  "Брат бабусі Лідії": "Brother of grandmother Lidiia",
  "Сестра бабусі Лідії": "Sister of grandmother Lidiia",
  "Дідусь по матері": "Maternal grandfather",
  "Бабуся по матері": "Maternal grandmother",
  "Двоюрідний брат діда": "Cousin of the grandfather",
  "Сестра діда Миколи": "Sister of grandfather Mykola",
  "Чоловік Євгенії Андріївни": "Husband of Yevheniia Andriivna",
  "Брат діда Миколи": "Brother of grandfather Mykola",
  "Двоюрідний брат матері": "Cousin of the mother",
  "Двоюрідна сестра матері": "Cousin of the mother",
  "Чоловік Валентини Василівни": "Husband of Valentyna Vasylivna",
  "Двоюрідний брат по батькові": "Cousin on the father's side",
  "Двоюрідна сестра по батькові": "Cousin on the father's side",
  "Двоюрідна сестра по матері": "Cousin on the mother's side",
  "Батько Катерини та Надії": "Father of Kateryna and Nadiia",
  "Троюрідний брат по матері": "Second cousin on the mother's side",
  "Троюрідна сестра по матері": "Second cousin on the mother's side",
  "Прадід (4-те покоління по батькові)": "Great-grandfather (4th generation, paternal line)",
  "Прабабуся (4-те покоління по батькові)": "Great-grandmother (4th generation, paternal line)",
  "Прадід (4-те покоління по матері)": "Great-grandfather (4th generation, maternal line)",
  "Прабабуся (4-те покоління по матері)": "Great-grandmother (4th generation, maternal line)",
  "Батько Миколи Прядка": "Father of Mykola Priadko",
  "Сестра Ксенії, мати М. О. Прядка": "Sister of Kseniia, mother of M. O. Priadko",
  "Сестра Ксенії": "Sister of Kseniia",
  "Прапрадід (5-те покоління по батькові)": "Great-great-grandfather (5th generation, paternal line)",
  "Прапрабабуся (5-те покоління по батькові)": "Great-great-grandmother (5th generation, paternal line)",
  "Брат Климента": "Brother of Klyment",
  "Сестра Климента": "Sister of Klyment",
  "Батько Ксенії, Горпини та матері Прядка": "Father of Kseniia, Horpyna, and Priadko's mother",
  "Гіпотетичний батько Олексія Прядка": "Hypothetical father of Oleksii Priadko",
  "Син Тимофія Прядка (гіпотеза)": "Son of Tymofii Priadko (hypothesis)",
  "Гіпотетичний батько Андрія Мельника": "Hypothetical father of Andrii Melnyk",
  "Гіпотетична мати Андрія Мельника": "Hypothetical mother of Andrii Melnyk",
  "пра3дід (6-те покоління по батькові)": "3× great-grandfather (6th generation, paternal line)",
  "пра3бабуся (6-те покоління по батькові)": "3× great-grandmother (6th generation, paternal line)",
  "Брат Маркіяна": "Brother of Markiian",
  "Сестра Маркіяна": "Sister of Markiian",
  "Дружина Михайла Андрійовича": "Wife of Mykhailo Andriiovych",
  "Дочка Михайла Андрійовича": "Daughter of Mykhailo Andriiovych",
  "пра4дід (7-ме покоління по батькові)": "4× great-grandfather (7th generation, paternal line)",
  "пра4бабуся (7-ме покоління по батькові)": "4× great-grandmother (7th generation, paternal line)",
  "Брат Андрія Яковича": "Brother of Andrii Yakovych",
  "Дружина Нестора Яковича": "Wife of Nestor Yakovych",
  "Син Нестора Яковича": "Son of Nestor Yakovych",
  "пра5дід (8-ме покоління по батькові)": "5× great-grandfather (8th generation, paternal line)",
  "Прапрадід (5-те покоління по матері)": "Great-great-grandfather (5th generation, maternal line)",
};

function relationLabel(person: Person): string {
  const raw = person.role || person.generationLabel || "";
  if (lang === "en") return RELATION_EN[raw] ?? raw;
  return raw;
}

const CARD_RELATION_UK: Record<string, string> = {
  "Прадід (4-те покоління по батькові)": "прадід · 4 пок. (бат.)",
  "Прабабуся (4-те покоління по батькові)": "прабабуся · 4 пок. (бат.)",
  "Прадід (4-те покоління по матері)": "прадід · 4 пок. (мат.)",
  "Прабабуся (4-те покоління по матері)": "прабабуся · 4 пок. (мат.)",
  "Прапрадід (5-те покоління по батькові)": "прапрадід · 5 пок. (бат.)",
  "Прапрабабуся (5-те покоління по батькові)": "прапрабабуся · 5 пок. (бат.)",
  "Прапрадід (5-те покоління по матері)": "прапрадід · 5 пок. (мат.)",
  "пра3дід (6-те покоління по батькові)": "пра3дід · 6 пок. (бат.)",
  "пра3бабуся (6-те покоління по батькові)": "пра3бабуся · 6 пок. (бат.)",
  "пра4дід (7-ме покоління по батькові)": "пра4дід · 7 пок. (бат.)",
  "пра4бабуся (7-ме покоління по батькові)": "пра4бабуся · 7 пок. (бат.)",
  "пра5дід (8-ме покоління по батькові)": "пра5дід · 8 пок. (бат.)",
  "Батько Ксенії, Горпини та матері Прядка": "батько Ксенії",
  "Гіпотетичний батько Олексія Прядка": "гіпот. батько Олексія",
  "Гіпотетичний батько Андрія Мельника": "гіпот. батько Андрія",
  "Гіпотетична мати Андрія Мельника": "гіпот. мати Андрія",
  "Сестра Ксенії, мати М. О. Прядка": "сестра Ксенії",
  "Син Тимофія Прядка (гіпотеза)": "син Тимофія",
};

const CARD_RELATION_EN: Record<string, string> = {
  "Прадід (4-те покоління по батькові)": "great-grandfather · gen 4 (pat.)",
  "Прабабуся (4-те покоління по батькові)": "great-grandmother · gen 4 (pat.)",
  "Прадід (4-те покоління по матері)": "great-grandfather · gen 4 (mat.)",
  "Прабабуся (4-те покоління по матері)": "great-grandmother · gen 4 (mat.)",
  "Прапрадід (5-те покоління по батькові)": "2× great-grandfather · gen 5 (pat.)",
  "Прапрабабуся (5-те покоління по батькові)": "2× great-grandmother · gen 5 (pat.)",
  "Прапрадід (5-те покоління по матері)": "2× great-grandfather · gen 5 (mat.)",
  "пра3дід (6-те покоління по батькові)": "3× great-grandfather · gen 6 (pat.)",
  "пра3бабуся (6-те покоління по батькові)": "3× great-grandmother · gen 6 (pat.)",
  "пра4дід (7-ме покоління по батькові)": "4× great-grandfather · gen 7 (pat.)",
  "пра4бабуся (7-ме покоління по батькові)": "4× great-grandmother · gen 7 (pat.)",
  "пра5дід (8-ме покоління по батькові)": "5× great-grandfather · gen 8 (pat.)",
  "Батько Ксенії, Горпини та матері Прядка": "father of Kseniia",
  "Гіпотетичний батько Олексія Прядка": "hyp. father of Oleksii",
  "Гіпотетичний батько Андрія Мельника": "hyp. father of Andrii",
  "Гіпотетична мати Андрія Мельника": "hyp. mother of Andrii",
  "Сестра Ксенії, мати М. О. Прядка": "sister of Kseniia",
  "Син Тимофія Прядка (гіпотеза)": "son of Tymofii",
};

function cardRelationLabel(person: Person): string {
  const raw = person.role || person.generationLabel || "";
  if (lang === "en") return CARD_RELATION_EN[raw] ?? relationLabel(person);
  return CARD_RELATION_UK[raw] ?? relationLabel(person);
}

function fitText(text: SVGTextElement, max: number, start: number, min: number): void {
  let size = start;
  text.style.fontSize = `${size}px`;
  while (text.getComputedTextLength() > max && size > min) {
    size -= 0.25;
    text.style.fontSize = `${size}px`;
  }
}

function fitCardLabels(): void {
  svg.querySelectorAll<SVGGElement>(".node").forEach((node) => {
    const width = Number(node.querySelector(".card")?.getAttribute("width") ?? 196);
    const role = node.querySelector<SVGTextElement>(".role");
    if (role) fitText(role, width - 14, 8.5, 6.25);
    const max = width - 56;
    node.querySelectorAll<SVGTextElement>(".name, .given").forEach((text) => fitText(text, max, 11.5, 9));
    node.querySelectorAll<SVGTextElement>(".dates, .maiden").forEach((text) => fitText(text, max, 10, 6.5));
    const given = node.querySelector<SVGTextElement>(".given");
    if (!given || given.getComputedTextLength() <= max) return;
    const words = (given.textContent ?? "").trim().split(/\s+/);
    if (words.length < 2) return;
    given.replaceChildren();
    const first = document.createElementNS("http://www.w3.org/2000/svg", "tspan");
    first.setAttribute("x", "46");
    first.setAttribute("dy", "0");
    first.textContent = words[0];
    const second = document.createElementNS("http://www.w3.org/2000/svg", "tspan");
    second.setAttribute("x", "46");
    second.setAttribute("dy", "13");
    second.textContent = words.slice(1).join(" ");
    given.append(first, second);
    fitText(given, max, 11, 9);
    const dates = node.querySelector<SVGTextElement>(".dates");
    const maiden = node.querySelector<SVGTextElement>(".maiden");
    if (dates) dates.setAttribute("y", "80");
    if (maiden) maiden.setAttribute("y", "96");
  });
}

function deathDate(person: Person): string | null {
  const display = person.death?.display?.trim();
  if (!display || !/\d/.test(display)) return null;
  return display;
}

function datesLine(person: Person): string {
  const bits: string[] = [];
  if (person.birth?.display) bits.push(localizeDate(person.birth.display, lang));
  const died = deathDate(person);
  if (died) bits.push(localizeDate(died, lang));
  return bits.join(" — ");
}

function sourceLabel(person: Person): string {
  const labels = person.sourceIds
    .map((id) => sourcesById.get(id))
    .filter(Boolean)
    .map((s) => (s!.type === "family" ? ui().familyAccount : localizedSourceLabel(s!, lang)));
  return labels.join(" · ");
}

function ancestorsAndDescendants(id: string): Set<string> {
  const set = new Set<string>([id]);
  const walkUp = (pid: string) => {
    const p = peopleById.get(pid);
    if (!p) return;
    for (const parent of [p.fatherId, p.motherId]) {
      if (parent && !set.has(parent)) {
        set.add(parent);
        walkUp(parent);
      }
    }
  };
  const walkDown = (pid: string) => {
    for (const child of childrenOf.get(pid) ?? []) {
      if (!set.has(child)) {
        set.add(child);
        walkDown(child);
      }
    }
  };
  walkUp(id);
  walkDown(id);
  const person = peopleById.get(id);
  for (const spouse of person?.spouseIds ?? []) set.add(spouse);
  return set;
}

function cardBottom(node: LayoutNode): { x: number; y: number } {
  return { x: node.x + node.w / 2, y: node.y + node.h };
}

function cardTop(node: LayoutNode): { x: number; y: number } {
  return { x: node.x + node.w / 2, y: node.y };
}

function branchClass(level: Evidence, extra = ""): string {
  return `branch ${level}${extra ? ` ${extra}` : ""}`;
}

function linePath(x1: number, y1: number, x2: number, y2: number, level: Evidence, extra = "", attrs = ""): string {
  const delay = 0.28 + ((layout.height - Math.min(y1, y2)) / Math.max(layout.height, 1)) * 1.7;
  return `<path class="${branchClass(level, extra)}" pathLength="1" style="animation-delay:${delay.toFixed(2)}s" ${attrs} d="M ${x1} ${y1} L ${x2} ${y2}" />`;
}

const drawnBuses: { y: number; x1: number; x2: number; family: string }[] = [];

function claimBus(y: number, x1: number, x2: number, family: string): number {
  let bus = y;
  const left = Math.min(x1, x2);
  const right = Math.max(x1, x2);
  while (drawnBuses.some((seg) => Math.abs(seg.y - bus) < 7 && seg.x1 < right && seg.x2 > left && seg.family !== family)) {
    bus += 8;
  }
  drawnBuses.push({ y: bus, x1: left, x2: right, family });
  return bus;
}

function maidenNote(person: Person): string {
  if (!person.maidenName) return "";
  if (person.surname && person.maidenName === person.surname) return "";
  return lang === "en" ? `née ${transliterate(person.maidenName)}` : `дів. ${person.maidenName}`;
}

function genitiveWord(word: string, sex: Person["sex"]): string {
  if (!word || word.startsWith("[") || word.includes("?")) return word;
  if (word.includes(" / ")) return word.split(" / ").map((part) => genitiveWord(part, sex)).join(" / ");
  if (/(івна|ївна|овна|ична)$/u.test(word)) return word.replace(/а$/u, "и");
  if (/(ович|евич|йович|ич)$/u.test(word)) return `${word}а`;
  if (sex === "f" || /[ая]$/u.test(word)) {
    if (word.endsWith("ія")) return `${word.slice(0, -1)}ї`;
    if (word.endsWith("я")) return `${word.slice(0, -1)}і`;
    if (word.endsWith("а")) return `${word.slice(0, -1)}и`;
    return word;
  }
  if (word.endsWith("ій")) return `${word.slice(0, -1)}я`;
  if (word.endsWith("ь")) return `${word.slice(0, -1)}я`;
  if (word.endsWith("о")) return `${word.slice(0, -1)}а`;
  if (word === "Яків") return "Якова";
  return `${word}а`;
}

function parentName(person: Person): string {
  if (lang === "en") return [transliterate(person.id === "mariia-maryna" ? "Марія" : person.givenName), person.patronymic ? transliterate(person.patronymic) : ""].filter(Boolean).join(" ");
  const given = genitiveWord(person.givenName, person.sex);
  const patronymic = person.patronymic ? genitiveWord(person.patronymic, person.sex) : "";
  return [given, patronymic].filter(Boolean).join(" ");
}

function parentageLine(person: Person): string {
  const parents = [person.fatherId, person.motherId]
    .map((id) => (id ? peopleById.get(id) : undefined))
    .filter((item): item is Person => Boolean(item));
  if (!parents.length) return "";
  const names = parents.map(parentName).join(lang === "en" ? " and " : " та ");
  const lead = person.sex === "f" ? ui().daughterOf : ui().sonOf;
  return `${lead} ${names}`;
}

function spouseLine(person: Person): string {
  const spouseId = person.spouseIds[0];
  const spouse = spouseId ? peopleById.get(spouseId) : undefined;
  if (!spouse) return "";
  const label = spouse.sex === "f" ? ui().wifeLabel : ui().husbandLabel;
  return `${label}: ${personName(spouse, lang)}`;
}

function familyBranches(): string[] {
  const families = new Map<string, { parentIds: string[]; childIds: string[] }>();
  for (const person of data.people) {
    const parentIds = [person.fatherId, person.motherId].filter((id): id is string => Boolean(id));
    if (!parentIds.length) continue;
    const key = [...parentIds].sort().join("+");
    const family = families.get(key) ?? { parentIds, childIds: [] };
    family.childIds.push(person.id);
    families.set(key, family);
  }

  const paths: string[] = [];
  drawnBuses.length = 0;
  for (const family of families.values()) {
    const parents = family.parentIds
      .map((id) => ({ id, node: layout.nodes.get(id) }))
      .filter((item): item is { id: string; node: LayoutNode } => Boolean(item.node))
      .sort((a, b) => a.node.x - b.node.x);
    const children = family.childIds
      .map((id) => ({ id, node: layout.nodes.get(id) }))
      .filter((item): item is { id: string; node: LayoutNode } => Boolean(item.node))
      .sort((a, b) => a.node.x - b.node.x);
    if (!parents.length || !children.length) continue;

    const parentLevel = parents.map((item) => personEvidence(item.id)).reduce(weakerEvidence);
    const childLevel = children.map((item) => personEvidence(item.id)).reduce(weakerEvidence);
    const familyLevel = weakerEvidence(parentLevel, childLevel);

    const childTopY = Math.min(...children.map((c) => c.node.y));
    const parentBottom = Math.max(...parents.map((p) => p.node.y + p.node.h));
    const familyKey = [...family.parentIds].sort().join("+");
    const childXs = children.map((c) => cardTop(c.node).x);
    const busY = claimBus(Math.max(childTopY - 18, parentBottom + 14), Math.min(...childXs), Math.max(...childXs), familyKey);
    const coupleEdge = family.parentIds.length === 2 ? `data-edge="couple:${familyKey}"` : "";
    const dropAttr = (id: string) => `data-edge="${family.parentIds.map((parent) => `down:${parent}>${id}`).join(" ")}" data-parent-of="${id}"`;

    let stemX: number;
    let stemStartY: number;
    if (parents.length === 1) {
      const start = cardBottom(parents[0].node);
      stemX = start.x;
      stemStartY = start.y;
    } else {
      const left = parents[0];
      const right = parents[parents.length - 1];
      const sameRow = Math.abs(left.node.y - right.node.y) < 4;
      const gap = right.node.x - (left.node.x + left.node.w);
      const adjacent = sameRow && gap >= -2 && gap < 48;
      if (adjacent) {
        const barY = left.node.y + left.node.h / 2;
        const leftEdge = left.node.x + left.node.w;
        const rightEdge = right.node.x;
        paths.push(linePath(leftEdge, barY, rightEdge, barY, weakerEvidence(personEvidence(left.id), personEvidence(right.id)), "couple", coupleEdge));
        paths.push(`<circle class="couple-ring ${familyLevel}" ${coupleEdge} cx="${(leftEdge + rightEdge) / 2}" cy="${barY}" r="5" />`);
        stemX = (leftEdge + rightEdge) / 2;
        stemStartY = barY;
        paths.push(linePath(stemX, stemStartY, stemX, busY, familyLevel, "", `data-edge="stem:${familyKey}"`));
      } else {
        stemX = (Math.min(...childXs) + Math.max(...childXs)) / 2;
        stemStartY = busY;
        for (const parent of parents) {
          const start = cardBottom(parent.node);
          paths.push(linePath(start.x, start.y, start.x, busY, weakerEvidence(personEvidence(parent.id), childLevel), "", `data-edge="stem:${familyKey}"`));
        }
        const parentXs = parents.map((parent) => cardBottom(parent.node).x);
        const joinLeft = Math.min(stemX, ...parentXs);
        const joinRight = Math.max(stemX, ...parentXs);
        paths.push(linePath(joinLeft, busY, joinRight, busY, familyLevel, "", `data-edge="stem:${familyKey}"`));
      }
    }
    if (parents.length === 1) {
      paths.push(linePath(stemX, stemStartY, stemX, busY, weakerEvidence(personEvidence(parents[0].id), childLevel), "", `data-edge="stem:${familyKey}"`));
    }

    const spanLeft = Math.min(stemX, ...childXs);
    const spanRight = Math.max(stemX, ...childXs);
    if (spanRight - spanLeft > 0.5) {
      paths.push(linePath(spanLeft, busY, spanRight, busY, familyLevel, "", `data-edge="bus:${familyKey}"`));
    }
    for (const child of children) {
      const top = cardTop(child.node);
      paths.push(linePath(top.x, busY, top.x, top.y, weakerEvidence(parentLevel, personEvidence(child.id)), "", dropAttr(child.id)));
    }
  }
  return paths;
}

function spouseLinks(): string[] {
  const drawn = new Set<string>();
  const paths: string[] = [];
  for (const person of data.people) {
    for (const spouseId of person.spouseIds) {
      const key = [person.id, spouseId].sort().join("+");
      if (drawn.has(key)) continue;
      drawn.add(key);
      const sharedChild = (childrenOf.get(person.id) ?? []).some((childId) => (childrenOf.get(spouseId) ?? []).includes(childId));
      if (sharedChild) continue;
      const a = layout.nodes.get(person.id);
      const b = layout.nodes.get(spouseId);
      if (!a || !b) continue;
      const left = a.x <= b.x ? a : b;
      const right = a.x <= b.x ? b : a;
      if (Math.abs(left.y - right.y) > 4) continue;
      const gap = right.x - (left.x + left.w);
      if (gap < -2 || gap > 48) continue;
      const y = left.y + left.h / 2;
      const level = weakerEvidence(personEvidence(person.id), personEvidence(spouseId));
      const coupleAttr = `data-edge="couple:${[person.id, spouseId].sort().join("+")}" data-couple="${person.id} ${spouseId}"`;
      paths.push(linePath(left.x + left.w, y, right.x, y, level, "couple", coupleAttr));
      paths.push(`<circle class="couple-ring ${level}" ${coupleAttr} cx="${(left.x + left.w + right.x) / 2}" cy="${y}" r="5" />`);
    }
  }
  return paths;
}

function initials(person: Person): string {
  const shown = lang === "en" ? transliterate(person.givenName) : person.givenName;
  const first = shown.trim().charAt(0);
  const secondSource = lang === "en" ? transliterate(person.surname || person.patronymic || person.givenName) : (person.surname || person.patronymic || person.givenName);
  const second = (secondSource.trim().charAt(0) || shown.trim().charAt(1) || "").charAt(0);
  return `${first}${second}`.toUpperCase();
}

function renderTree(): void {
  const branches = [...familyBranches(), ...spouseLinks()];
  const cards: string[] = [];
  const rowYs = [...new Set([...layout.nodes.values()].map((node) => node.y))].sort((a, b) => a - b);

  data.people.forEach((person) => {
    const node = layout.nodes.get(person.id)!;
    const dates = datesLine(person);
    const evidence = statusClass(person);
    const fromTrunk = rowYs.length - 1 - rowYs.indexOf(node.y);
    const delay = (prefersReducedMotion() ? 900 : 1900) + fromTrunk * (prefersReducedMotion() ? 70 : 140);
    cards.push(`
      <g class="node ${evidence} ${person.highlight ? "root" : ""} ${person.line === "collateral" || person.line === "sibling" || person.line === "spouse" ? "collateral" : ""}"
         data-id="${person.id}" transform="translate(${node.x} ${node.y})" style="--delay:${delay}ms">
        <rect class="card" width="${node.w}" height="${node.h}" rx="18" />
        <circle class="medal" cx="24" cy="${node.h / 2}" r="15" />
        <text class="mono" x="24" y="${node.h / 2 + 4}">${escapeXml(initials(person))}</text>
        <path class="leaf" d="M ${node.w - 18} ${node.h - 16} C ${node.w - 8} ${node.h - 20}, ${node.w - 6} ${node.h - 10}, ${node.w - 16} ${node.h - 6} C ${node.w - 22} ${node.h - 12}, ${node.w - 24} ${node.h - 18}, ${node.w - 18} ${node.h - 16} Z" />
        <clipPath id="clip-${person.id}"><rect width="${node.w}" height="${node.h}" rx="18"/></clipPath>
        <g clip-path="url(#clip-${person.id})">
        <text class="role" x="8" y="15">${evidenceBadge(evidence)} ${escapeXml(cardRelationLabel(person))}</text>
        <text class="name" x="46" y="34">${escapeXml(lang === "en" ? transliterate(person.surname || (person.id === "mariia-maryna" ? "Марія" : person.givenName)) : (person.surname || (person.id === "mariia-maryna" ? "Марія" : person.givenName)))}</text>
        <text class="given" x="46" y="50">${escapeXml(person.surname ? (lang === "en" ? transliterate(`${person.id === "mariia-maryna" ? "Марія" : person.givenName}${person.patronymic ? " " + person.patronymic : ""}`) : `${person.id === "mariia-maryna" ? "Марія" : person.givenName}${person.patronymic ? " " + person.patronymic : ""}`) : (person.patronymic ? (lang === "en" ? transliterate(person.patronymic) : person.patronymic) : ""))}</text>
        <text class="dates" x="46" y="66">${escapeXml(dates || (person.places[0] ? localizePlace(person.places[0], lang) : "") || nameSubtitle(person, lang))}</text>
        ${maidenNote(person) ? `<text class="maiden" x="46" y="82">${escapeXml(maidenNote(person))}</text>` : ""}
        </g>
      </g>
    `);
  });

  sizeTreeSvg();
  svg.innerHTML = `
    <g class="viewport">
    <defs>
      <radialGradient id="parchment" cx="50%" cy="40%" r="70%">
        <stop offset="0%" stop-color="#FDFBF5"/>
        <stop offset="70%" stop-color="#F6F0E0"/>
        <stop offset="100%" stop-color="#EADFCB"/>
      </radialGradient>
      <linearGradient id="trunk" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#5E3E28"/>
        <stop offset="50%" stop-color="#8A6040"/>
        <stop offset="100%" stop-color="#543622"/>
      </linearGradient>
    </defs>
    <rect width="${layout.width}" height="${layout.height}" fill="url(#parchment)"/>
    <rect class="half-tint paternal-half" x="0" y="0" width="${layout.centerX}" height="${layout.height}" />
    <rect class="half-tint maternal-half" x="${layout.centerX}" y="0" width="${layout.width - layout.centerX}" height="${layout.height}" />
    <line class="half-axis" x1="${layout.centerX}" y1="18" x2="${layout.centerX}" y2="${layout.height - 18}" />
    <text class="half-label paternal-half-label" x="${layout.centerX - 18}" y="28" text-anchor="end">${escapeXml(ui().paternalHalf)}</text>
    <text class="half-label maternal-half-label" x="${layout.centerX + 18}" y="28" text-anchor="start">${escapeXml(ui().maternalHalf)}</text>
    <g class="foliage">
      <ellipse cx="${layout.width * 0.22}" cy="220" rx="260" ry="180" />
      <ellipse cx="${layout.width * 0.78}" cy="260" rx="280" ry="190" />
      <ellipse cx="${layout.width * 0.5}" cy="${layout.height - 180}" rx="220" ry="120" />
    </g>
    <g class="trunk-group">
      <path class="trunk" d="M ${layout.nodes.get("oleksandr")!.x + 70} ${layout.height - 8}
        C ${layout.nodes.get("oleksandr")!.x + 68} ${layout.height - 40}, ${layout.nodes.get("oleksandr")!.x + 74} ${layout.nodes.get("oleksandr")!.y + layout.nodes.get("oleksandr")!.h + 6}, ${layout.nodes.get("oleksandr")!.x + 79} ${layout.nodes.get("oleksandr")!.y + layout.nodes.get("oleksandr")!.h}
        L ${layout.nodes.get("oleksandr")!.x + 97} ${layout.nodes.get("oleksandr")!.y + layout.nodes.get("oleksandr")!.h}
        C ${layout.nodes.get("oleksandr")!.x + 92} ${layout.nodes.get("oleksandr")!.y + layout.nodes.get("oleksandr")!.h + 6}, ${layout.nodes.get("oleksandr")!.x + 100} ${layout.height - 40}, ${layout.nodes.get("oleksandr")!.x + 98} ${layout.height - 8} Z"/>
    </g>
    <g class="branches">${branches.join("")}</g>
    <g class="nodes">${cards.join("")}</g>
    </g>
  `;
  fitCardLabels();
  applyTransformNow();

  svg.querySelectorAll<SVGGElement>(".node").forEach((el) => {
    const id = el.dataset.id!;
    el.addEventListener("pointerenter", (ev) => {
      if (ev.pointerType === "touch") return;
      hoverId = id;
      applyHighlight();
      showTooltip(id, ev.clientX, ev.clientY);
    });
    el.addEventListener("pointermove", (ev) => {
      if (hoverId === id) showTooltip(id, ev.clientX, ev.clientY);
    });
    el.addEventListener("pointerleave", () => {
      hoverId = null;
      applyHighlight();
      hideTooltip();
    });
  });

  startIntro();
}

let introTimer = 0;
let introFinished = false;

function settleTree(): void {
  introFinished = true;
  if (introTimer) {
    window.clearTimeout(introTimer);
    introTimer = 0;
  }
  svg.classList.add("grown");
  svg.classList.add("settled");
}

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function prefersSimpleIntro(): boolean {
  return prefersReducedMotion() || window.innerWidth < 820;
}

let bloomStarted = false;
let loadIntroStarted = false;

function startBloom(): void {
  const ambient = document.querySelector<HTMLElement>(".ambient");
  if (!ambient || bloomStarted) return;
  bloomStarted = true;
  ambient.classList.add("bloomed");
}

function playLoadIntro(): void {
  if (loadIntroStarted) return;
  loadIntroStarted = true;
  document.body.classList.add("intro-playing");
  const screen = document.querySelector<HTMLElement>("#intro-screen");
  screen?.classList.add("blooming");
  window.setTimeout(() => {
    screen?.classList.add("intro-done");
    document.body.classList.remove("intro-playing");
    document.body.classList.add("intro-finished");
    startBloom();
    if (viewMode === "tree") {
      settleTree();
      fitTree(true);
    }
    window.setTimeout(() => screen?.remove(), 700);
  }, 2500);
}

function startIntro(): void {
  if (introFinished) {
    settleTree();
    return;
  }
  if (stageWrap.hidden) return;
  svg.classList.remove("settled");
  svg.classList.add("grown");
  introTimer = window.setTimeout(settleTree, prefersReducedMotion() ? 2400 : prefersSimpleIntro() ? 3200 : 3600);
}

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function branchIds(branch: "paternal" | "maternal"): Set<string> {
  return new Set(data.people.filter((person) => person.branch === branch).map((person) => person.id));
}

function edgeMatches(edge: string, lit: Set<string>): boolean {
  if (!edge) return false;
  if (edge.split(/\s+/).some((part) => lit.has(part))) return true;
  if (!edge.startsWith("stem:") && !edge.startsWith("bus:")) return false;
  const parents = edge.slice(edge.indexOf(":") + 1).split("+").filter(Boolean);
  return [...lit].some((id) => id.startsWith("down:") && parents.includes(id.slice(5, id.indexOf(">"))));
}

function lineOwners(path: SVGElement): string[] {
  return `${path.getAttribute("data-parent-of") ?? ""} ${path.getAttribute("data-parents-of") ?? ""} ${path.getAttribute("data-couple") ?? ""}`
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

function applyHighlight(): void {
  const focus = hoverId ?? selectedId;
  const related = focus ? ancestorsAndDescendants(focus) : null;
  const branch = !focus && branchFocus ? branchIds(branchFocus) : null;
  svg.querySelectorAll<SVGGElement>(".node").forEach((el) => {
    const id = el.dataset.id!;
    const person = peopleById.get(id);
    const onBranch = Boolean(branch && person && (person.branch === branchFocus || person.branch === "self"));
    el.classList.toggle("focus", focus === id);
    el.classList.toggle("related", Boolean(related?.has(id)) || onBranch);
    el.classList.toggle("branch-focus", onBranch);
    el.classList.toggle("dim", Boolean(related && !related.has(id)) || Boolean(branch && !onBranch));
  });
  const lit = focus ? highlightedEdgeIds(focus, peopleById, childrenOf) : null;
  svg.querySelectorAll<SVGElement>(".branch, .couple-ring").forEach((path) => {
    const edge = path.getAttribute("data-edge") ?? "";
    const owners = lineOwners(path);
    const parentFocus = Boolean(lit && edgeMatches(edge, lit));
    const branchLine = Boolean(branch && owners.some((id) => branch.has(id) || peopleById.get(id)?.branch === "self"));
    path.classList.toggle("parent-focus", parentFocus);
    path.classList.toggle("branch-focus", branchLine && !parentFocus);
    path.classList.toggle("dim", (Boolean(lit) && !parentFocus) || Boolean(branch && !branchLine));
  });
  const caption = document.querySelector<HTMLElement>("#hover-caption");
  if (caption) {
    if (focus && peopleById.get(focus)) {
      caption.hidden = false;
      caption.textContent = relationLines(peopleById.get(focus)!, data.meta.rootId, peopleById, childrenOf, (person) => crumbName(person)).join("\n");
    } else caption.hidden = true;
  }
  document.querySelectorAll<HTMLButtonElement>("[data-branch]").forEach((btn) => {
    const pressed = branchFocus === btn.dataset.branch;
    btn.setAttribute("aria-pressed", String(pressed));
    btn.classList.toggle("pressed", pressed);
  });
}

function showTooltip(id: string, x: number, y: number): void {
  const person = peopleById.get(id)!;
  const strings = ui();
  tooltip.hidden = false;
  tooltip.innerHTML = `
    <strong>${escapeXml(personName(person, lang))}</strong>
    <span>${escapeXml(relationLabel(person))}</span>
    ${person.birth ? `<span>${strings.born}: ${escapeXml(localizeDate(person.birth.display, lang))}${person.birth.place ? " · " + escapeXml(localizePlace(person.birth.place, lang)) : ""}</span>` : ""}
    ${deathDate(person) ? `<span>${strings.died}: ${escapeXml(localizeDate(deathDate(person)!, lang))}${person.death?.place ? " · " + escapeXml(localizePlace(person.death.place, lang)) : ""}</span>` : ""}
    <span>${escapeXml(sourceLabel(person) || strings.familyAccount)}</span>
  `;
  const pad = 14;
  const rect = tooltip.getBoundingClientRect();
  let left = x + 16;
  let top = y + 16;
  if (left + rect.width > window.innerWidth - pad) left = x - rect.width - 12;
  if (top + rect.height > window.innerHeight - pad) top = y - rect.height - 12;
  tooltip.style.left = `${Math.max(pad, left)}px`;
  tooltip.style.top = `${Math.max(pad, top)}px`;
  const caption = document.querySelector<HTMLElement>("#hover-caption");
  if (caption && !caption.hidden) {
    caption.style.left = `${Math.max(pad, Math.min(x + 12, window.innerWidth - caption.offsetWidth - pad))}px`;
    caption.style.top = `${Math.max(pad, y - caption.offsetHeight - 12)}px`;
    caption.style.bottom = "auto";
    caption.style.transform = "none";
  }
}

function hideTooltip(): void {
  tooltip.hidden = true;
  const caption = document.querySelector<HTMLElement>("#hover-caption");
  if (caption) caption.hidden = true;
}

function personLink(id: string | null): string {
  if (!id) return "";
  const p = peopleById.get(id);
  if (!p) return "";
  return `<button type="button" class="chip" data-goto="${id}">${escapeXml(personName(p, lang))}</button>`;
}

function sourceBadge(person: Person): string {
  const strings = ui();
  if (person.status === "hypothesis" || person.parentLink === "hypothesis") return strings.sourceBadgeHypothesis;
  if (person.status === "archive") return strings.sourceBadgeArchive;
  return strings.sourceBadgeFamily;
}

function scanFigure(scan: Scan, personId: string): string {
  const strings = ui();
  const others = scan.personIds
    .filter((pid) => pid !== personId)
                  .map((pid) => { const other = peopleById.get(pid); return other ? personName(other, lang) : ""; })
    .filter(Boolean);
  return `
    <figure class="scan">
      <button type="button" class="scan-btn" data-scan="${scan.id}">
        <img src="${asset(scan.file)}" alt="${escapeXml(scanTitle(scan, lang))}" loading="lazy" />
      </button>
      <figcaption>${escapeXml(localizeCitation(scan.citation, lang))}</figcaption>
      <span class="sr-only">${escapeXml(scanTitle(scan, lang))}</span>
      ${others.length ? `<p class="shared-scan">${strings.sharedScan}: ${escapeXml(others.join(", "))}</p>` : ""}
    </figure>`;
}

function searchNote(personId: string): string {
  const uk: Record<string, string> = {
    "ivan-mokhnach": "Сторінки сповідних розписів Полонного 1913 р. з дворами Мохначів: тут шукали Ксенію та Горпину — не знайдено. Іван відомий лише з по батькові Ксенії.",
    kseniia: "Сторінки сповідних розписів Полонного 1913 р. з дворами Мохначів і покажчик Покровської парафії: Ксенію тут шукали — не знайдено.",
    horpyna: "Сторінки сповідних розписів Полонного 1913 р. з дворами Мохначів і покажчик Покровської парафії: Горпину тут шукали — не знайдено.",
  };
  const en: Record<string, string> = {
    "ivan-mokhnach": "Pages of the 1913 Polonne confession lists for the Mokhnach households: Kseniia and Horpyna were searched for here and not found. Ivan is known only from Kseniia's patronymic.",
    kseniia: "Pages of the 1913 Polonne confession lists for the Mokhnach households, and the Pokrovska parish index: Kseniia was searched for here and not found.",
    horpyna: "Pages of the 1913 Polonne confession lists for the Mokhnach households, and the Pokrovska parish index: Horpyna was searched for here and not found.",
  };
  const table = lang === "en" ? en : uk;
  return table[personId] ?? (lang === "en" ? "These pages were searched, and this person was not found there." : "Ці сторінки переглядали, але цієї людини там не знайдено.");
}

function openPerson(id: string): void {
  selectedId = id;
  applyHighlight();
  hideTooltip();
  const person = peopleById.get(id)!;
  const strings = ui();
  const children = childrenOf.get(id) ?? [];
  const scans = person.scanIds.map((sid) => scansById.get(sid)).filter((s): s is Scan => Boolean(s));
  const confirmedScans = scans.filter((scan) => scan.kind !== "searched-not-found");
  const searchedScans = scans.filter((scan) => scan.kind === "searched-not-found");
  const familyOnly = person.sourceIds.every((sid) => sourcesById.get(sid)?.type === "family") && confirmedScans.length === 0;
  const onlineLinks = [
    ...person.links,
    ...person.sourceIds.map((sid) => sourcesById.get(sid)).filter((s) => s?.href).map((s) => ({ label: s!.label, href: s!.href! })),
  ];
  panel.hidden = false;
  sheetBackdrop.hidden = false;
  panel.classList.toggle("sheet", isPhoneLayout());
  panel.innerHTML = `
    <div class="panel-head">
      <div>
        <p class="role-line">${escapeXml(relationLabel(person))}</p>
        ${relationLines(person, data.meta.rootId, peopleById, childrenOf, (item) => crumbName(item)).map((line) => `<p class="crumb">${escapeXml(line)}</p>`).join("")}
        <h2>${escapeXml(personName(person, lang))}</h2>
        ${nameSubtitle(person, lang) ? `<p class="name-variant">${escapeXml(nameSubtitle(person, lang))}</p>` : ""}
        ${nameExplanation(person, lang) ? `<p class="name-note">${escapeXml(nameExplanation(person, lang))}</p>` : ""}
        ${maidenNote(person) && !personName(person, lang).includes(lang === "en" ? transliterate(person.maidenName ?? "") : (person.maidenName ?? "")) ? `<p class="maiden-line">${escapeXml(maidenNote(person))}</p>` : ""}
        ${parentageLine(person) ? `<p class="parentage">${escapeXml(parentageLine(person))}</p>` : ""}
        ${spouseLine(person) ? `<p class="spouse-line">${escapeXml(spouseLine(person))}</p>` : ""}
        <p class="status-pill ${statusClass(person)}">${escapeXml(sourceBadge(person))}</p>
      </div>
      <button type="button" class="icon-btn" id="panel-close" aria-label="${strings.close}">×</button>
    </div>
    <div class="panel-body">
      ${person.maidenName ? `<p><b>${strings.maiden}:</b> ${escapeXml(lang === "en" ? transliterate(person.maidenName) : person.maidenName)}</p>` : ""}
      ${person.marriedSurname ? `<p><b>${strings.married}:</b> ${escapeXml(lang === "en" ? transliterate(person.marriedSurname) : person.marriedSurname)}</p>` : ""}
      ${person.birth ? `<p><b>${strings.born}:</b> ${escapeXml(localizeDate(person.birth.display, lang))}${person.birth.place ? ", " + escapeXml(localizePlace(person.birth.place, lang)) : ""}</p>` : ""}
      ${deathDate(person) ? `<p><b>${strings.died}:</b> ${escapeXml(localizeDate(deathDate(person)!, lang))}${person.death?.place ? ", " + escapeXml(localizePlace(person.death.place, lang)) : ""}</p>` : ""}
      ${person.places.length ? `<p><b>${strings.places}:</b> ${escapeXml(person.places.map((place) => localizePlace(place, lang)).join(" · "))}</p>` : ""}
      ${person.parentLink === "hypothesis" ? `<p class="hyp-note">${strings.hypothesisLink}</p>` : ""}
      <div class="walk">
        <div>
          <b>${strings.walkParents}</b>
          <div class="walk-row">
            ${person.fatherId ? personLink(person.fatherId) : ""}
            ${person.motherId ? personLink(person.motherId) : ""}
            ${!person.fatherId && !person.motherId ? "<span>—</span>" : ""}
          </div>
        </div>
        <div>
          <b>${strings.walkChildren}</b>
          <div class="walk-row">${children.length ? children.map(personLink).join("") : "<span>—</span>"}</div>
        </div>
      </div>
      ${personNotes(person, lang).length ? `<h3>${strings.notes}</h3><ul>${personNotes(person, lang).map((n) => `<li>${escapeXml(n)}</li>`).join("")}</ul>` : ""}
      <h3>${strings.sources}</h3>
      ${familyOnly ? `<p class="family-only">${strings.familyOnly}</p>` : ""}
      <ul>${person.sourceIds
        .map((sid) => sourcesById.get(sid))
        .filter(Boolean)
        .map((s) => `<li><span class="status-pill ${s!.type === "family" ? "family" : s!.type === "archive" ? "archive" : "hypothesis"}">${escapeXml(s!.type === "family" ? strings.sourceBadgeFamily : localizedSourceLabel(s!, lang))}</span> ${escapeXml(localizeCitation(s!.citation, lang))}</li>`)
        .join("")}</ul>
      ${
        onlineLinks.length
          ? onlineLinks.map((l) => `<p><a href="${l.href}" target="_blank" rel="noreferrer">${escapeXml(localizeCitation(l.label, lang))}</a></p>`).join("")
          : scans.length
            ? `<p class="muted">${strings.noOnlineLink}</p>`
            : ""
      }
      ${confirmedScans.length ? `<h3>${strings.scans}</h3>${confirmedScans.map((scan) => scanFigure(scan, person.id)).join("")}` : ""}
      ${
        searchedScans.length
          ? `<section class="scan-search"><h3>${strings.searchedScans}</h3><p class="scan-search-note">${escapeXml(searchNote(person.id))}</p>${searchedScans.map((scan) => scanFigure(scan, person.id)).join("")}</section>`
          : confirmedScans.length || familyOnly
            ? ""
            : `<p class="family-only">${strings.familyOnly}</p>`
      }
    </div>
  `;
  panel.querySelector("#panel-close")?.addEventListener("click", closePanel);
  panel.querySelectorAll<HTMLButtonElement>("[data-goto]").forEach((btn) => {
    btn.addEventListener("click", () => openPerson(btn.dataset.goto!));
  });
  panel.querySelectorAll<HTMLButtonElement>("[data-scan]").forEach((btn) => {
    btn.addEventListener("click", () => openLightbox(btn.dataset.scan!));
  });
  panel.querySelectorAll<HTMLImageElement>(".scan img").forEach((img) => {
    img.addEventListener("error", () => {
      img.replaceWith(Object.assign(document.createElement("p"), { className: "family-only", textContent: img.alt }));
    });
  });
}

function closePanel(): void {
  selectedId = null;
  panel.hidden = true;
  sheetBackdrop.hidden = true;
  applyHighlight();
}

function openLightbox(scanId: string): void {
  const scan = scansById.get(scanId);
  if (!scan) return;
  lightboxScale = 1;
  lightboxX = 0;
  lightboxY = 0;
  lightbox.hidden = false;
  lightbox.innerHTML = `
    <div class="lightbox-bar">
      <p>${escapeXml(scanTitle(scan, lang))}</p>
      <button type="button" id="lb-close">${ui().close}</button>
    </div>
    <div class="lightbox-stage" id="lb-stage">
      <img id="lb-img" src="${asset(scan.file)}" alt="${escapeXml(scanTitle(scan, lang))}" />
    </div>
    <p class="lightbox-cite">${escapeXml(localizeCitation(scan.citation, lang))}</p>
  `;
  const img = lightbox.querySelector<HTMLImageElement>("#lb-img")!;
  const lbStage = lightbox.querySelector<HTMLElement>("#lb-stage")!;
  const apply = () => {
    img.style.transform = `translate3d(${lightboxX}px, ${lightboxY}px, 0) scale(${lightboxScale})`;
  };
  apply();
  lightbox.querySelector("#lb-close")?.addEventListener("click", closeLightbox);
  lbStage.addEventListener("wheel", (ev) => {
    ev.preventDefault();
    lightboxScale = Math.min(6, Math.max(0.6, lightboxScale * (ev.deltaY < 0 ? 1.12 : 0.9)));
    apply();
  }, { passive: false });
  const pts = new Map<number, { x: number; y: number }>();
  let lx = 0;
  let ly = 0;
  let pinch0 = 0;
  let scale0 = 1;
  lbStage.addEventListener("pointerdown", (ev) => {
    pts.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    lbStage.setPointerCapture(ev.pointerId);
    lx = ev.clientX;
    ly = ev.clientY;
    if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      pinch0 = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      scale0 = lightboxScale;
    }
  });
  lbStage.addEventListener("pointermove", (ev) => {
    if (!pts.has(ev.pointerId)) return;
    pts.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      lightboxScale = Math.min(6, Math.max(0.6, scale0 * (dist / pinch0)));
      apply();
      return;
    }
    lightboxX += ev.clientX - lx;
    lightboxY += ev.clientY - ly;
    lx = ev.clientX;
    ly = ev.clientY;
    apply();
  });
  const endLb = (ev: PointerEvent) => {
    pts.delete(ev.pointerId);
  };
  lbStage.addEventListener("pointerup", endLb);
  lbStage.addEventListener("pointercancel", endLb);
}

function closeLightbox(): void {
  lightbox.hidden = true;
}

let transformRaf = 0;
const MAX_SCALE = 4;

function sizeTreeSvg(): void {
  const rect = stage.getBoundingClientRect();
  svg.setAttribute("width", String(Math.max(1, rect.width)));
  svg.setAttribute("height", String(Math.max(1, rect.height)));
  svg.removeAttribute("viewBox");
}

function viewportTransform(): string {
  return `translate(${tx} ${ty}) scale(${scale})`;
}

function applyTransform(): void {
  if (transformRaf) return;
  transformRaf = requestAnimationFrame(() => {
    transformRaf = 0;
    svg.querySelector(".viewport")?.setAttribute("transform", viewportTransform());
  });
}

function applyTransformNow(): void {
  if (transformRaf) {
    cancelAnimationFrame(transformRaf);
    transformRaf = 0;
  }
  svg.style.transform = "";
  svg.querySelector(".viewport")?.setAttribute("transform", viewportTransform());
}

function boundsOf(ids: Iterable<string>): TreeLayout["bounds"] {
  const placed = [...ids].map((id) => layout.nodes.get(id)).filter((node): node is LayoutNode => Boolean(node));
  const pad = 36;
  const minX = Math.min(...placed.map((node) => node.x)) - pad;
  const minY = Math.min(...placed.map((node) => node.y)) - pad;
  const maxX = Math.max(...placed.map((node) => node.x + node.w)) + pad;
  const maxY = Math.max(...placed.map((node) => node.y + node.h)) + pad;
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
}

function viewFor(box: TreeLayout["bounds"]): { scale: number; tx: number; ty: number } {
  const rect = stage.getBoundingClientRect();
  const sx = (rect.width - 12) / box.width;
  const sy = (rect.height - 12) / box.height;
  const nextScale = Math.min(sx, sy);
  return {
    scale: nextScale,
    tx: (rect.width - box.width * nextScale) / 2 - box.minX * nextScale,
    ty: (rect.height - box.height * nextScale) / 2 - box.minY * nextScale,
  };
}

function animateView(next: { scale: number; tx: number; ty: number }): void {
  if (viewAnim) cancelAnimationFrame(viewAnim);
  if (prefersReducedMotion()) {
    scale = next.scale;
    tx = next.tx;
    ty = next.ty;
    applyTransformNow();
    return;
  }
  const from = { scale, tx, ty };
  const started = performance.now();
  const step = (now: number) => {
    const t = Math.min(1, (now - started) / 480);
    const eased = 1 - (1 - t) ** 3;
    scale = from.scale + (next.scale - from.scale) * eased;
    tx = from.tx + (next.tx - from.tx) * eased;
    ty = from.ty + (next.ty - from.ty) * eased;
    applyTransformNow();
    viewAnim = t < 1 ? requestAnimationFrame(step) : 0;
  };
  viewAnim = requestAnimationFrame(step);
}

function fitTree(animate = false): void {
  const next = viewFor(layout.bounds);
  if (animate) animateView(next);
  else {
    scale = next.scale;
    tx = next.tx;
    ty = next.ty;
    applyTransform();
  }
}

function fitBranch(branch: "paternal" | "maternal"): void {
  const ids = data.people.filter((person) => person.branch === branch || person.branch === "self").map((person) => person.id);
  animateView(viewFor(boundsOf(ids)));
}

function setBranchFocus(branch: "paternal" | "maternal" | null): void {
  branchFocus = branch;
  applyHighlight();
  if (viewMode === "list") {
    if (branch) {
      data.people.filter((person) => person.branch === branch || person.branch === "self").forEach((person) => expandedNodes.add(person.id));
      renderList();
      scrollListTo(`#outline-${branch}`);
    }
    return;
  }
  if (branch) fitBranch(branch);
  else fitTree(true);
}

function focusPerson(id: string, preferredScale?: number): void {
  const node = layout.nodes.get(id);
  if (!node) return;
  const rect = stage.getBoundingClientRect();
  scale = preferredScale ?? (window.innerWidth < 720 ? 1.05 : 1);
  const c = nodeCenter(node);
  tx = rect.width / 2 - c.x * scale;
  ty = rect.height * 0.62 - c.y * scale;
  applyTransform();
}

function initialView(): void {
  fitTree();
}

function renderLegend(): void {
  const strings = ui();
  const legendHtml = `
    <span class="lg archive"><b>✓</b> ${strings.confirmed}</span>
    <span class="lg family"><b>💬</b> ${strings.family}</span>
    <span class="lg hypothesis"><b>?</b> ${strings.hypothesis}</span>
    <span class="lg collateral">${strings.collateral}</span>
    <span class="updated">${ui().datesNote} · ${data.meta.updated}</span>
  `;
  document.querySelector("#legend")!.innerHTML = legendHtml;
  document.querySelector("#legend-sheet")!.innerHTML = legendHtml;
}

function renderChrome(): void {
  const strings = ui();
  document.querySelector("h1")!.textContent = strings.siteTitle;
  document.querySelector(".short-title")!.textContent = strings.shortTitle;
  document.querySelector("#legend-toggle")!.textContent = strings.legendButton;
  document.querySelector("#more-toggle")!.setAttribute("aria-label", strings.moreMenu);
  document.querySelector("#search-toggle")!.setAttribute("aria-label", strings.search);
  document.documentElement.lang = lang;
  document.title = strings.pageTitle;
  document.querySelector("#meta-description")?.setAttribute("content", strings.metaDescription);
  document.querySelectorAll<HTMLButtonElement>("[data-branch='paternal']").forEach((btn) => {
    btn.textContent = btn.closest(".mobile-lines, .more-menu") ? strings.paternalShort : strings.paternalLine;
    btn.setAttribute("aria-label", strings.paternalLine);
  });
  document.querySelectorAll<HTMLButtonElement>("[data-branch='maternal']").forEach((btn) => {
    btn.textContent = btn.closest(".mobile-lines, .more-menu") ? strings.maternalShort : strings.maternalLine;
    btn.setAttribute("aria-label", strings.maternalLine);
  });
  searchInput.placeholder = strings.searchPlaceholder;
  for (const id of ["#pdf-link", "#pdf-link-mobile"]) {
    const pdf = document.querySelector<HTMLAnchorElement>(id)!;
    pdf.href = asset(data.meta.pdf);
    pdf.textContent = strings.downloadPdf;
  }
  const langSwitch = document.querySelector<HTMLElement>("#lang-switch")!;
  langSwitch.setAttribute("aria-label", strings.languageSwitch);
  langSwitch.setAttribute("title", strings.languageSwitch);
  langSwitch.querySelectorAll<HTMLButtonElement>("[data-lang]").forEach((btn) => {
    const active = btn.dataset.lang === lang;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-pressed", String(active));
  });
  document.querySelector("#mode-tree")!.textContent = strings.treeMode;
  document.querySelector("#mode-list")!.textContent = strings.listMode;
  document.querySelectorAll<HTMLElement>("[data-i18n]").forEach((el) => {
    const key = el.dataset.i18n as keyof typeof strings;
    if (strings[key]) el.textContent = strings[key];
  });
  document.querySelectorAll<HTMLElement>("[data-i18n-title]").forEach((el) => {
    const key = el.dataset.i18nTitle as keyof typeof strings;
    if (strings[key]) {
      el.setAttribute("title", strings[key]);
      el.setAttribute("aria-label", strings[key]);
    }
  });
  syncFullscreenButton();
  renderLegend();
}

const expandedNodes = new Set<string>();
let listExpandReady = false;

function partnerIds(person: Person): string[] {
  const ids = new Set(person.spouseIds);
  for (const childId of childrenOf.get(person.id) ?? []) {
    const child = peopleById.get(childId);
    if (!child) continue;
    const other = child.fatherId === person.id ? child.motherId : child.fatherId;
    if (other) ids.add(other);
  }
  ids.delete(person.id);
  return [...ids];
}

function generationNumber(id: string): number {
  const gens = new Map<string, number>();
  const queue = [data.meta.rootId];
  gens.set(data.meta.rootId, 1);
  while (queue.length) {
    const currentId = queue.shift()!;
    const current = peopleById.get(currentId);
    const gen = gens.get(currentId) ?? 1;
    if (!current) continue;
    for (const parentId of [current.fatherId, current.motherId]) {
      if (!parentId || gens.has(parentId)) continue;
      gens.set(parentId, gen + 1);
      queue.push(parentId);
    }
    for (const childId of childrenOf.get(currentId) ?? []) {
      if (gens.has(childId)) continue;
      gens.set(childId, Math.max(1, gen - 1));
      queue.push(childId);
    }
    for (const partnerId of partnerIds(current)) {
      if (gens.has(partnerId)) continue;
      gens.set(partnerId, gen);
      queue.push(partnerId);
    }
  }
  return gens.get(id) ?? 1;
}

function crumbName(person: Person): string {
  const given = person.id === "mariia-maryna" ? "Марія" : person.givenName;
  return lang === "en" ? transliterate(given) : given;
}

function partnerMarkup(person: Person): string {
  const strings = ui();
  return partnerIds(person)
    .map((id) => peopleById.get(id))
    .filter((partner): partner is Person => Boolean(partner))
    .map((partner) => {
      const married = person.spouseIds.includes(partner.id);
      const prefix = married ? (partner.sex === "f" ? strings.andWife : strings.andHusband) : "•";
      const maiden = maidenNote(partner) ? ` (${maidenNote(partner)})` : "";
      return `<button type="button" class="partner-link" data-goto="${partner.id}">${escapeXml(prefix)} ${escapeXml(personName(partner, lang))}${escapeXml(maiden)}</button>`;
    })
    .join("");
}

function birthYear(person: Person): number {
  return person.birth?.year ?? 9999;
}

function byOlderFirst(a: string, b: string): number {
  const left = peopleById.get(a);
  const right = peopleById.get(b);
  if (!left || !right) return 0;
  const gen = generationNumber(b) - generationNumber(a);
  if (gen) return gen;
  const year = birthYear(left) - birthYear(right);
  if (year) return year;
  return personName(left, lang).localeCompare(personName(right, lang), lang === "en" ? "en" : "uk");
}

function outlineKids(id: string, skip: Set<string>): string[] {
  const person = peopleById.get(id);
  if (!person) return [];
  const kids: string[] = [];
  const add = (childId: string) => {
    if (!skip.has(childId) && !kids.includes(childId)) kids.push(childId);
  };
  for (const childId of childrenOf.get(id) ?? []) add(childId);
  for (const partnerId of partnerIds(person)) {
    for (const childId of childrenOf.get(partnerId) ?? []) add(childId);
  }
  return kids.sort((a, b) => {
    const left = peopleById.get(a);
    const right = peopleById.get(b);
    const year = birthYear(left ?? person) - birthYear(right ?? person);
    if (year) return year;
    return (left ? personName(left, lang) : a).localeCompare(right ? personName(right, lang) : b, lang === "en" ? "en" : "uk");
  });
}

function lineRoots(branch: "paternal" | "maternal"): string[] {
  const roots = data.people.filter((person) => person.branch === branch && !person.fatherId && !person.motherId);
  const ranked = [...roots].sort((a, b) => {
    const gen = generationNumber(b.id) - generationNumber(a.id);
    if (gen) return gen;
    if (a.sex !== b.sex) return a.sex === "m" ? -1 : b.sex === "m" ? 1 : 0;
    return byOlderFirst(a.id, b.id);
  });
  const chosen: string[] = [];
  const seen = new Set<string>();
  for (const person of ranked) {
    if (seen.has(person.id)) continue;
    const anchored = partnerIds(person).some((partnerId) => {
      const partner = peopleById.get(partnerId);
      return Boolean(partner?.fatherId || partner?.motherId);
    });
    if (anchored) continue;
    chosen.push(person.id);
    seen.add(person.id);
    partnerIds(person).forEach((partnerId) => seen.add(partnerId));
  }
  return chosen;
}

function renderOutlineNode(id: string, skip: Set<string>): string {
  if (skip.has(id)) return "";
  const person = peopleById.get(id);
  if (!person) return "";
  skip.add(id);
  partnerIds(person).forEach((partnerId) => skip.add(partnerId));
  const strings = ui();
  const nestedIds = outlineKids(id, skip);
  const open = expandedNodes.has(id);
  const dates = datesLine(person);
  const evidence = statusClass(person);
  const kids = open ? nestedIds.map((childId) => renderOutlineNode(childId, skip)).join("") : "";
  return `
    <li class="outline-node">
      <div class="outline-row ${evidence}">
        ${nestedIds.length ? `<button type="button" class="outline-toggle" data-toggle="${id}" aria-expanded="${open}">${open ? "▾" : "▸"}</button>` : `<span class="outline-toggle spacer"></span>`}
        <button type="button" class="outline-open" data-goto="${id}">
          <span class="gen-badge">${generationNumber(id)} ${strings.generationShort}</span>
          <span class="evidence-badge">${evidenceBadge(evidence)}</span>
          <strong>${escapeXml(personName(person, lang))}</strong>
          ${nameSubtitle(person, lang) ? `<span class="outline-maiden">${escapeXml(nameSubtitle(person, lang))}</span>` : ""}
          ${maidenNote(person) ? `<span class="outline-maiden">${escapeXml(maidenNote(person))}</span>` : ""}
          <span class="outline-rel">${escapeXml(relationLabel(person))}</span>
          ${dates ? `<span class="outline-dates">${escapeXml(dates)}</span>` : ""}
        </button>
        ${partnerMarkup(person)}
      </div>
      ${kids ? `<ul class="outline-children">${kids}</ul>` : ""}
    </li>`;
}

function seedExpanded(): void {
  if (listExpandReady) return;
  listExpandReady = true;
  for (const id of [...lineRoots("paternal"), ...lineRoots("maternal")]) expandedNodes.add(id);
}

let lastListActionAt = 0;

function listActionAllowed(): boolean {
  const now = Date.now();
  if (now - lastListActionAt < 320) return false;
  lastListActionAt = now;
  return true;
}

function rerenderList(): void {
  const top = listWrap.scrollTop;
  renderList();
  listWrap.scrollTop = top;
}

function scrollListTo(selector: string): void {
  const section = document.querySelector<HTMLElement>(selector);
  if (!section) return;
  const top = section.getBoundingClientRect().top - listWrap.getBoundingClientRect().top + listWrap.scrollTop;
  listWrap.scrollTo({ top: Math.max(0, top - 8), behavior: prefersReducedMotion() ? "auto" : "smooth" });
}

function bindListUi(): void {
  listWrap.addEventListener("click", (ev) => {
    const target = ev.target as HTMLElement | null;
    if (!target) return;
    const toggle = target.closest<HTMLButtonElement>("[data-toggle]");
    if (toggle && listWrap.contains(toggle)) {
      if (!listActionAllowed()) return;
      const id = toggle.dataset.toggle!;
      if (expandedNodes.has(id)) expandedNodes.delete(id);
      else expandedNodes.add(id);
      rerenderList();
      return;
    }
    if (target.closest("#expand-all")) {
      if (!listActionAllowed()) return;
      data.people.forEach((person) => expandedNodes.add(person.id));
      rerenderList();
      return;
    }
    if (target.closest("#collapse-all")) {
      if (!listActionAllowed()) return;
      expandedNodes.clear();
      rerenderList();
      return;
    }
    const go = target.closest<HTMLButtonElement>("[data-goto]");
    if (go && listWrap.contains(go)) openPerson(go.dataset.goto!);
  });
}

function renderList(): void {
  seedExpanded();
  const strings = ui();
  const paternalHtml = lineRoots("paternal").map((id) => renderOutlineNode(id, new Set<string>())).join("");
  const maternalHtml = lineRoots("maternal").map((id) => renderOutlineNode(id, new Set<string>())).join("");
  listWrap.innerHTML = `
    <div class="outline-tools">
      <button type="button" class="btn ghost" id="expand-all">${strings.expandAll}</button>
      <button type="button" class="btn ghost" id="collapse-all">${strings.collapseAll}</button>
    </div>
    <section class="outline-line paternal" id="outline-paternal">
      <h2>${escapeXml(strings.paternalLine)}</h2>
      <ul class="outline">${paternalHtml}</ul>
    </section>
    <section class="outline-line maternal" id="outline-maternal">
      <h2>${escapeXml(strings.maternalLine)}</h2>
      <ul class="outline">${maternalHtml}</ul>
    </section>
  `;
}

function setMode(mode: ViewMode, persist = true): void {
  viewMode = mode;
  if (persist) localStorage.setItem(MODE_KEY, mode);
  const list = mode === "list";
  listWrap.hidden = !list;
  stageWrap.hidden = list;
  document.querySelector("#mode-tree")?.classList.toggle("active", !list);
  document.querySelector("#mode-list")?.classList.toggle("active", list);
  document.body.classList.toggle("list-mode", list);
  if (list) renderList();
  else {
    startBloom();
    startIntro();
    initialView();
  }
}

function searchPeople(query: string): Person[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return data.people.filter((p) => searchHaystack(p).includes(q)).slice(0, 8);
}

function zoomAt(clientX: number, clientY: number, nextScale: number): void {
  const rect = stage.getBoundingClientRect();
  const mx = clientX - rect.left;
  const my = clientY - rect.top;
  const next = Math.min(MAX_SCALE, Math.max(0.18, nextScale));
  tx = mx - ((mx - tx) * next) / scale;
  ty = my - ((my - ty) * next) / scale;
  scale = next;
  applyTransform();
}

function bindStage(): void {
  let wheelTimer = 0;
  const pointers = new Map<number, { x: number; y: number }>();
  let dragging = false;
  let moved = false;
  let lastX = 0;
  let lastY = 0;
  let pinchStart = 0;
  let scaleStart = 1;
  let pinchMidX = 0;
  let pinchMidY = 0;
  let startTx = 0;
  let startTy = 0;
  let tapNode: string | null = null;
  let lastTap = 0;
  let gesture = false;

  const beginGesture = () => {
    if (gesture) return;
    gesture = true;
    if (!svg.classList.contains("settled")) settleTree();
    stage.classList.add("gesturing");
  };
  const endGesture = () => {
    gesture = false;
    stage.classList.remove("gesturing");
    applyTransformNow();
  };

  stage.addEventListener("pointerdown", (ev) => {
    pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    stage.setPointerCapture(ev.pointerId);
    moved = false;
    const node = (ev.target as Element).closest?.(".node") as SVGGElement | null;
    tapNode = node?.dataset.id ?? null;
    if (pointers.size === 1) {
      dragging = true;
      lastX = ev.clientX;
      lastY = ev.clientY;
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinchStart = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      scaleStart = scale;
      pinchMidX = (a.x + b.x) / 2;
      pinchMidY = (a.y + b.y) / 2;
      startTx = tx;
      startTy = ty;
      dragging = false;
      tapNode = null;
      beginGesture();
    }
  });

  stage.addEventListener("pointermove", (ev) => {
    if (!pointers.has(ev.pointerId)) return;
    pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const midX = (a.x + b.x) / 2;
      const midY = (a.y + b.y) / 2;
      const rect = stage.getBoundingClientRect();
      const next = Math.min(MAX_SCALE, Math.max(0.18, scaleStart * (dist / pinchStart)));
      const startMx = pinchMidX - rect.left;
      const startMy = pinchMidY - rect.top;
      tx = midX - rect.left - ((startMx - startTx) * next) / scaleStart;
      ty = midY - rect.top - ((startMy - startTy) * next) / scaleStart;
      scale = next;
      applyTransform();
      return;
    }
    if (!dragging) return;
    const dx = ev.clientX - lastX;
    const dy = ev.clientY - lastY;
    if (Math.hypot(dx, dy) > 7) {
      moved = true;
      tapNode = null;
      beginGesture();
    }
    if (!moved) return;
    tx += dx;
    ty += dy;
    lastX = ev.clientX;
    lastY = ev.clientY;
    applyTransform();
  });

  const endPointer = (ev: PointerEvent) => {
    const wasTap = !moved && tapNode && pointers.size === 1;
    const nodeId = tapNode;
    pointers.delete(ev.pointerId);
    if (pointers.size < 2) pinchStart = 0;
    dragging = pointers.size === 1;
    if (pointers.size === 0) {
      endGesture();
      if (wasTap && nodeId) {
        const now = Date.now();
        if (now - lastTap < 280) {
          zoomAt(ev.clientX, ev.clientY, scale * 1.45);
          lastTap = 0;
        } else {
          openPerson(nodeId);
          lastTap = now;
        }
      } else if (!moved && pointers.size === 0) {
        const now = Date.now();
        if (now - lastTap < 280) {
          zoomAt(ev.clientX, ev.clientY, scale * 1.45);
          lastTap = 0;
        } else {
          lastTap = now;
        }
      }
      tapNode = null;
      moved = false;
    }
  };
  stage.addEventListener("pointerup", endPointer);
  stage.addEventListener("pointercancel", endPointer);
  stage.addEventListener(
    "wheel",
    (ev) => {
      ev.preventDefault();
      stage.classList.add("gesturing");
      window.clearTimeout(wheelTimer);
      wheelTimer = window.setTimeout(() => stage.classList.remove("gesturing"), 180);
      zoomAt(ev.clientX, ev.clientY, scale * (ev.deltaY < 0 ? 1.08 : 0.92));
    },
    { passive: false },
  );
}

function fullscreenActive(): boolean {
  const doc = document as Document & { webkitFullscreenElement?: Element | null };
  return Boolean(document.fullscreenElement || doc.webkitFullscreenElement);
}

function syncFullscreenButton(): void {
  const button = document.querySelector<HTMLButtonElement>("#zoom-fit");
  if (!button) return;
  const label = fullscreenActive() ? ui().exitFullscreen : ui().fullscreen;
  button.title = label;
  button.setAttribute("aria-label", label);
}

async function toggleFullscreen(): Promise<void> {
  const root = document.documentElement as HTMLElement & {
    webkitRequestFullscreen?: () => Promise<void> | void;
  };
  const doc = document as Document & {
    webkitExitFullscreen?: () => Promise<void> | void;
    webkitFullscreenElement?: Element | null;
  };
  try {
    if (fullscreenActive()) {
      if (document.exitFullscreen) await document.exitFullscreen();
      else doc.webkitExitFullscreen?.();
    } else if (root.requestFullscreen) {
      await root.requestFullscreen();
    } else if (root.webkitRequestFullscreen) {
      await root.webkitRequestFullscreen();
    } else {
      document.body.classList.toggle("page-fullscreen");
    }
  } catch {
    document.body.classList.toggle("page-fullscreen");
  }
  syncFullscreenButton();
  window.setTimeout(() => {
    sizeTreeSvg();
    fitTree();
  }, 80);
}

function bindUi(): void {
  document.querySelector("#zoom-in")!.addEventListener("click", () => {
    scale = Math.min(MAX_SCALE, scale * 1.15);
    applyTransform();
  });
  document.querySelector("#zoom-out")!.addEventListener("click", () => {
    scale = Math.max(0.18, scale / 1.15);
    applyTransform();
  });
  document.querySelector("#zoom-fit")!.addEventListener("click", () => {
    void toggleFullscreen();
  });
  document.querySelector("#zoom-root")!.addEventListener("click", () => {
    branchFocus = null;
    fitTree();
    applyHighlight();
  });
  document.addEventListener("fullscreenchange", syncFullscreenButton);
  document.addEventListener("webkitfullscreenchange", syncFullscreenButton);
  const setLang = (next: Lang) => {
    if (next === lang) return;
    lang = next;
    localStorage.setItem(LANG_KEY, lang);
    const url = new URL(location.href);
    url.searchParams.set("lang", lang);
    history.replaceState(null, "", url);
    renderChrome();
    renderTree();
    if (viewMode === "tree") initialView();
    settleTree();
    if (selectedId) openPerson(selectedId);
    if (viewMode === "list") renderList();
    document.querySelector<HTMLElement>("#more-menu")!.hidden = true;
  };
  document.querySelector("#lang-switch")!.addEventListener("click", (ev) => {
    const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>("[data-lang]");
    if (!btn || !isLang(btn.dataset.lang)) return;
    setLang(btn.dataset.lang);
  });
  document.querySelector("#search-toggle")!.addEventListener("click", () => {
    document.querySelector(".topbar")!.classList.toggle("search-open");
    if (document.querySelector(".topbar")!.classList.contains("search-open")) searchInput.focus();
  });
  document.querySelector("#more-toggle")!.addEventListener("click", (ev) => {
    ev.stopPropagation();
    const menu = document.querySelector<HTMLElement>("#more-menu")!;
    menu.hidden = !menu.hidden;
    document.querySelector("#more-toggle")!.setAttribute("aria-expanded", String(!menu.hidden));
    if (!menu.hidden) placeMoreMenu();
  });
  document.addEventListener("pointerdown", (ev) => {
    const menu = document.querySelector<HTMLElement>("#more-menu");
    const wrap = document.querySelector("#more-toggle");
    if (!menu || menu.hidden) return;
    const target = ev.target as Node;
    if (menu.contains(target) || wrap?.contains(target)) return;
    menu.hidden = true;
    document.querySelector("#more-toggle")!.setAttribute("aria-expanded", "false");
  });
  document.querySelector("#legend-toggle")!.addEventListener("click", () => {
    const sheet = document.querySelector<HTMLElement>("#legend-sheet")!;
    sheet.hidden = !sheet.hidden;
  });
  bindListUi();
  document.querySelector("#mode-tree")!.addEventListener("click", () => setMode("tree"));
  document.querySelector("#mode-list")!.addEventListener("click", () => setMode("list"));
  document.querySelectorAll<HTMLButtonElement>("[data-branch]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const branch = btn.dataset.branch as "paternal" | "maternal";
      setBranchFocus(branchFocus === branch ? null : branch);
      const menu = document.querySelector<HTMLElement>("#more-menu");
      if (menu) menu.hidden = true;
    });
  });
  sheetBackdrop.addEventListener("click", closePanel);
  searchInput.addEventListener("input", () => {
    const hits = searchPeople(searchInput.value);
    if (!searchInput.value.trim()) {
      searchResults.hidden = true;
      return;
    }
    searchResults.hidden = false;
    searchResults.innerHTML = hits.length
      ? hits
          .map((p) => `<li><button type="button" data-goto="${p.id}">${escapeXml(personName(p, lang))}</button></li>`)
          .join("")
      : `<li class="empty">${ui().noResults}</li>`;
    searchResults.querySelectorAll<HTMLButtonElement>("[data-goto]").forEach((btn) => {
      btn.addEventListener("click", () => {
        searchResults.hidden = true;
        searchInput.value = "";
        openPerson(btn.dataset.goto!);
        focusPerson(btn.dataset.goto!);
      });
    });
  });
  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") {
      if (!lightbox.hidden) closeLightbox();
      else if (!panel.hidden) closePanel();
      else closePanel();
    }
  });
  window.addEventListener("resize", () => {
    if (introFinished) settleTree();
    sizeTreeSvg();
    if (!selectedId) initialView();
    else applyTransformNow();
  });
}

function placeMoreMenu(): void {
  const menu = document.querySelector<HTMLElement>("#more-menu");
  const button = document.querySelector<HTMLElement>("#more-toggle");
  if (!menu || !button || menu.hidden) return;
  const rect = button.getBoundingClientRect();
  menu.style.position = "fixed";
  menu.style.top = `${Math.round(rect.bottom + 6)}px`;
  menu.style.right = "auto";
  const width = Math.max(menu.offsetWidth, 180);
  const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
  menu.style.left = `${Math.round(left)}px`;
}

renderChrome();
stageWrap.hidden = viewMode === "list";
listWrap.hidden = viewMode !== "list";
renderTree();
bindStage();
bindUi();
setMode(viewMode, false);
playLoadIntro();
