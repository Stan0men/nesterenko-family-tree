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
        <button class="btn ghost" id="list-toggle" type="button" data-i18n="people"></button>
      </div>
    </header>

    <section class="legend-bar" id="legend"></section>

    <main class="stage-wrap">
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

    <aside class="panel" id="panel" hidden></aside>
    <div class="tooltip" id="tooltip" hidden></div>
    <div class="drawer" id="drawer" hidden></div>
    <div class="lightbox" id="lightbox" hidden></div>
  </div>
`;

const stage = document.querySelector<HTMLDivElement>("#stage")!;
const svg = document.querySelector<SVGSVGElement>("#tree")!;
const panel = document.querySelector<HTMLElement>("#panel")!;
const tooltip = document.querySelector<HTMLElement>("#tooltip")!;
const drawer = document.querySelector<HTMLElement>("#drawer")!;
const lightbox = document.querySelector<HTMLElement>("#lightbox")!;
const searchInput = document.querySelector<HTMLInputElement>("#search")!;
const searchResults = document.querySelector<HTMLUListElement>("#search-results")!;

function asset(path: string): string {
  return `${BASE}${path}`.replace(/\/{2,}/g, "/").replace(":/", "://");
}

function ui() {
  return t(lang);
}

function statusClass(person: Person): string {
  if (person.status === "hypothesis" || person.parentLink === "hypothesis") return "hypothesis";
  if (person.status === "archive") return "archive";
  return "family";
}

function datesLine(person: Person): string {
  const bits: string[] = [];
  if (person.birth?.display) bits.push(person.birth.display);
  if (person.death?.display) bits.push(person.death.display);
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

function branchClass(dashed: boolean, extra = ""): string {
  return `branch${dashed ? " hypothesis" : ""}${extra ? ` ${extra}` : ""}`;
}

function curvePath(x1: number, y1: number, x2: number, y2: number, dashed: boolean, extra = ""): string {
  const midY = (y1 + y2) / 2;
  return `<path class="${branchClass(dashed, extra)}" pathLength="1" d="M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}" />`;
}

function linePath(x1: number, y1: number, x2: number, y2: number, dashed: boolean, extra = ""): string {
  return `<path class="${branchClass(dashed, extra)}" pathLength="1" d="M ${x1} ${y1} L ${x2} ${y2}" />`;
}

function familyBranches(): string[] {
  const families = new Map<string, { parentIds: string[]; childIds: string[]; dashed: boolean }>();
  for (const person of data.people) {
    const parentIds = [person.fatherId, person.motherId].filter((id): id is string => Boolean(id));
    if (!parentIds.length) continue;
    const key = [...parentIds].sort().join("+");
    const family = families.get(key) ?? { parentIds, childIds: [], dashed: false };
    family.childIds.push(person.id);
    family.dashed = family.dashed || person.parentLink === "hypothesis";
    families.set(key, family);
  }

  const paths: string[] = [];
  for (const family of families.values()) {
    const parents = family.parentIds
      .map((id) => layout.nodes.get(id))
      .filter((n): n is LayoutNode => Boolean(n))
      .sort((a, b) => a.x - b.x);
    const children = family.childIds
      .map((id) => layout.nodes.get(id))
      .filter((n): n is LayoutNode => Boolean(n))
      .sort((a, b) => a.x - b.x);
    if (!parents.length || !children.length) continue;

    const childTopY = Math.min(...children.map((c) => c.y));
    const busY = childTopY - 18;
    const childXs = children.map((c) => cardTop(c).x);
    const busLeft = Math.min(...childXs);
    const busRight = Math.max(...childXs);

    if (parents.length === 1) {
      const start = cardBottom(parents[0]);
      const joinX = (busLeft + busRight) / 2;
      paths.push(curvePath(start.x, start.y, joinX, busY, family.dashed));
    } else {
      const left = parents[0];
      const right = parents[1];
      const sameRow = Math.abs(left.y - right.y) < 4;
      const gap = right.x - (left.x + left.w);
      const close = sameRow && gap >= -2 && gap < 48;
      if (close) {
        const barY = left.y + left.h / 2;
        paths.push(linePath(left.x + left.w, barY, right.x, barY, false, "spouse"));
        const stemX = (left.x + left.w + right.x) / 2;
        paths.push(linePath(stemX, barY, stemX, busY, family.dashed));
      } else {
        const joinX = (busLeft + busRight) / 2;
        const a = cardBottom(left);
        const b = cardBottom(right);
        paths.push(curvePath(a.x, a.y, joinX, busY, family.dashed));
        paths.push(curvePath(b.x, b.y, joinX, busY, family.dashed));
      }
    }

    if (children.length > 1) {
      paths.push(linePath(busLeft, busY, busRight, busY, family.dashed));
    }
    for (const child of children) {
      const top = cardTop(child);
      paths.push(linePath(top.x, busY, top.x, top.y, family.dashed));
    }
  }
  return paths;
}

function renderTree(): void {
  const branches = familyBranches();
  const cards: string[] = [];

  data.people.forEach((person, index) => {
    const node = layout.nodes.get(person.id)!;
    const dates = datesLine(person);
    cards.push(`
      <g class="node ${statusClass(person)} ${person.highlight ? "root" : ""} ${person.line === "collateral" || person.line === "sibling" || person.line === "spouse" ? "collateral" : ""}"
         data-id="${person.id}" transform="translate(${node.x} ${node.y})" style="--delay:${80 + index * 18}ms">
        <rect class="card" width="${node.w}" height="${node.h}" rx="12" />
        <clipPath id="clip-${person.id}"><rect width="${node.w}" height="${node.h}" rx="12"/></clipPath>
        <g clip-path="url(#clip-${person.id})">
        <text class="role" x="10" y="16">${escapeXml(person.generationLabel ?? person.role ?? "")}</text>
        <text class="name" x="10" y="36">${escapeXml(person.surname ? `${person.surname}` : person.givenName)}</text>
        <text class="given" x="10" y="52">${escapeXml(person.surname ? `${person.givenName}${person.patronymic ? " " + person.patronymic : ""}` : (person.patronymic ?? person.aliases[0] ?? ""))}</text>
        <text class="dates" x="10" y="66">${escapeXml(dates || person.places[0] || "")}</text>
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
    el.addEventListener("click", (ev) => {
      ev.stopPropagation();
      openPerson(id);
    });
  });

  requestAnimationFrame(() => {
    svg.classList.add("grown");
  });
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
    <span>${escapeXml(person.role ?? "")}</span>
    ${person.birth ? `<span>${strings.born}: ${escapeXml(person.birth.display)}${person.birth.place ? " · " + escapeXml(person.birth.place) : ""}</span>` : ""}
    ${person.death ? `<span>${strings.died}: ${escapeXml(person.death.display)}${person.death.place ? " · " + escapeXml(person.death.place) : ""}</span>` : ""}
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

