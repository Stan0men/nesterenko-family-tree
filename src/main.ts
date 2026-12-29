import familyJson from "../data/family.json";
import "./styles.css";
import { t, type Lang } from "./i18n";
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

let lang: Lang = "uk";
let selectedId: string | null = null;
let hoverId: string | null = null;
let scale = 1;
let tx = 0;
let ty = 0;
let lightboxScale = 1;
let lightboxX = 0;
let lightboxY = 0;

const app = document.querySelector<HTMLDivElement>("#app");
if (!app) throw new Error("Missing #app");

app.innerHTML = `
  <div class="page">
    <header class="topbar">
      <div class="brand">
        <p class="eyebrow">Родовід</p>
        <h1></h1>
        <p class="subtitle"></p>
      </div>
      <div class="toolbar">
        <label class="search">
          <span class="sr-only" data-i18n="search"></span>
          <input id="search" type="search" autocomplete="off" />
          <ul id="search-results" class="search-results" hidden></ul>
        </label>
        <a class="btn pdf" id="pdf-link" download></a>
        <button class="btn ghost" id="lang-toggle" type="button"></button>
        <div class="mode-toggle" role="group" aria-label="Дерево / Список">
          <button class="btn ghost" id="mode-tree" type="button" data-i18n="treeMode"></button>
          <button class="btn ghost" id="mode-list" type="button" data-i18n="listMode"></button>
        </div>
      </div>
    </header>

    <section class="legend-bar" id="legend"></section>

    <main class="list-wrap" id="list-wrap" hidden></main>

    <main class="stage-wrap" id="stage-wrap">
      <div class="stage" id="stage">
        <svg id="tree" class="tree" xmlns="http://www.w3.org/2000/svg"></svg>
      </div>
      <div class="zoom-controls">
        <button type="button" id="zoom-in" data-i18n-title="zoomIn">+</button>
        <button type="button" id="zoom-out" data-i18n-title="zoomOut">−</button>
        <button type="button" id="zoom-fit" data-i18n-title="fit">⤢</button>
        <button type="button" id="zoom-root" data-i18n-title="reset">◎</button>
      </div>
      <p class="hint" data-i18n="hint"></p>
    </main>

    <div class="sheet-backdrop" id="sheet-backdrop" hidden></div>
    <aside class="panel" id="panel" hidden></aside>
    <div class="tooltip" id="tooltip" hidden></div>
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
  return window.matchMedia("(max-width: 820px), (pointer: coarse)").matches;
}

function readMode(): ViewMode {
  const saved = localStorage.getItem(MODE_KEY);
  if (saved === "tree" || saved === "list") return saved;
  return isPhoneLayout() ? "list" : "tree";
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

function deathDate(person: Person): string | null {
  const display = person.death?.display?.trim();
  if (!display || !/\d/.test(display)) return null;
  return display;
}

function datesLine(person: Person): string {
  const bits: string[] = [];
  if (person.birth?.display) bits.push(person.birth.display);
  const died = deathDate(person);
  if (died) bits.push(died);
  return bits.join(" — ");
}

function sourceLabel(person: Person): string {
  const labels = person.sourceIds
    .map((id) => sourcesById.get(id))
    .filter(Boolean)
    .map((s) => (s!.type === "family" ? ui().familyAccount : s!.label));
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

function curvePath(x1: number, y1: number, x2: number, y2: number, level: Evidence, extra = ""): string {
  const midY = (y1 + y2) / 2;
  return `<path class="${branchClass(level, extra)}" d="M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}" />`;
}

function linePath(x1: number, y1: number, x2: number, y2: number, level: Evidence, extra = ""): string {
  return `<path class="${branchClass(level, extra)}" d="M ${x1} ${y1} L ${x2} ${y2}" />`;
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
    const busY = childTopY - 18;
    const childXs = children.map((c) => cardTop(c.node).x);
    const busLeft = Math.min(...childXs);
    const busRight = Math.max(...childXs);

    if (parents.length === 1) {
      const start = cardBottom(parents[0].node);
      const joinX = (busLeft + busRight) / 2;
      paths.push(curvePath(start.x, start.y, joinX, busY, weakerEvidence(personEvidence(parents[0].id), childLevel)));
    } else {
      const left = parents[0];
      const right = parents[1];
      const sameRow = Math.abs(left.node.y - right.node.y) < 4;
      const gap = right.node.x - (left.node.x + left.node.w);
      const close = sameRow && gap >= -2 && gap < 48;
      if (close) {
        const barY = left.node.y + left.node.h / 2;
        paths.push(linePath(left.node.x + left.node.w, barY, right.node.x, barY, weakerEvidence(personEvidence(left.id), personEvidence(right.id)), "couple"));
        const stemX = (left.node.x + left.node.w + right.node.x) / 2;
        paths.push(linePath(stemX, barY, stemX, busY, familyLevel));
      } else {
        const joinX = (busLeft + busRight) / 2;
        const a = cardBottom(left.node);
        const b = cardBottom(right.node);
        paths.push(curvePath(a.x, a.y, joinX, busY, weakerEvidence(personEvidence(left.id), childLevel)));
        paths.push(curvePath(b.x, b.y, joinX, busY, weakerEvidence(personEvidence(right.id), childLevel)));
      }
    }

    if (children.length > 1) {
      paths.push(linePath(busLeft, busY, busRight, busY, familyLevel));
    }
    for (const child of children) {
      const top = cardTop(child.node);
      paths.push(linePath(top.x, busY, top.x, top.y, weakerEvidence(parentLevel, personEvidence(child.id))));
    }
  }
  return paths;
}

function renderTree(): void {
  const branches = familyBranches();
  const cards: string[] = [];

  data.people.forEach((person) => {
    const node = layout.nodes.get(person.id)!;
    const dates = datesLine(person);
    const evidence = statusClass(person);
    cards.push(`
      <g class="node ${evidence} ${person.highlight ? "root" : ""} ${person.line === "collateral" || person.line === "sibling" || person.line === "spouse" ? "collateral" : ""}"
         data-id="${person.id}" transform="translate(${node.x} ${node.y})">
        <rect class="card" width="${node.w}" height="${node.h}" rx="12" />
        <clipPath id="clip-${person.id}"><rect width="${node.w}" height="${node.h}" rx="12"/></clipPath>
        <g clip-path="url(#clip-${person.id})">
        <text class="role" x="10" y="16">${evidenceBadge(evidence)} ${escapeXml(relationLabel(person))}</text>
        <text class="name" x="10" y="36">${escapeXml(person.surname ? `${person.surname}` : person.givenName)}</text>
        <text class="given" x="10" y="52">${escapeXml(person.surname ? `${person.givenName}${person.aliases[0] ? " (" + person.aliases[0] + ")" : ""}${person.patronymic ? " " + person.patronymic : ""}` : (person.aliases[0] ?? person.patronymic ?? ""))}</text>
        <text class="dates" x="10" y="66">${escapeXml(dates || person.places[0] || (person.maidenName && person.surname && person.maidenName !== person.surname ? `дів. ${person.maidenName}` : ""))}</text>
        </g>
      </g>
    `);
  });

  svg.setAttribute("viewBox", `0 0 ${layout.width} ${layout.height}`);
  svg.setAttribute("width", String(layout.width));
  svg.setAttribute("height", String(layout.height));
  svg.innerHTML = `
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
    <g class="foliage">
      <ellipse cx="${layout.width * 0.22}" cy="220" rx="260" ry="180" />
      <ellipse cx="${layout.width * 0.78}" cy="260" rx="280" ry="190" />
      <ellipse cx="${layout.width * 0.5}" cy="${layout.height - 180}" rx="220" ry="120" />
    </g>
    <g class="trunk-group">
      <path class="trunk" d="M ${layout.nodes.get("oleksandr")!.x + 70} ${layout.height - 8}
        C ${layout.nodes.get("oleksandr")!.x + 68} ${layout.height - 40}, ${layout.nodes.get("oleksandr")!.x + 74} ${layout.nodes.get("oleksandr")!.y + 78}, ${layout.nodes.get("oleksandr")!.x + 79} ${layout.nodes.get("oleksandr")!.y + 72}
        L ${layout.nodes.get("oleksandr")!.x + 97} ${layout.nodes.get("oleksandr")!.y + 72}
        C ${layout.nodes.get("oleksandr")!.x + 92} ${layout.nodes.get("oleksandr")!.y + 78}, ${layout.nodes.get("oleksandr")!.x + 100} ${layout.height - 40}, ${layout.nodes.get("oleksandr")!.x + 98} ${layout.height - 8} Z"/>
    </g>
    <g class="branches">${branches.join("")}</g>
    <g class="nodes">${cards.join("")}</g>
  `;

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

function prefersSimpleIntro(): boolean {
  return (
    window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
    window.matchMedia("(pointer: coarse)").matches ||
    window.innerWidth < 820 ||
    (navigator.hardwareConcurrency > 0 && navigator.hardwareConcurrency <= 4)
  );
}

function startIntro(): void {
  if (introFinished || prefersSimpleIntro()) {
    settleTree();
    return;
  }
  svg.classList.remove("settled");
  svg.classList.add("grown");
  introTimer = window.setTimeout(settleTree, 480);
}

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function applyHighlight(): void {
  const focus = hoverId ?? selectedId;
  const related = focus ? ancestorsAndDescendants(focus) : null;
  svg.querySelectorAll<SVGGElement>(".node").forEach((el) => {
    const id = el.dataset.id!;
    el.classList.toggle("focus", focus === id);
    el.classList.toggle("related", Boolean(related?.has(id)));
    el.classList.toggle("dim", Boolean(related && !related.has(id)));
  });
  svg.querySelectorAll<SVGPathElement>(".branch").forEach((path) => {
    path.classList.toggle("dim", Boolean(related));
  });
}

function showTooltip(id: string, x: number, y: number): void {
  const person = peopleById.get(id)!;
  const strings = ui();
  tooltip.hidden = false;
  tooltip.innerHTML = `
    <strong>${escapeXml(person.displayName)}</strong>
    <span>${escapeXml(relationLabel(person))}</span>
    ${person.birth ? `<span>${strings.born}: ${escapeXml(person.birth.display)}${person.birth.place ? " · " + escapeXml(person.birth.place) : ""}</span>` : ""}
    ${deathDate(person) ? `<span>${strings.died}: ${escapeXml(deathDate(person)!)}${person.death?.place ? " · " + escapeXml(person.death.place) : ""}</span>` : ""}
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
}

