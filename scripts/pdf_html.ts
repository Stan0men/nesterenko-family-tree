import { localizeDate } from "../src/localize.ts";
import { ROWS } from "../src/layout.ts";
import type { Lang } from "../src/i18n.ts";
import type { FamilyData, Person } from "../src/types.ts";
import { formalNameParts, maidenNote, shortGenerationLabel } from "./pdf_labels.ts";

type Evidence = "archive" | "family" | "hypothesis";

interface PrintNode {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

interface PrintLayout {
  nodes: Map<string, PrintNode>;
  width: number;
  height: number;
}

const PAGE_PAD = 36;
const HEADER_H = 118;
const CARD_W = 248;
const CARD_H = 128;
const GAP_X = 14;
const SIDE_GAP = 80;
const ROW_H = 168;
const TOP = 36;

function rowWidth(count: number): number {
  if (!count) return 0;
  return count * CARD_W + (count - 1) * GAP_X;
}

function buildPrintLayout(people: Person[]): PrintLayout {
  const ids = new Set(people.map((person) => person.id));
  const placed = new Set<string>();
  const nodes = new Map<string, PrintNode>();
  const leftMax = Math.max(...ROWS.map((row) => rowWidth(row.left.length)));
  const rightMax = Math.max(...ROWS.map((row) => rowWidth(row.right.length)));
  const width = Math.max(1600, 48 + leftMax + SIDE_GAP + rightMax + 48);
  const leftOrigin = 48;
  const rightOrigin = width - 48 - rightMax;
  const centerX = (leftOrigin + leftMax + rightOrigin) / 2;

  const place = (id: string, x: number, y: number) => {
    if (!ids.has(id)) throw new Error(`Layout id missing from data: ${id}`);
    placed.add(id);
    nodes.set(id, { id, x, y, w: CARD_W, h: CARD_H });
  };

  ROWS.forEach((row, index) => {
    const y = TOP + index * ROW_H;
    row.left.forEach((id, i) => place(id, leftOrigin + i * (CARD_W + GAP_X), y));
    const rightStart = rightOrigin + (rightMax - rowWidth(row.right.length));
    row.right.forEach((id, i) => place(id, rightStart + i * (CARD_W + GAP_X), y));
    if (row.center?.length) {
      const total = rowWidth(row.center.length);
      const start = centerX - total / 2;
      row.center.forEach((id, i) => place(id, start + i * (CARD_W + GAP_X), y));
    }
  });

  const missing = people.filter((person) => !placed.has(person.id)).map((person) => person.id);
  if (missing.length) throw new Error(`People missing from layout: ${missing.join(", ")}`);

  return {
    nodes,
    width,
    height: TOP + ROWS.length * ROW_H + 48,
  };
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function evidenceOf(person: Person): Evidence {
  if (person.status === "hypothesis" || person.parentLink === "hypothesis") return "hypothesis";
  if (person.status === "archive") return "archive";
  return "family";
}

function rank(level: Evidence): number {
  if (level === "hypothesis") return 2;
  if (level === "family") return 1;
  return 0;
}

function weaker(a: Evidence, b: Evidence): Evidence {
  return rank(a) >= rank(b) ? a : b;
}

function deathDate(person: Person): string | null {
  const display = person.death?.display?.trim();
  if (!display || !/\d/.test(display)) return null;
  return display;
}

function datesLine(person: Person, lang: Lang): string {
  const bits: string[] = [];
  if (person.birth?.display) bits.push(localizeDate(person.birth.display, lang));
  const died = deathDate(person);
  if (died) bits.push(localizeDate(died, lang));
  return bits.join(" — ");
}

function cardTop(node: PrintNode): { x: number; y: number } {
  return { x: node.x + node.w / 2, y: node.y };
}

function cardBottom(node: PrintNode): { x: number; y: number } {
  return { x: node.x + node.w / 2, y: node.y + node.h };
}

function linePath(x1: number, y1: number, x2: number, y2: number, level: Evidence, extra = ""): string {
  return `<path class="branch ${level} ${extra}" d="M ${x1} ${y1} L ${x2} ${y2}" />`;
}

function connectors(data: FamilyData, layout: PrintLayout): string {
  const byId = new Map(data.people.map((person) => [person.id, person]));
  const childrenOf = new Map<string, string[]>();
  for (const person of data.people) {
    for (const parentId of [person.fatherId, person.motherId]) {
      if (!parentId) continue;
      const list = childrenOf.get(parentId) ?? [];
      list.push(person.id);
      childrenOf.set(parentId, list);
    }
  }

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
  const married = (a: string, b: string) => {
    const left = byId.get(a);
    const right = byId.get(b);
    return Boolean(left?.spouseIds.includes(b) || right?.spouseIds.includes(a));
  };

  for (const family of families.values()) {
    const parents = family.parentIds
      .map((id) => ({ id, node: layout.nodes.get(id), person: byId.get(id) }))
      .filter((item): item is { id: string; node: PrintNode; person: Person } => Boolean(item.node && item.person))
      .sort((a, b) => a.node.x - b.node.x);
    const children = family.childIds
      .map((id) => ({ id, node: layout.nodes.get(id), person: byId.get(id) }))
      .filter((item): item is { id: string; node: PrintNode; person: Person } => Boolean(item.node && item.person))
      .sort((a, b) => a.node.x - b.node.x);
    if (!parents.length || !children.length) continue;

    const parentLevel = parents.map((item) => evidenceOf(item.person)).reduce(weaker);
    const childLevel = children.map((item) => evidenceOf(item.person)).reduce(weaker);
    const familyLevel = weaker(parentLevel, childLevel);
    const childTopY = Math.min(...children.map((child) => child.node.y));
    const parentBottom = Math.max(...parents.map((parent) => parent.node.y + parent.node.h));
    const childXs = children.map((child) => cardTop(child.node).x);
    const busY = Math.max(childTopY - 16, parentBottom + 12);

    let stemX: number;
    if (parents.length === 1) {
      const start = cardBottom(parents[0].node);
      stemX = start.x;
      paths.push(linePath(start.x, start.y, start.x, busY, weaker(evidenceOf(parents[0].person), childLevel)));
    } else {
      const left = parents[0];
      const right = parents[parents.length - 1];
      const sameRow = Math.abs(left.node.y - right.node.y) < 4;
      const gap = right.node.x - (left.node.x + left.node.w);
      const adjacent = sameRow && gap >= -2 && gap < 56;
      const spouses = married(left.id, right.id);
      if (adjacent && spouses) {
        const barY = left.node.y + left.node.h / 2;
        const leftEdge = left.node.x + left.node.w;
        const rightEdge = right.node.x;
        const coupleLevel = weaker(evidenceOf(left.person), evidenceOf(right.person));
        paths.push(linePath(leftEdge, barY, rightEdge, barY, coupleLevel, "couple"));
        paths.push(`<circle class="couple-ring ${familyLevel}" cx="${(leftEdge + rightEdge) / 2}" cy="${barY}" r="4.5" />`);
        stemX = (leftEdge + rightEdge) / 2;
        paths.push(linePath(stemX, barY, stemX, busY, familyLevel));
      } else {
        stemX = (Math.min(...childXs) + Math.max(...childXs)) / 2;
        for (const parent of parents) {
          const start = cardBottom(parent.node);
          paths.push(linePath(start.x, start.y, start.x, busY, weaker(evidenceOf(parent.person), childLevel)));
        }
        const parentXs = parents.map((parent) => cardBottom(parent.node).x);
        paths.push(linePath(Math.min(stemX, ...parentXs), busY, Math.max(stemX, ...parentXs), busY, familyLevel));
      }
    }

    const spanLeft = Math.min(stemX, ...childXs);
    const spanRight = Math.max(stemX, ...childXs);
    if (spanRight - spanLeft > 0.5) paths.push(linePath(spanLeft, busY, spanRight, busY, familyLevel));
    for (const child of children) {
      const top = cardTop(child.node);
      paths.push(linePath(top.x, busY, top.x, top.y, weaker(familyLevel, evidenceOf(child.person))));
    }
  }

  const drawn = new Set<string>();
  for (const person of data.people) {
    for (const spouseId of person.spouseIds) {
      const key = [person.id, spouseId].sort().join("+");
      if (drawn.has(key)) continue;
      drawn.add(key);
      const sharedChild = (childrenOf.get(person.id) ?? []).some((childId) => (childrenOf.get(spouseId) ?? []).includes(childId));
      if (sharedChild) continue;
      const a = layout.nodes.get(person.id);
      const b = layout.nodes.get(spouseId);
      const other = byId.get(spouseId);
      if (!a || !b || !other) continue;
      const left = a.x <= b.x ? a : b;
      const right = a.x <= b.x ? b : a;
      if (Math.abs(left.y - right.y) > 4) continue;
      const gap = right.x - (left.x + left.w);
      if (gap < -2 || gap > 56) continue;
      const y = left.y + left.h / 2;
      const level = weaker(evidenceOf(person), evidenceOf(other));
      paths.push(linePath(left.x + left.w, y, right.x, y, level, "couple"));
      paths.push(`<circle class="couple-ring ${level}" cx="${(left.x + left.w + right.x) / 2}" cy="${y}" r="4.5" />`);
    }
  }

  return paths.join("");
}

export function pdfFileName(lang: Lang): string {
  return lang === "en" ? "rodovid_nesterenkiv_en.pdf" : "rodovid_nesterenkiv_uk.pdf";
}

export function buildPrintHtml(data: FamilyData, lang: Lang, generatedOn: string): { html: string; widthPx: number; heightPx: number } {
  const layout = buildPrintLayout(data.people);
  const widthPx = Math.ceil(layout.width + PAGE_PAD * 2);
  const heightPx = Math.ceil(layout.height + HEADER_H + PAGE_PAD);
  const title = lang === "en" ? "Nesterenko family tree" : "Родовід Нестеренків";
  const dateLabel = lang === "en" ? `Generated ${generatedOn}` : `Дата формування: ${generatedOn}`;
  const paternal = lang === "en" ? "Paternal line" : "Батькова лінія";
  const maternal = lang === "en" ? "Maternal line" : "Материна лінія";
  const legend = lang === "en"
    ? [
        ["archive", "Archive record"],
        ["family", "Family account"],
        ["hypothesis", "Hypothesis"],
      ]
    : [
        ["archive", "Архівний запис"],
        ["family", "Родинна розповідь"],
        ["hypothesis", "Гіпотеза"],
      ];

  const cards = data.people.map((person) => {
    const node = layout.nodes.get(person.id)!;
    const evidence = evidenceOf(person);
    const maiden = maidenNote(person, lang);
    const dates = datesLine(person, lang);
    const name = formalNameParts(person, lang);
    return `<article class="card ${evidence}${person.highlight ? " root" : ""}" data-person-id="${escapeHtml(person.id)}" style="left:${node.x}px;top:${node.y}px;width:${node.w}px;height:${node.h}px">
      <div class="role">${escapeHtml(shortGenerationLabel(person, lang))}</div>
      <div class="name">${escapeHtml(name.primary)}</div>
      ${name.secondary ? `<div class="given">${escapeHtml(name.secondary)}</div>` : ""}
      ${maiden ? `<div class="maiden">${escapeHtml(maiden)}</div>` : ""}
      ${dates ? `<div class="dates">${escapeHtml(dates)}</div>` : ""}
      <div class="pid">${escapeHtml(person.id)}</div>
    </article>`;
  }).join("");

  const html = `<!DOCTYPE html>
<html lang="${lang}">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    @page { size: ${(widthPx / 96) * 25.4}mm ${(heightPx / 96) * 25.4}mm; margin: 0; }
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; background: #f6f0e0; color: #1c3d2e; }
    body { width: ${widthPx}px; height: ${heightPx}px; font-family: "Liberation Sans", "Noto Sans", sans-serif; }
    header { height: ${HEADER_H}px; padding: 18px 36px 8px; }
    h1 { margin: 0; font-size: 28px; line-height: 1.15; }
    .meta { margin-top: 6px; font-size: 14px; color: #3d5348; }
    .legend { display: flex; gap: 18px; margin-top: 10px; font-size: 13px; font-weight: 700; }
    .legend span { display: inline-flex; align-items: center; gap: 8px; }
    .legend i { display: inline-block; width: 28px; border-top: 3.5px solid currentColor; }
    .legend .family { color: #1d6f8a; }
    .legend .family i { border-top-width: 3px; }
    .legend .hypothesis { color: #c47a12; }
    .legend .hypothesis i { border-top: 3px dashed currentColor; }
    .legend .archive { color: #1a4332; }
    .stage { position: relative; width: ${layout.width}px; height: ${layout.height}px; margin: 0 ${PAGE_PAD}px; }
    .half { position: absolute; top: 8px; font-size: 16px; font-weight: 700; }
    .half.left { left: 48px; color: #1a4332; }
    .half.right { right: 48px; color: #1d6f8a; }
    svg.links { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
    .branch { fill: none; stroke: #1a4332; stroke-width: 2.6; stroke-linecap: round; }
    .branch.family { stroke: #1d6f8a; stroke-width: 2.2; }
    .branch.hypothesis { stroke: #c47a12; stroke-width: 2.2; stroke-dasharray: 8 6; }
    .branch.couple { stroke-width: 2; }
    .couple-ring { fill: #fffdf8; stroke: #1a4332; stroke-width: 1.6; }
    .couple-ring.family { stroke: #1d6f8a; }
    .couple-ring.hypothesis { stroke: #c47a12; }
    .card {
      position: absolute;
      padding: 8px 10px 7px;
      border: 2px solid #1a4332;
      border-radius: 12px;
      background: #fffdf8;
      overflow: hidden;
    }
    .card.family { border-color: #1d6f8a; background: #f4f9fb; }
    .card.hypothesis { border-style: dashed; border-color: #c47a12; background: #fff8ea; }
    .card.root { background: #1b4332; border-color: #143426; color: #f4fbf6; }
    .role, .maiden, .dates, .pid { font-size: 10px; line-height: 1.2; }
    .role { font-weight: 700; color: #1f4b37; }
    .card.family .role { color: #1d6f8a; }
    .card.hypothesis .role { color: #8a5410; }
    .card.root .role, .card.root .maiden, .card.root .dates, .card.root .pid { color: #d8efe3; }
    .name, .given { margin-top: 2px; font-size: 12px; line-height: 1.2; font-weight: 700; overflow-wrap: normal; word-break: normal; }
    .maiden, .dates { margin-top: 2px; color: #36453c; overflow-wrap: anywhere; }
    .pid { margin-top: 2px; color: #5a6358; }
  </style>
</head>
<body>
  <header>
    <h1>${escapeHtml(title)}</h1>
    <div class="meta">${escapeHtml(dateLabel)}</div>
    <div class="legend">
      ${legend.map(([kind, label]) => `<span class="${kind}"><i></i>${escapeHtml(label)}</span>`).join("")}
    </div>
  </header>
  <div class="stage">
    <div class="half left">${escapeHtml(paternal)}</div>
    <div class="half right">${escapeHtml(maternal)}</div>
    <svg class="links" viewBox="0 0 ${layout.width} ${layout.height}">${connectors(data, layout)}</svg>
    ${cards}
  </div>
</body>
</html>`;

  return { html, widthPx, heightPx };
}