function openPerson(id: string): void {
  selectedId = id;
  applyHighlight();
  hideTooltip();
  const person = peopleById.get(id)!;
  const strings = ui();
  const children = childrenOf.get(id) ?? [];
  const scans = person.scanIds.map((sid) => scansById.get(sid)).filter((s): s is Scan => Boolean(s));
  panel.hidden = false;
  panel.innerHTML = `
    <div class="panel-head">
      <div>
        <p class="role-line">${escapeXml(person.generationLabel ?? "")}</p>
        <h2>${escapeXml(person.displayName)}</h2>
        <p class="status-pill ${statusClass(person)}">${escapeXml(statusText(person))}</p>
      </div>
      <button type="button" class="icon-btn" id="panel-close" aria-label="${strings.close}">×</button>
    </div>
    <div class="panel-body">
      ${person.maidenName ? `<p><b>${strings.maiden}:</b> ${escapeXml(person.maidenName)}</p>` : ""}
      ${person.marriedSurname ? `<p><b>${strings.married}:</b> ${escapeXml(person.marriedSurname)}</p>` : ""}
      ${person.birth ? `<p><b>${strings.born}:</b> ${escapeXml(person.birth.display)}${person.birth.place ? ", " + escapeXml(person.birth.place) : ""}</p>` : ""}
      ${person.death ? `<p><b>${strings.died}:</b> ${escapeXml(person.death.display)}${person.death.place ? ", " + escapeXml(person.death.place) : ""}</p>` : ""}
      ${person.places.length ? `<p><b>${strings.places}:</b> ${escapeXml(person.places.join(" · "))}</p>` : ""}
      ${person.parentLink === "hypothesis" ? `<p class="hyp-note">${strings.hypothesisLink}</p>` : ""}
      <div class="rel">
        <p><b>${strings.father}:</b> ${person.fatherId ? personLink(person.fatherId) : "—"}</p>
        <p><b>${strings.mother}:</b> ${person.motherId ? personLink(person.motherId) : "—"}</p>
        <p><b>${strings.spouses}:</b> ${person.spouseIds.length ? person.spouseIds.map(personLink).join(" ") : "—"}</p>
        <p><b>${strings.children}:</b> ${children.length ? children.map(personLink).join(" ") : "—"}</p>
      </div>
      ${person.notes.length ? `<h3>${strings.notes}</h3><ul>${person.notes.map((n) => `<li>${escapeXml(n)}</li>`).join("")}</ul>` : ""}
      <h3>${strings.sources}</h3>
      <ul>${person.sourceIds
        .map((sid) => sourcesById.get(sid))
        .filter(Boolean)
        .map((s) => `<li>${escapeXml(s!.citation)}${s!.href ? ` · <a href="${s!.href}" target="_blank" rel="noreferrer">${escapeXml(s!.label)}</a>` : ""}</li>`)
        .join("")}</ul>
      ${person.links.map((l) => `<p><a href="${l.href}" target="_blank" rel="noreferrer">${escapeXml(l.label)}</a></p>`).join("")}
      ${
        scans.length
          ? `<h3>${strings.scans}</h3>${scans
              .map(
                (scan) => `
            <figure class="scan">
              ${scan.kind === "searched-not-found" ? `<figcaption class="search-flag">${strings.searchedNotFound}</figcaption>` : ""}
              <button type="button" class="scan-btn" data-scan="${scan.id}">
                <img src="${asset(scan.file)}" alt="${escapeXml(scan.title)}" />
              </button>
              <figcaption>${escapeXml(scan.citation)}</figcaption>
            </figure>`,
              )
              .join("")}`
          : ""
      }
    </div>
  `;
  panel.querySelector("#panel-close")?.addEventListener("click", closePanel);
  panel.querySelectorAll<HTMLButtonElement>("[data-goto]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const next = btn.dataset.goto!;
      openPerson(next);
      focusPerson(next);
    });
  });
  panel.querySelectorAll<HTMLButtonElement>("[data-scan]").forEach((btn) => {
    btn.addEventListener("click", () => openLightbox(btn.dataset.scan!));
  });
}

