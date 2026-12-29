import type { LayoutNode, Person } from "./types";

const CARD_W = 196;
const CARD_H = 88;
const GAP_X = 12;
const COUPLE_GAP = 28;
const ROW_H = 128;
const TOP = 36;
const FAMILY_GAP = 36;

/** Same generation shares a row. Order inside a row is computed from couples. */
const ROWS: string[][] = [
  ["yakiv"],
  ["andrii-yakovych", "mariia-maryna", "nestor", "mariana-pylypivna"],
  ["makarii", "hryhorii-nestorovych", "stefan"],
  [
    "antonii", "synklitiia", "markiian", "mariia-ihnativna", "mykhailo-andriiovych",
    "varvara-dmytrivna", "ioann", "yevfrosyniia", "feodosii",
  ],
  [
    "paraskeva", "syla", "klyment", "ahrypyna", "zina", "tymofii-priadko", "vasyl-priadko",
    "avksentii-priadko", "ivan-mokhnach", "hryhorii-osypovych", "akylyna",
  ],
  [
    "hryhorii-klymovych", "maryna-pylypivna", "terentii", "oleksandra-datsenko",
    "oleksii-priadko", "mokhnach-priadko-mother", "horpyna", "andrii-melnyk", "kseniia",
    "pavlo-makoviichuk", "oleksandra-makoviichuk",
  ],
  [
    "hanna-hryhorivna", "halyna-hryhorivna", "vasyl", "lidiia", "mariia-hryhorivna",
    "tetiana-hryhorivna", "mykola-terentiiovych", "yevheniia-terentiivna", "liuba-terentiivna",
    "priadko-mykola", "zhenia", "ivan-nevidomskyi", "marusia", "mykola-melnyk", "lina",
    "hrysha", "andrii-andriiovych",
  ],
  [
    "anatolii", "valentyna-vasylivna", "taras-kovalenko", "mykola-vasylovych", "nataliia",
    "alla", "ihor-babok", "dmytro-nevidomskyi", "oleksandr-nevidomskyi", "ihor-kovalchuk",
    "kostiantyn-kovalchuk", "volodymyr-melnyk", "ruslan-melnyk", "viktor-melnyk", "valentyna-andriivna",
  ],
  [
    "oleksandr-kovalenko", "olena-kovalenko", "kateryna-babok", "nadiia-babok",
    "kateryna-viktorivna", "mykhailo-viktorovych", "oleksandr", "svitlana", "oksana", "maksym-maslii",
  ],
  ["sviatoslav"],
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
}

function parentKey(person: Person): string | null {
  if (!person.fatherId && !person.motherId) return null;
  return `${person.fatherId ?? ""}+${person.motherId ?? ""}`;
}

