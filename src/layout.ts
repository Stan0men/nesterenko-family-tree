import type { LayoutNode, Person } from "./types";

const CARD_W = 196;
const CARD_H = 88;
const GAP_X = 14;
const COUPLE_GAP = 28;
const ROW_H = 128;
const TOP = 56;
const FAMILY_GAP = 22;

/** Generation rows, oldest at the top. X is computed as an ancestor fan. */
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
  centerX: number;
}

interface Unit {
  ids: string[];
  x: number;
}

export function buildLayout(people: Person[]): TreeLayout {
  const byId = new Map(people.map((person) => [person.id, person]));
  const rowOf = new Map<string, number>();
  ROWS.forEach((row, index) => row.forEach((id) => rowOf.set(id, index)));
  const yOf = (id: string) => TOP + (rowOf.get(id) ?? 0) * ROW_H;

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

  const childrenOf = new Map<string, string[]>();
  for (const person of people) {
    for (const parentId of [person.fatherId, person.motherId]) {
      if (!parentId) continue;
      const list = childrenOf.get(parentId) ?? [];
      if (!list.includes(person.id)) list.push(person.id);
      childrenOf.set(parentId, list);
    }
  }

  const nodes = new Map<string, LayoutNode>();
  const placed = new Set<string>();

  const coupleIds = (id: string): string[] => {
    const mate = partner.get(id);
    if (!mate) return [id];
    const person = byId.get(id)!;
    const other = byId.get(mate)!;
    if (person.sex === "f" && other.sex !== "f") return [mate, id];
    return [id, mate];
  };

  const unitWidth = (ids: string[]) => ids.length * CARD_W + (ids.length - 1) * COUPLE_GAP;

  const placeUnit = (ids: string[], left: number) => {
    ids.forEach((id, index) => {
      nodes.set(id, { id, x: left + index * (CARD_W + COUPLE_GAP), y: yOf(id), w: CARD_W, h: CARD_H });
      placed.add(id);
    });
  };

  const centerOf = (ids: string[]) => {
    const left = Math.min(...ids.map((id) => nodes.get(id)!.x));
    const right = Math.max(...ids.map((id) => nodes.get(id)!.x + CARD_W));
    return (left + right) / 2;
  };

  const placeCentered = (ids: string[], center: number) => {
    placeUnit(ids, center - unitWidth(ids) / 2);
  };

  const placeAncestors = (id: string) => {
    const person = byId.get(id);
    if (!person) return;
    const parents = [person.fatherId, person.motherId].filter((pid): pid is string => Boolean(pid && byId.has(pid)));
    if (!parents.length) return;
    const childCenter = nodes.get(id)!.x + CARD_W / 2;
    if (parents.length === 2) {
      const husband = byId.get(parents[0])!.sex === "f" && byId.get(parents[1])!.sex !== "f" ? parents[1] : parents[0];
      const wife = husband === parents[0] ? parents[1] : parents[0];
      if (!placed.has(husband) || !placed.has(wife)) placeCentered([husband, wife], childCenter);
      placeAncestors(husband);
      placeAncestors(wife);
    } else if (!placed.has(parents[0])) {
      placeCentered(coupleIds(parents[0]), childCenter);
      placeAncestors(parents[0]);
    } else {
      placeAncestors(parents[0]);
    }
  };

  const rowUnits = (row: number): Unit[] => {
    const ids = ROWS[row].filter((id) => placed.has(id));
    const seen = new Set<string>();
    const units: Unit[] = [];
    for (const id of ids) {
      if (seen.has(id)) continue;
      const group = coupleIds(id).filter((member) => placed.has(member) && rowOf.get(member) === row);
      group.forEach((member) => seen.add(member));
      units.push({ ids: group, x: Math.min(...group.map((member) => nodes.get(member)!.x)) });
    }
    return units.sort((a, b) => a.x - b.x);
  };

  const separateRow = (row: number, anchorX: number) => {
    const units = rowUnits(row);
    if (units.length < 2) return;
    const gapAfter = (left: Unit, right: Unit) => {
      const leftFamily = left.ids.map((id) => byId.get(id)?.fatherId ?? id).join();
      const rightFamily = right.ids.map((id) => byId.get(id)?.fatherId ?? id).join();
      return leftFamily === rightFamily ? GAP_X : FAMILY_GAP;
    };
    let pivot = 0;
    let best = Infinity;
    units.forEach((unit, index) => {
      const center = unit.x + unitWidth(unit.ids) / 2;
      const dist = Math.abs(center - anchorX);
      if (dist < best) {
        best = dist;
        pivot = index;
      }
    });
    for (let index = pivot - 1; index >= 0; index -= 1) {
      const right = units[index + 1];
      const unit = units[index];
      const maxRight = right.x - gapAfter(unit, right);
      const width = unitWidth(unit.ids);
      if (unit.x + width > maxRight) unit.x = maxRight - width;
    }
    for (let index = pivot + 1; index < units.length; index += 1) {
      const left = units[index - 1];
      const unit = units[index];
      const minLeft = left.x + unitWidth(left.ids) + gapAfter(left, unit);
      if (unit.x < minLeft) unit.x = minLeft;
    }
    for (const unit of units) placeUnit(unit.ids, unit.x);
  };

  const oleksandrCenter = 0;
  placeCentered(["oleksandr"], oleksandrCenter);
  placeCentered(["svitlana"], oleksandrCenter + CARD_W / 2 + COUPLE_GAP + CARD_W / 2);
  nodes.get("svitlana")!.x = nodes.get("oleksandr")!.x + CARD_W + COUPLE_GAP;
  placeCentered(["mykola-vasylovych", "nataliia"], oleksandrCenter);
  placeAncestors("mykola-vasylovych");
  placeAncestors("nataliia");

  for (let pass = 0; pass < 4; pass += 1) {
    for (let row = ROWS.length - 2; row >= 0; row -= 1) separateRow(row, oleksandrCenter);
    for (const person of people) {
      if (!placed.has(person.id) || person.branch === "self") continue;
      const parents = [person.fatherId, person.motherId].filter((id): id is string => Boolean(id && placed.has(id)));
      if (parents.length === 2) {
        const mid = centerOf(parents);
        const unit = coupleIds(person.id).filter((id) => placed.has(id));
        if (unit.includes(person.id) && person.id !== "mykola-vasylovych" && person.id !== "nataliia") {
          const shift = mid - centerOf(unit);
          if (Math.abs(shift) > 1 && Math.abs(shift) < 80) {
            unit.forEach((id) => {
              nodes.get(id)!.x += shift;
            });
          }
        }
      }
    }
  }

  const provisionalCenter = () => {
    const father = nodes.get("mykola-vasylovych");
    const mother = nodes.get("nataliia");
    if (!father || !mother) return 0;
    return (father.x + father.w + mother.x) / 2;
  };

  const clampHalves = () => {
    const axis = provisionalCenter();
    for (const person of people) {
      if (!placed.has(person.id)) continue;
      const node = nodes.get(person.id)!;
      if (person.branch === "paternal" && node.x + node.w > axis - 16) {
        const shift = node.x + node.w - (axis - 16);
        const unit = coupleIds(person.id).filter((id) => placed.has(id));
        unit.forEach((id) => {
          nodes.get(id)!.x -= shift;
        });
      }
      if (person.branch === "maternal" && node.x < axis + 16) {
        const shift = axis + 16 - node.x;
        const unit = coupleIds(person.id).filter((id) => placed.has(id));
        unit.forEach((id) => {
          nodes.get(id)!.x += shift;
        });
      }
    }
  };

  const separateHalves = () => {
    const axis = provisionalCenter();
    for (let row = 0; row < ROWS.length; row += 1) {
      const units = rowUnits(row);
      const left = units.filter((unit) => unit.ids.every((id) => byId.get(id)?.branch === "paternal"));
      const right = units.filter((unit) => unit.ids.every((id) => byId.get(id)?.branch === "maternal"));
      const centerUnits = units.filter((unit) => unit.ids.some((id) => byId.get(id)?.branch === "self" || id === "mykola-vasylovych" || id === "nataliia"));
      if (centerUnits.length) {
        centerUnits.sort((a, b) => a.x - b.x);
        for (let index = 1; index < centerUnits.length; index += 1) {
          const prev = centerUnits[index - 1];
          const unit = centerUnits[index];
          const minLeft = prev.x + unitWidth(prev.ids) + COUPLE_GAP;
          if (unit.x < minLeft) unit.x = minLeft;
        }
        for (const unit of centerUnits) placeUnit(unit.ids, unit.x);
      }
      const pack = (group: Unit[], side: "left" | "right") => {
        group.sort((a, b) => a.x - b.x);
        if (side === "left") {
          for (let index = group.length - 2; index >= 0; index -= 1) {
            const right = group[index + 1];
            const unit = group[index];
            const sameFamily = unit.ids.some((id) => right.ids.some((other) => byId.get(id)?.fatherId && byId.get(id)?.fatherId === byId.get(other)?.fatherId));
            const maxRight = right.x - (sameFamily ? GAP_X : FAMILY_GAP);
            const width = unitWidth(unit.ids);
            if (unit.x + width > maxRight) unit.x = maxRight - width;
          }
          if (group.length) {
            const last = group[group.length - 1];
            const centerLeft = centerUnits.length ? Math.min(...centerUnits.map((unit) => unit.x)) : axis - 16;
            const limit = Math.min(axis - 16, centerLeft - FAMILY_GAP);
            const overflow = last.x + unitWidth(last.ids) - limit;
            if (overflow > 0) group.forEach((unit) => { unit.x -= overflow; });
          }
        } else {
          for (let index = 1; index < group.length; index += 1) {
            const prev = group[index - 1];
            const unit = group[index];
            const sameFamily = prev.ids.some((id) => unit.ids.some((other) => byId.get(id)?.fatherId && byId.get(id)?.fatherId === byId.get(other)?.fatherId));
            const minLeft = prev.x + unitWidth(prev.ids) + (sameFamily ? GAP_X : FAMILY_GAP);
            if (unit.x < minLeft) unit.x = minLeft;
          }
          if (group.length) {
            const first = group[0];
            const centerRight = centerUnits.length ? Math.max(...centerUnits.map((unit) => unit.x + unitWidth(unit.ids))) : axis + 16;
            const limit = Math.max(axis + 16, centerRight + FAMILY_GAP);
            const overflow = limit - first.x;
            if (overflow > 0) group.forEach((unit) => { unit.x += overflow; });
          }
        }
        for (const unit of group) placeUnit(unit.ids, unit.x);
      };
      pack(left, "left");
      pack(right, "right");
    }
  };

  const sideOf = (id: string): "left" | "right" | "center" => {
    const branch = byId.get(id)?.branch;
    if (branch === "paternal") return "left";
    if (branch === "maternal") return "right";
    return "center";
  };

  const siblingKey = (person: Person) => person.fatherId ?? person.motherId ?? person.id;

  const placeCollaterals = () => {
    const families = new Map<string, Person[]>();
    for (const person of people) {
      if (!person.fatherId && !person.motherId) continue;
      const key = siblingKey(person);
      const list = families.get(key) ?? [];
      list.push(person);
      families.set(key, list);
    }
    const familyList = [...families.values()].sort((a, b) => (rowOf.get(a[0].id) ?? 0) - (rowOf.get(b[0].id) ?? 0));
    let progressed = true;
    while (progressed) {
      progressed = false;
      for (const members of familyList) {
        const parentIds = [members[0].fatherId, members[0].motherId].filter((id): id is string => Boolean(id && placed.has(id)));
        if (!parentIds.length) continue;
        const pending = members.filter((person) => !placed.has(person.id));
        if (!pending.length) continue;
        const anchors = members.filter((person) => placed.has(person.id)).flatMap((person) => coupleIds(person.id).filter((id) => placed.has(id)));
        const anchorPerson = members.find((person) => placed.has(person.id));
        const anchorUnit = anchorPerson ? coupleIds(anchorPerson.id).filter((id) => placed.has(id)) : [];
        const anchorIsRight = Boolean(anchorPerson && anchorUnit.length === 2 && anchorUnit[1] === anchorPerson.id);
        const growRight = anchorIsRight || (!anchorPerson && sideOf(members[0].id) === "right");
        let cursor = anchors.length
          ? (growRight
            ? Math.max(...anchors.map((id) => nodes.get(id)!.x + CARD_W)) + FAMILY_GAP
            : Math.min(...anchors.map((id) => nodes.get(id)!.x)) - FAMILY_GAP)
          : centerOf(parentIds);
        for (const person of pending) {
          const unit = coupleIds(person.id).filter((id) => !placed.has(id));
          if (!unit.length) continue;
          const width = unitWidth(unit);
          if (growRight || !anchors.length) {
            placeUnit(unit, anchors.length ? cursor : cursor - width / 2);
            cursor += width + GAP_X;
          } else {
            cursor -= width;
            placeUnit(unit, cursor);
            cursor -= GAP_X;
          }
          progressed = true;
        }
      }
      for (const person of people) {
        if (placed.has(person.id)) continue;
        const mate = partner.get(person.id);
        if (!mate || !placed.has(mate)) continue;
        const mateNode = nodes.get(mate)!;
        const side = sideOf(mate);
        const left = side === "right" ? mateNode.x - COUPLE_GAP - CARD_W : mateNode.x + CARD_W + COUPLE_GAP;
        placeUnit([person.id], left);
        progressed = true;
      }
    }
  };

  const placeMissingParents = () => {
    let progressed = true;
    while (progressed) {
      progressed = false;
      for (const person of people) {
        if (!placed.has(person.id)) continue;
        const parents = [person.fatherId, person.motherId].filter((id): id is string => Boolean(id && byId.has(id) && !placed.has(id)));
        if (!parents.length) continue;
        const childCenter = nodes.get(person.id)!.x + CARD_W / 2;
        if (person.fatherId && person.motherId && byId.has(person.fatherId) && byId.has(person.motherId)) {
          const husband = byId.get(person.fatherId)!.sex === "f" ? person.motherId : person.fatherId;
          const wife = husband === person.fatherId ? person.motherId : person.fatherId;
          if (!placed.has(husband) && !placed.has(wife)) placeCentered([husband, wife], childCenter);
        }
        for (const parentId of parents) {
          if (!placed.has(parentId)) placeCentered(coupleIds(parentId).filter((id) => !placed.has(id)), childCenter);
        }
        progressed = true;
      }
    }
  };

  placeMissingParents();
  placeCollaterals();
  placeMissingParents();
  placeCollaterals();

  const snapSiblings = () => {
    const groups = new Map<string, Person[]>();
    for (const person of people) {
      const key = person.fatherId ?? person.motherId;
      if (!key) continue;
      const list = groups.get(key) ?? [];
      list.push(person);
      groups.set(key, list);
    }
    for (const members of groups.values()) {
      const anchor = members.find((person) => placed.has(person.id) && (person.id === "nataliia" || person.id === "mykola-vasylovych" || person.line === "direct"));
      if (!anchor) continue;
      const anchorUnit = coupleIds(anchor.id).filter((id) => placed.has(id));
      const anchorIsRight = anchorUnit.length === 2 && anchorUnit[1] === anchor.id;
      const others = members.filter((person) => person.id !== anchor.id && placed.has(person.id));
      let cursor = anchorIsRight
        ? Math.max(...anchorUnit.map((id) => nodes.get(id)!.x + CARD_W)) + FAMILY_GAP
        : Math.min(...anchorUnit.map((id) => nodes.get(id)!.x)) - FAMILY_GAP;
      for (const person of others) {
        const unit = coupleIds(person.id).filter((id) => placed.has(id));
        const width = unitWidth(unit);
        if (anchorIsRight) {
          placeUnit(unit, cursor);
          cursor += width + GAP_X;
        } else {
          cursor -= width;
          placeUnit(unit, cursor);
          cursor -= GAP_X;
        }
      }
    }
  };

  const centerFamilies = () => {
    for (const person of people) {
      const kids = (childrenOf.get(person.id) ?? []).filter((id) => placed.has(id));
      if (!kids.length) continue;
      const mate = partner.get(person.id);
      const unit = coupleIds(person.id).filter((id) => placed.has(id));
      if (unit[0] !== person.id && mate && unit.includes(person.id)) continue;
      const childCenters = kids.map((id) => nodes.get(id)!.x + CARD_W / 2);
      const mid = (Math.min(...childCenters) + Math.max(...childCenters)) / 2;
      const shift = mid - centerOf(unit);
      if (Math.abs(shift) < 2 || Math.abs(shift) > 420) continue;
      const branch = byId.get(person.id)?.branch;
      unit.forEach((id) => {
        nodes.get(id)!.x += shift;
      });
      if (branch === "paternal" || branch === "maternal") {
        const axis = provisionalCenter();
        const right = Math.max(...unit.map((id) => nodes.get(id)!.x + CARD_W));
        const left = Math.min(...unit.map((id) => nodes.get(id)!.x));
        if (branch === "paternal" && right > axis - 16) unit.forEach((id) => { nodes.get(id)!.x -= right - (axis - 16); });
        if (branch === "maternal" && left < axis + 16) unit.forEach((id) => { nodes.get(id)!.x += axis + 16 - left; });
      }
    }
  };

  for (let pass = 0; pass < 4; pass += 1) {
    snapSiblings();
    centerFamilies();
    clampHalves();
    separateHalves();
  }

  const sviatoslav = nodes.get("sviatoslav");
  const oksana = nodes.get("oksana");
  const maksym = nodes.get("maksym-maslii");
  if (sviatoslav && oksana && maksym) {
    sviatoslav.x = (Math.min(oksana.x, maksym.x) + Math.max(oksana.x, maksym.x) + CARD_W) / 2 - CARD_W / 2;
  }

  const missing = people.filter((person) => !nodes.has(person.id)).map((person) => person.id);
  if (missing.length) throw new Error(`People missing from layout: ${missing.join(", ")}`);

  const shiftX = 48 - Math.min(...[...nodes.values()].map((node) => node.x));
  for (const node of nodes.values()) node.x += shiftX;

  const mykola = nodes.get("mykola-vasylovych")!;
  const nataliia = nodes.get("nataliia")!;
  const centerX = (mykola.x + mykola.w + nataliia.x) / 2;

  for (const person of people) {
    const node = nodes.get(person.id)!;
    if (person.branch === "paternal" && !(node.x + node.w <= centerX + 1)) {
      throw new Error(`Paternal ${person.id} is not left of center`);
    }
    if (person.branch === "maternal" && !(node.x >= centerX - 1)) {
      throw new Error(`Maternal ${person.id} is not right of center`);
    }
  }

  const placedNodes = [...nodes.values()];
  for (let i = 0; i < placedNodes.length; i += 1) {
    for (let j = i + 1; j < placedNodes.length; j += 1) {
      const a = placedNodes[i];
      const b = placedNodes[j];
      if (a.x < b.x + b.w - 0.5 && a.x + a.w > b.x + 0.5 && Math.abs(a.y - b.y) < 4) {
        throw new Error(`Overlap ${a.id} / ${b.id}`);
      }
    }
  }

  const pad = 28;
  const minX = Math.min(...placedNodes.map((node) => node.x)) - pad;
  const minY = Math.min(...placedNodes.map((node) => node.y)) - pad;
  const maxX = Math.max(...placedNodes.map((node) => node.x + node.w)) + pad;
  const maxY = Math.max(...placedNodes.map((node) => node.y + node.h)) + 64;

  return {
    nodes,
    width: maxX + pad,
    height: Math.max(TOP + ROWS.length * ROW_H + 70, maxY + pad),
    bounds: { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY },
    cardW: CARD_W,
    centerX,
  };
}

export function nodeCenter(node: LayoutNode): { x: number; y: number } {
  return { x: node.x + node.w / 2, y: node.y + node.h / 2 };
}
