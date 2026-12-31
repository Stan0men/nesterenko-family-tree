import type { Person } from "./types";

export interface FamilyEdge {
  id: string;
  kind: "couple" | "descent";
  people: string[];
}

export function parentIds(person: Person | undefined): string[] {
  if (!person) return [];
  return [person.fatherId, person.motherId].filter((id): id is string => Boolean(id));
}

export function ancestorIds(id: string, byId: Map<string, Person>): Set<string> {
  const set = new Set<string>();
  const walk = (pid: string) => {
    for (const parent of parentIds(byId.get(pid))) {
      if (set.has(parent)) continue;
      set.add(parent);
      walk(parent);
    }
  };
  walk(id);
  return set;
}

export function descendantIds(id: string, childrenOf: Map<string, string[]>): Set<string> {
  const set = new Set<string>();
  const walk = (pid: string) => {
    for (const child of childrenOf.get(pid) ?? []) {
      if (set.has(child)) continue;
      set.add(child);
      walk(child);
    }
  };
  walk(id);
  return set;
}

export function highlightedEdgeIds(
  focusId: string,
  byId: Map<string, Person>,
  childrenOf: Map<string, string[]>,
): Set<string> {
  const focus = byId.get(focusId);
  const ancestors = ancestorIds(focusId, byId);
  const descendants = descendantIds(focusId, childrenOf);
  const edges = new Set<string>();
  const chain = new Set<string>([focusId, ...ancestors]);

  for (const id of chain) {
    const person = byId.get(id);
    for (const parent of parentIds(person)) edges.add(`down:${parent}>${id}`);
    const parents = parentIds(person);
    if (parents.length === 2) edges.add(`couple:${[...parents].sort().join("+")}`);
  }

  for (const id of descendants) {
    for (const parent of parentIds(byId.get(id))) {
      if (parent === focusId || descendants.has(parent) || parentIds(byId.get(id)).includes(focusId)) {
        edges.add(`down:${parent}>${id}`);
      }
    }
    const parents = parentIds(byId.get(id));
    if (parents.length === 2 && (parents.includes(focusId) || parents.some((parent) => descendants.has(parent)))) {
      edges.add(`couple:${[...parents].sort().join("+")}`);
    }
  }

  for (const spouseId of focus?.spouseIds ?? []) {
    edges.add(`couple:${[focusId, spouseId].sort().join("+")}`);
  }
  const mate = [...byId.values()].find((person) => parentIds(person).length === 2 && person.spouseIds.length === 0 && false);
  void mate;
  for (const person of byId.values()) {
    const parents = parentIds(person);
    if (parents.length === 2 && parents.includes(focusId)) {
      edges.add(`couple:${[...parents].sort().join("+")}`);
    }
  }
  return edges;
}

function ancestorDepth(id: string, byId: Map<string, Person>): Map<string, number> {
  const depth = new Map<string, number>([[id, 0]]);
  const queue = [id];
  while (queue.length) {
    const current = queue.shift()!;
    const nextDepth = (depth.get(current) ?? 0) + 1;
    for (const parent of parentIds(byId.get(current))) {
      if (depth.has(parent)) continue;
      depth.set(parent, nextDepth);
      queue.push(parent);
    }
  }
  return depth;
}

function pathDown(fromId: string, toId: string, childrenOf: Map<string, string[]>): string[] | null {
  if (fromId === toId) return [fromId];
  const queue: string[][] = [[fromId]];
  const seen = new Set<string>([fromId]);
  while (queue.length) {
    const path = queue.shift()!;
    const current = path[path.length - 1];
    for (const child of childrenOf.get(current) ?? []) {
      if (seen.has(child)) continue;
      const next = [...path, child];
      if (child === toId) return next;
      seen.add(child);
      queue.push(next);
    }
  }
  return null;
}

function oldestStart(targetId: string, viaId: string, byId: Map<string, Person>, childrenOf: Map<string, string[]>): string {
  const ancestors = ancestorDepth(targetId, byId);
  let best = viaId;
  let bestLen = -1;
  for (const [id, depth] of ancestors) {
    const person = byId.get(id);
    if (!person || parentIds(person).length) continue;
    const path = pathDown(id, targetId, childrenOf);
    if (!path || !path.includes(viaId)) continue;
    if (depth > bestLen) {
      best = id;
      bestLen = depth;
    }
  }
  if (bestLen >= 0) return best;
  let cursor = viaId;
  const seen = new Set<string>();
  while (!seen.has(cursor)) {
    seen.add(cursor);
    const parents = parentIds(byId.get(cursor));
    if (!parents.length) return cursor;
    cursor = parents[0];
  }
  return viaId;
}

function mostRecentCommonAncestor(a: string, b: string, byId: Map<string, Person>): string | null {
  const left = ancestorDepth(a, byId);
  const right = ancestorDepth(b, byId);
  let best: string | null = null;
  let bestScore = Infinity;
  for (const [id, depth] of left) {
    const other = right.get(id);
    if (other === undefined) continue;
    const score = depth + other;
    if (score < bestScore) {
      best = id;
      bestScore = score;
    }
  }
  return best;
}

function formatPath(ids: string[], nameOf: (person: Person) => string, byId: Map<string, Person>): string {
  return ids.map((id) => nameOf(byId.get(id)!)).join(" → ");
}

export function relationLines(
  person: Person,
  rootId: string,
  byId: Map<string, Person>,
  childrenOf: Map<string, string[]>,
  nameOf: (person: Person) => string = (item) => item.displayName,
): string[] {
  const root = byId.get(rootId);
  if (!root) return [nameOf(person)];

  const subject = (() => {
    if (person.fatherId || person.motherId || person.id === rootId) return person;
    const partner = person.spouseIds.map((id) => byId.get(id)).find((item) => item && (item.id === rootId || item.fatherId || item.motherId));
    return partner ?? person;
  })();

  if (subject.id === rootId) {
    const lines: string[] = [];
    for (const parentId of [root.fatherId, root.motherId]) {
      if (!parentId) continue;
      const start = oldestStart(rootId, parentId, byId, childrenOf);
      const path = pathDown(start, rootId, childrenOf);
      if (path) lines.push(formatPath(path, nameOf, byId));
    }
    if (subject.id !== person.id) lines.push(`${nameOf(person)} · ${nameOf(subject)}`);
    return lines.length ? lines : [nameOf(root)];
  }

  if (ancestorIds(rootId, byId).has(subject.id)) {
    const start = oldestStart(rootId, subject.id, byId, childrenOf);
    const path = pathDown(start, rootId, childrenOf) ?? [subject.id, rootId];
    const lines = [formatPath(path, nameOf, byId)];
    if (subject.id !== person.id) lines.push(`${nameOf(person)} · ${nameOf(subject)}`);
    return lines;
  }

  const shared = mostRecentCommonAncestor(subject.id, rootId, byId);
  if (shared) {
    const toPerson = pathDown(shared, subject.id, childrenOf) ?? [shared, subject.id];
    const toRoot = pathDown(shared, rootId, childrenOf) ?? [shared, rootId];
    const lines = [formatPath(toPerson, nameOf, byId), formatPath(toRoot, nameOf, byId)];
    if (subject.id !== person.id) lines.push(`${nameOf(person)} · ${nameOf(subject)}`);
    return lines;
  }

  return [nameOf(person)];
}