export function buildLayout(people: Person[]): TreeLayout {
  const byId = new Map(people.map((person) => [person.id, person]));
  const rowOf = new Map<string, number>();
  ROWS.forEach((row, index) => row.forEach((id) => rowOf.set(id, index)));

  const partner = new Map<string, string>();
  const link = (a: string, b: string) => {
    if (!byId.has(a) || !byId.has(b) || a === b) return;
    if (rowOf.get(a) !== rowOf.get(b)) return;
    if (partner.has(a) || partner.has(b)) return;
    partner.set(a, b);
    partner.set(b, a);
  };
  for (const person of people) {
    for (const spouseId of person.spouseIds) link(person.id, spouseId);
  }
  for (const person of people) {
    if (person.fatherId && person.motherId) link(person.fatherId, person.motherId);
  }

  const childrenByParent = new Map<string, string[]>();
  for (const person of people) {
    const key = parentKey(person);
    if (!key) continue;
    const list = childrenByParent.get(key) ?? [];
    list.push(person.id);
    childrenByParent.set(key, list);
  }

  const familyOf = (id: string): string => {
    const own = parentKey(byId.get(id)!);
    if (own) return own;
    const mate = partner.get(id);
    const mateKey = mate ? parentKey(byId.get(mate)!) : null;
    return mateKey ?? `solo:${id}`;
  };

  const orders = ROWS.map((row) => {
    const ids = row.filter((id) => byId.has(id));
    const families = new Map<string, string[]>();
    for (const id of ids) {
      const key = familyOf(id);
      const list = families.get(key) ?? [];
      list.push(id);
      families.set(key, list);
    }
    const familyKeys = [...families.keys()];
    const before = new Map(familyKeys.map((key) => [key, new Set<string>()]));
    for (const id of ids) {
      const mate = partner.get(id);
      if (!mate || !ids.includes(mate)) continue;
      const person = byId.get(id)!;
      const other = byId.get(mate)!;
      if (familyOf(id) === familyOf(mate)) continue;
      const husband = person.sex === "f" && other.sex !== "f" ? mate : id;
      const wife = husband === id ? mate : id;
      before.get(familyOf(wife))?.add(familyOf(husband));
    }
    const orderedFamilies: string[] = [];
    const pending = new Set(familyKeys);
    while (pending.size) {
      const ready = [...pending].filter((key) => [...(before.get(key) ?? [])].every((dep) => !pending.has(dep)));
      const next = (ready.length ? ready : [...pending]).sort((a, b) => familyKeys.indexOf(a) - familyKeys.indexOf(b))[0];
      orderedFamilies.push(next);
      pending.delete(next);
    }

    const ordered: string[] = [];
    for (const key of orderedFamilies) {
      const members = families.get(key) ?? [];
      const ranked = [...members].sort((a, b) => {
        const edge = (id: string) => {
          const mate = partner.get(id);
          if (!mate || familyOf(mate) === key) return 1;
          const mateFamilyIndex = orderedFamilies.indexOf(familyOf(mate));
          const here = orderedFamilies.indexOf(key);
          if (mateFamilyIndex >= 0 && mateFamilyIndex < here) return 0;
          if (mateFamilyIndex > here) return 2;
          return byId.get(id)?.sex === "f" ? 0 : 2;
        };
        return edge(a) - edge(b) || members.indexOf(a) - members.indexOf(b);
      });
      const placed = new Set<string>();
      for (const id of ranked) {
        if (placed.has(id)) continue;
        const mate = partner.get(id);
        if (mate && familyOf(mate) === key && !placed.has(mate)) {
          const person = byId.get(id)!;
          const matePerson = byId.get(mate)!;
          const pair = person.sex === "f" && matePerson.sex !== "f" ? [mate, id] : [id, mate];
          ordered.push(...pair);
          placed.add(id);
          placed.add(mate);
        } else {
          ordered.push(id);
          placed.add(id);
        }
      }
    }

    for (const id of [...ordered]) {
      const mate = partner.get(id);
      if (!mate) continue;
      const at = ordered.indexOf(id);
      const mateAt = ordered.indexOf(mate);
      if (Math.abs(at - mateAt) === 1) continue;
      const person = byId.get(id)!;
      if (person.sex === "f") continue;
      ordered.splice(mateAt, 1);
      const husbandAt = ordered.indexOf(id);
      ordered.splice(husbandAt + 1, 0, mate);
    }
    return ordered;
  });

  const nodes = new Map<string, LayoutNode>();
  const unitGap = (left: string, right: string | undefined) => {
    if (!right) return 0;
    if (partner.get(left) === right) return COUPLE_GAP;
    if (familyOf(left) !== familyOf(right)) return FAMILY_GAP;
    return GAP_X;
  };

  const placePacked = (ids: string[], y: number, startX: number) => {
    let x = startX;
    ids.forEach((id, index) => {
      nodes.set(id, { id, x, y, w: CARD_W, h: CARD_H });
      x += CARD_W + unitGap(id, ids[index + 1]);
    });
  };

  orders.forEach((ids, index) => placePacked(ids, TOP + index * ROW_H, 48));

  const missing = people.filter((person) => !nodes.has(person.id)).map((person) => person.id);
  if (missing.length) throw new Error(`People missing from layout: ${missing.join(", ")}`);

  const pad = 28;
  const placed = [...nodes.values()];
  const minX = Math.min(...placed.map((node) => node.x)) - pad;
  const minY = Math.min(...placed.map((node) => node.y)) - pad;
  const maxX = Math.max(...placed.map((node) => node.x + node.w)) + pad;
  const maxY = Math.max(...placed.map((node) => node.y + node.h)) + 64;

  return {
    nodes,
    width: Math.max(maxX + pad, 1400),
    height: Math.max(TOP + ROWS.length * ROW_H + 70, maxY + pad),
    bounds: { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY },
    cardW: CARD_W,
  };
}

export function nodeCenter(node: LayoutNode): { x: number; y: number } {
  return { x: node.x + node.w / 2, y: node.y + node.h / 2 };
}