function statusText(person: Person): string {
  const strings = ui();
  if (person.status === "hypothesis") return strings.hypothesis;
  if (person.status === "archive") return strings.confirmed;
  return strings.family;
}

function closePanel(): void {
  selectedId = null;
  panel.hidden = true;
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
    img.style.transform = `translate(${lightboxX}px, ${lightboxY}px) scale(${lightboxScale})`;
  };
  apply();
  lightbox.querySelector("#lb-close")?.addEventListener("click", closeLightbox);
  lbStage.addEventListener("wheel", (ev) => {
    ev.preventDefault();
    lightboxScale = Math.min(6, Math.max(0.6, lightboxScale * (ev.deltaY < 0 ? 1.12 : 0.9)));
    apply();
  }, { passive: false });
  let dragging = false;
  let lx = 0;
  let ly = 0;
  lbStage.addEventListener("pointerdown", (ev) => {
    dragging = true;
    lx = ev.clientX;
    ly = ev.clientY;
    lbStage.setPointerCapture(ev.pointerId);
  });
  lbStage.addEventListener("pointermove", (ev) => {
    if (!dragging) return;
    lightboxX += ev.clientX - lx;
    lightboxY += ev.clientY - ly;
    lx = ev.clientX;
    ly = ev.clientY;
    apply();
  });
  lbStage.addEventListener("pointerup", () => {
    dragging = false;
  });
}

