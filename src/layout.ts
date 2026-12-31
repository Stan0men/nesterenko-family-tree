import type { LayoutNode, Person } from "./types";

const CARD_W = 196;
const CARD_H = 108;
const GAP_X = 12;
const SIDE_GAP = 72;
const ROW_H = 144;
const TOP = 40;

/** Same generation shares a row: paternal left, maternal right, root at the bottom. */
export const ROWS: { left: string[]; right: string[]; center?: string[] }[] = [
  { left: ["yakiv"], right: [] },
  {
    left: ["andrii-yakovych", "mariia-maryna", "nestor", "mariana-pylypivna"],
    right: [],
  },
  {
    left: ["makarii", "hryhorii-nestorovych", "stefan"],
    right: [],
  },
  {
    left: [
      "antonii",
      "synklitiia",
      "markiian",
      "mariia-ihnativna",
      "mykhailo-andriiovych",
      "varvara-dmytrivna",
      "ioann",
      "yevfrosyniia",
      "feodosii",
    ],
    right: [],
  },
  {
    left: ["paraskeva", "syla", "klyment", "ahrypyna", "zina"],
    right: [
      "tymofii-priadko",
      "vasyl-priadko",
      "avksentii-priadko",
      "ivan-mokhnach",
      "hryhorii-osypovych",
      "akylyna",
    ],
  },
  {
    left: ["hryhorii-klymovych", "maryna-pylypivna", "terentii", "oleksandra-datsenko"],
    right: [
      "oleksii-priadko",
      "mokhnach-priadko-mother",
      "horpyna",
      "andrii-melnyk",
      "kseniia",
      "pavlo-makoviichuk",
      "oleksandra-makoviichuk",
    ],
  },
  {
    left: [
      "hanna-hryhorivna",
      "halyna-hryhorivna",
      "vasyl",
      "lidiia",
      "mariia-hryhorivna",
      "tetiana-hryhorivna",
      "mykola-terentiiovych",
      "yevheniia-terentiivna",
      "liuba-terentiivna",
    ],
    right: [
      "priadko-mykola",
      "zhenia",
      "ivan-nevidomskyi",
      "marusia",
      "mykola-melnyk",
      "lina",
      "hrysha",
      "andrii-andriiovych",
    ],
  },
  {
    left: ["anatolii", "valentyna-vasylivna", "taras-kovalenko", "mykola-vasylovych"],
    right: [
      "nataliia",
      "alla",
      "ihor-babok",
      "dmytro-nevidomskyi",
      "oleksandr-nevidomskyi",
      "ihor-kovalchuk",
      "kostiantyn-kovalchuk",
      "volodymyr-melnyk",
      "ruslan-melnyk",
      "viktor-melnyk",
      "valentyna-andriivna",
    ],
  },
  {
    left: ["oleksandr-kovalenko", "olena-kovalenko"],
    right: ["kateryna-babok", "nadiia-babok", "kateryna-viktorivna", "mykhailo-viktorovych"],
    center: ["oksana", "maksym-maslii", "oleksandr", "svitlana"],
  },
  { left: [], right: [], center: ["sviatoslav"] },
];

export interface TreeBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
}

export interface TreeLayout {
  nodes: Map<string, LayoutNode>;
  width: number;
  height: number;
  bounds: TreeBounds;
  cardW: number;
  centerX: number;
}

function rowWidth(count: number): number {
  if (!count) return 0;
  return count * CARD_W + (count - 1) * GAP_X;
}

export function buildLayout(people: Person[]): TreeLayout {
  const ids = new Set(people.map((p) => p.id));
  const placed = new Set<string>();
  const nodes = new Map<string, LayoutNode>();

  const leftMax = Math.max(...ROWS.map((r) => rowWidth(r.left.length)));
  const rightMax = Math.max(...ROWS.map((r) => rowWidth(r.right.length)));
  const width = Math.max(1400, 48 + leftMax + SIDE_GAP + rightMax + 48);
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

  const missing = people.filter((p) => !placed.has(p.id)).map((p) => p.id);
  if (missing.length) throw new Error(`People missing from layout: ${missing.join(", ")}`);

  for (const person of people) {
    const node = nodes.get(person.id)!;
    if (person.branch === "paternal" && node.x + node.w > centerX) {
      throw new Error(`Paternal ${person.id} is not left of center`);
    }
    if (person.branch === "maternal" && node.x < centerX) {
      throw new Error(`Maternal ${person.id} is not right of center`);
    }
  }

  const pad = 28;
  const xs = [...nodes.values()];
  const minX = Math.min(...xs.map((n) => n.x)) - pad;
  const minY = Math.min(...xs.map((n) => n.y)) - pad;
  const maxX = Math.max(...xs.map((n) => n.x + n.w)) + pad;
  const maxY = Math.max(...xs.map((n) => n.y + n.h)) + 64;

  return {
    nodes,
    width: Math.max(width, maxX + pad),
    height: Math.max(TOP + ROWS.length * ROW_H + 70, maxY + pad),
    bounds: { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY },
    cardW: CARD_W,
    centerX,
  };
}

export function nodeCenter(node: LayoutNode): { x: number; y: number } {
  return { x: node.x + node.w / 2, y: node.y + node.h / 2 };
}