function hideTooltip(): void {
  tooltip.hidden = true;
}

function personLink(id: string | null): string {
  if (!id) return "";
  const p = peopleById.get(id);
  if (!p) return "";
  return `<button type="button" class="chip" data-goto="${id}">${escapeXml(p.displayName)}</button>`;
}

function sourceBadge(person: Person): string {
  const strings = ui();
  if (person.status === "hypothesis" || person.parentLink === "hypothesis") return strings.sourceBadgeHypothesis;
  if (person.status === "archive") return strings.sourceBadgeArchive;
  return strings.sourceBadgeFamily;
}

function openPerson(id: string): void {
  selectedId = id;
  applyHighlight();
  hideTooltip();
  const person = peopleById.get(id)!;
  const strings = ui();
  const children = childrenOf.get(id) ?? [];
  const scans = person.scanIds.map((sid) => scansById.get(sid)).filter((s): s is Scan => Boolean(s));
  const familyOnly = person.sourceIds.every((sid) => sourcesById.get(sid)?.type === "family") && scans.length === 0;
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
        <h2>${escapeXml(person.displayName)}</h2>
        <p class="status-pill ${statusClass(person)}">${escapeXml(sourceBadge(person))}</p>
      </div>
      <button type="button" class="icon-btn" id="panel-close" aria-label="${strings.close}">×</button>
    </div>
    <div class="panel-body">
      ${person.maidenName ? `<p><b>${strings.maiden}:</b> ${escapeXml(person.maidenName)}</p>` : ""}
      ${person.marriedSurname ? `<p><b>${strings.married}:</b> ${escapeXml(person.marriedSurname)}</p>` : ""}
      ${person.birth ? `<p><b>${strings.born}:</b> ${escapeXml(person.birth.display)}${person.birth.place ? ", " + escapeXml(person.birth.place) : ""}</p>` : ""}
      ${deathDate(person) ? `<p><b>${strings.died}:</b> ${escapeXml(deathDate(person)!)}${person.death?.place ? ", " + escapeXml(person.death.place) : ""}</p>` : ""}
      ${person.places.length ? `<p><b>${strings.places}:</b> ${escapeXml(person.places.join(" · "))}</p>` : ""}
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
      ${person.notes.length ? `<h3>${strings.notes}</h3><ul>${person.notes.map((n) => `<li>${escapeXml(n)}</li>`).join("")}</ul>` : ""}
      <h3>${strings.sources}</h3>
      ${familyOnly ? `<p class="family-only">${strings.familyOnly}</p>` : ""}
      <ul>${person.sourceIds
        .map((sid) => sourcesById.get(sid))
        .filter(Boolean)
        .map((s) => `<li><span class="status-pill ${s!.type === "family" ? "family" : s!.type === "archive" ? "archive" : "hypothesis"}">${escapeXml(s!.type === "family" ? strings.sourceBadgeFamily : s!.label)}</span> ${escapeXml(s!.citation)}</li>`)
        .join("")}</ul>
      ${
        onlineLinks.length
          ? onlineLinks.map((l) => `<p><a href="${l.href}" target="_blank" rel="noreferrer">${escapeXml(l.label)}</a></p>`).join("")
          : scans.length
            ? `<p class="muted">${strings.noOnlineLink}</p>`
            : ""
      }
      ${
        scans.length
          ? `<h3>${strings.scans}</h3>${scans
              .map((scan) => {
                const others = scan.personIds
                  .filter((pid) => pid !== person.id)
                  .map((pid) => peopleById.get(pid)?.displayName)
                  .filter(Boolean);
                return `
            <figure class="scan">
              ${scan.kind === "searched-not-found" ? `<figcaption class="search-flag">${strings.searchedNotFound}</figcaption>` : ""}
              <button type="button" class="scan-btn" data-scan="${scan.id}">
                <img src="${asset(scan.file)}" alt="${escapeXml(scan.title)}" loading="lazy" />
              </button>
              <figcaption>${escapeXml(scan.citation)}</figcaption>
              ${others.length ? `<p class="shared-scan">${strings.sharedScan}: ${escapeXml(others.join(", "))}</p>` : ""}
            </figure>`;
              })
              .join("")}`
          : familyOnly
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
      <p>${escapeXml(scan.title)}</p>
      <button type="button" id="lb-close">${ui().close}</button>
    </div>
    <div class="lightbox-stage" id="lb-stage">
      <img id="lb-img" src="${asset(scan.file)}" alt="${escapeXml(scan.title)}" />
    </div>
    <p class="lightbox-cite">${escapeXml(scan.citation)}</p>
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
function applyTransform(): void {
  if (transformRaf) return;
  transformRaf = requestAnimationFrame(() => {
    transformRaf = 0;
    svg.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${scale})`;
  });
}

function applyTransformNow(): void {
  if (transformRaf) {
    cancelAnimationFrame(transformRaf);
    transformRaf = 0;
  }
  svg.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${scale})`;
}

function fitTree(): void {
  const rect = stage.getBoundingClientRect();
  const box = layout.bounds;
  const sx = (rect.width - 12) / box.width;
  const sy = (rect.height - 12) / box.height;
  scale = Math.min(sx, sy);
  tx = (rect.width - box.width * scale) / 2 - box.minX * scale;
  ty = (rect.height - box.height * scale) / 2 - box.minY * scale;
  applyTransform();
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
  if (window.innerWidth < 820) {
    focusPerson(data.meta.rootId, 1.08);
    return;
  }
  fitTree();
}

function renderLegend(): void {
  const strings = ui();
  document.querySelector("#legend")!.innerHTML = `
    <span class="lg archive"><b>✓</b> ${strings.confirmed}</span>
    <span class="lg family"><b>💬</b> ${strings.family}</span>
    <span class="lg hypothesis"><b>?</b> ${strings.hypothesis}</span>
    <span class="lg collateral">${strings.collateral}</span>
    <span class="updated">${data.meta.datesNote} · ${data.meta.updated}</span>
  `;
}

function renderChrome(): void {
  const strings = ui();
  document.querySelector("h1")!.textContent = data.meta.title;
  document.querySelector(".subtitle")!.textContent = data.meta.subtitle;
  searchInput.placeholder = strings.searchPlaceholder;
  const pdf = document.querySelector<HTMLAnchorElement>("#pdf-link")!;
  pdf.href = asset(data.meta.pdf);
  pdf.textContent = strings.downloadPdf;
  document.querySelector("#lang-toggle")!.textContent = strings.lang;
  document.querySelector("#mode-tree")!.textContent = strings.treeMode;
  document.querySelector("#mode-list")!.textContent = strings.listMode;
  document.querySelectorAll<HTMLElement>("[data-i18n]").forEach((el) => {
    const key = el.dataset.i18n as keyof typeof strings;
    if (strings[key]) el.textContent = strings[key];
  });
  document.querySelectorAll<HTMLElement>("[data-i18n-title]").forEach((el) => {
    const key = el.dataset.i18nTitle as keyof typeof strings;
    if (strings[key]) el.setAttribute("title", strings[key]);
  });
  renderLegend();
}

const LIST_GROUPS: { title: string; ids: string[] }[] = [
  {
    title: "Батькова лінія — Нестеренки",
    ids: [
      "yakiv", "andrii-yakovych", "mariia-maryna", "nestor", "mariana-pylypivna",
      "makarii", "hryhorii-nestorovych", "stefan", "markiian", "mariia-ihnativna",
      "mykhailo-andriiovych", "varvara-dmytrivna", "paraskeva", "antonii", "synklitiia",
      "ioann", "yevfrosyniia", "feodosii", "klyment", "ahrypyna", "syla", "zina",
      "hryhorii-klymovych", "maryna-pylypivna", "vasyl", "hanna-hryhorivna",
      "halyna-hryhorivna", "mariia-hryhorivna", "tetiana-hryhorivna",
      "mykola-vasylovych", "anatolii", "valentyna-vasylivna", "taras-kovalenko",
      "oleksandr-kovalenko", "olena-kovalenko", "oleksandr", "oksana",
      "maksym-maslii", "sviatoslav",
    ],
  },
  {
    title: "Сатиренки і Даценки",
    ids: [
      "terentii", "oleksandra-datsenko", "lidiia", "mykola-terentiiovych",
      "yevheniia-terentiivna", "liuba-terentiivna",
    ],
  },
  {
    title: "Материна лінія — Мельники",
    ids: [
      "hryhorii-osypovych", "akylyna", "andrii-melnyk", "zhenia", "ivan-nevidomskyi",
      "dmytro-nevidomskyi", "oleksandr-nevidomskyi", "marusia", "ihor-kovalchuk",
      "kostiantyn-kovalchuk", "hrysha", "volodymyr-melnyk", "ruslan-melnyk",
      "andrii-andriiovych", "viktor-melnyk", "kateryna-viktorivna", "mykhailo-viktorovych",
      "valentyna-andriivna", "mykola-melnyk",
      "nataliia", "alla", "ihor-babok", "kateryna-babok", "nadiia-babok",
    ],
  },
  {
    title: "Мохначі",
    ids: ["ivan-mokhnach", "kseniia", "horpyna", "mokhnach-priadko-mother"],
  },
  {
    title: "Маковійчуки",
    ids: ["pavlo-makoviichuk", "oleksandra-makoviichuk", "lina"],
  },
  {
    title: "Прядки",
    ids: ["tymofii-priadko", "vasyl-priadko", "avksentii-priadko", "oleksii-priadko", "priadko-mykola"],
  },
];

function renderList(): void {
  const strings = ui();
  listWrap.innerHTML = LIST_GROUPS.map((group) => {
    const cards = group.ids
      .map((id) => peopleById.get(id))
      .filter((p): p is Person => Boolean(p))
      .map((person) => {
        const dates = datesLine(person);
        const place = person.birth?.place || person.places[0] || "";
        const evidence = statusClass(person);
        return `
          <article class="person-card ${evidence}">
            <button type="button" class="person-open" data-goto="${person.id}">
              <span class="person-rel"><span class="evidence-badge">${evidenceBadge(evidence)}</span> ${escapeXml(relationLabel(person))}</span>
              <strong>${escapeXml(person.displayName)}</strong>
              ${dates ? `<span>${escapeXml(dates)}</span>` : ""}
              ${place ? `<span>${escapeXml(place)}</span>` : ""}
              <span class="person-source">${escapeXml(sourceBadge(person))}${person.scanIds.length ? " · скан" : ""}</span>
              <span class="tap-hint">${strings.tapForDetails}</span>
            </button>
            <div class="walk-row">
              ${person.fatherId ? `<button type="button" class="chip" data-goto="${person.fatherId}">${strings.father}: ${escapeXml(peopleById.get(person.fatherId)?.givenName ?? "")}</button>` : ""}
              ${person.motherId ? `<button type="button" class="chip" data-goto="${person.motherId}">${strings.mother}: ${escapeXml(peopleById.get(person.motherId)?.givenName ?? "")}</button>` : ""}
              ${(childrenOf.get(person.id) ?? []).slice(0, 4).map((cid) => `<button type="button" class="chip" data-goto="${cid}">${escapeXml(peopleById.get(cid)?.givenName ?? strings.walkChildren)}</button>`).join("")}
            </div>
          </article>`;
      })
      .join("");
    return `<section class="list-group"><h2>${escapeXml(group.title)}</h2>${cards}</section>`;
  }).join("");
  listWrap.querySelectorAll<HTMLButtonElement>("[data-goto]").forEach((btn) => {
    btn.addEventListener("click", () => openPerson(btn.dataset.goto!));
  });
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
  else initialView();
}

function searchPeople(query: string): Person[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return data.people.filter((p) => p.searchText.toLowerCase().includes(q)).slice(0, 8);
}

function zoomAt(clientX: number, clientY: number, nextScale: number): void {
  const rect = stage.getBoundingClientRect();
  const mx = clientX - rect.left;
  const my = clientY - rect.top;
  const next = Math.min(2.8, Math.max(0.18, nextScale));
  tx = mx - ((mx - tx) * next) / scale;
  ty = my - ((my - ty) * next) / scale;
  scale = next;
  applyTransform();
}

function bindStage(): void {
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
      const next = Math.min(2.8, Math.max(0.18, scaleStart * (dist / pinchStart)));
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
      zoomAt(ev.clientX, ev.clientY, scale * (ev.deltaY < 0 ? 1.08 : 0.92));
    },
    { passive: false },
  );
}

function bindUi(): void {
  document.querySelector("#zoom-in")!.addEventListener("click", () => {
    scale = Math.min(2.8, scale * 1.15);
    applyTransform();
  });
  document.querySelector("#zoom-out")!.addEventListener("click", () => {
    scale = Math.max(0.18, scale / 1.15);
    applyTransform();
  });
  document.querySelector("#zoom-fit")!.addEventListener("click", fitTree);
  document.querySelector("#zoom-root")!.addEventListener("click", () => focusPerson(data.meta.rootId));
  document.querySelector("#lang-toggle")!.addEventListener("click", () => {
    lang = lang === "uk" ? "en" : "uk";
    renderChrome();
    renderTree();
    if (viewMode === "tree") initialView();
    settleTree();
    if (selectedId) openPerson(selectedId);
    if (viewMode === "list") renderList();
  });
  document.querySelector("#mode-tree")!.addEventListener("click", () => setMode("tree"));
  document.querySelector("#mode-list")!.addEventListener("click", () => setMode("list"));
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
          .map((p) => `<li><button type="button" data-goto="${p.id}">${escapeXml(p.displayName)}</button></li>`)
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
    settleTree();
    if (!selectedId) initialView();
  });
}

renderChrome();
renderTree();
bindStage();
bindUi();
setMode(viewMode, false);