function closeLightbox(): void {
  lightbox.hidden = true;
}

function applyTransform(): void {
  svg.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`;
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
    <span class="lg archive">${strings.confirmed}</span>
    <span class="lg family">${strings.family}</span>
    <span class="lg hypothesis">${strings.hypothesis}</span>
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

function renderDrawer(): void {
  const strings = ui();
  const items = [...data.people].sort((a, b) => a.displayName.localeCompare(b.displayName, "uk"));
  drawer.innerHTML = `
    <div class="drawer-head">
      <h2>${strings.people} · ${items.length}</h2>
      <button type="button" id="drawer-close">×</button>
    </div>
    <ul>${items
      .map(
        (p) =>
          `<li><button type="button" data-goto="${p.id}"><b>${escapeXml(p.displayName)}</b><span>${escapeXml(datesLine(p) || p.role || "")}</span></button></li>`,
      )
      .join("")}</ul>
    <section class="chronicle">
      <h3>${strings.chronicle}</h3>
      ${data.meta.chronicle.map((line) => `<p>${escapeXml(line)}</p>`).join("")}
      <p>${escapeXml(data.meta.footerArchive)}</p>
      <p>${escapeXml(data.meta.footerMaternal)}</p>
    </section>
  `;
  drawer.querySelector("#drawer-close")?.addEventListener("click", () => {
    drawer.hidden = true;
  });
  drawer.querySelectorAll<HTMLButtonElement>("[data-goto]").forEach((btn) => {
    btn.addEventListener("click", () => {
      drawer.hidden = true;
      openPerson(btn.dataset.goto!);
      focusPerson(btn.dataset.goto!);
    });
  });
}

function searchPeople(query: string): Person[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return data.people.filter((p) => p.searchText.toLowerCase().includes(q)).slice(0, 8);
}

function bindStage(): void {
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  const pointers = new Map<number, { x: number; y: number }>();
  let pinchStart = 0;
  let scaleStart = 1;

  stage.addEventListener("pointerdown", (ev) => {
    if ((ev.target as Element).closest(".node")) return;
    pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    stage.setPointerCapture(ev.pointerId);
    if (pointers.size === 1) {
      dragging = true;
      lastX = ev.clientX;
      lastY = ev.clientY;
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinchStart = Math.hypot(a.x - b.x, a.y - b.y);
      scaleStart = scale;
      dragging = false;
    }
  });
  stage.addEventListener("pointermove", (ev) => {
    if (!pointers.has(ev.pointerId)) return;
    pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchStart) {
        scale = Math.min(2.8, Math.max(0.18, scaleStart * (dist / pinchStart)));
        applyTransform();
      }
      return;
    }
    if (!dragging) return;
    tx += ev.clientX - lastX;
    ty += ev.clientY - lastY;
    lastX = ev.clientX;
    lastY = ev.clientY;
    applyTransform();
  });
  const endPointer = (ev: PointerEvent) => {
    pointers.delete(ev.pointerId);
    dragging = pointers.size === 1;
  };
  stage.addEventListener("pointerup", endPointer);
  stage.addEventListener("pointercancel", endPointer);
  stage.addEventListener(
    "wheel",
    (ev) => {
      ev.preventDefault();
      const rect = stage.getBoundingClientRect();
      const mx = ev.clientX - rect.left;
      const my = ev.clientY - rect.top;
      const next = Math.min(2.8, Math.max(0.18, scale * (ev.deltaY < 0 ? 1.08 : 0.92)));
      tx = mx - ((mx - tx) * next) / scale;
      ty = my - ((my - ty) * next) / scale;
      scale = next;
      applyTransform();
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
    renderDrawer();
    if (selectedId) openPerson(selectedId);
  });
  document.querySelector("#list-toggle")!.addEventListener("click", () => {
    drawer.hidden = !drawer.hidden;
    if (!drawer.hidden) renderDrawer();
  });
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
      else drawer.hidden = true;
    }
  });
  window.addEventListener("resize", () => {
    if (!selectedId) initialView();
  });
}

renderChrome();
renderTree();
bindStage();
bindUi();
initialView();
