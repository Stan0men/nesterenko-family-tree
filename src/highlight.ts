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

function genitiveRole(role: string, lang: "uk" | "en"): string {
  if (lang === "en") return role;
  return role
    .replace("пра5дід", "пра5діда")
    .replace("пра4дід", "пра4діда")
    .replace("пра3дід", "пра3діда")
    .replace("Прапрадід", "прапрадіда")
    .replace("Прадід", "прадіда")
    .replace("Дідусь", "дідуся")
    .replace("Батько", "батька")
    .replace(/^пра/, "пра");
}

export function relationChain(
  person: Person,
  rootId: string,
  byId: Map<string, Person>,
  lang: "uk" | "en",
  nameOf: (person: Person) => string = (item) => item.displayName,
): string {
  const root = byId.get(rootId);
  const name = nameOf(person);
  if (!root || person.id === rootId) {
    return lang === "en" ? `${name} — the main person` : `${name} — головна особа`;
  }
  const rootAncestors = ancestorIds(rootId, byId);
  if (rootAncestors.has(person.id)) {
    const role = person.role || person.generationLabel || "";
    return lang === "en"
      ? `${name} — ${role} of Oleksandr`
      : `${name} — ${genitiveRole(role, lang)} Олександра`;
  }

  const parents = parentIds(person);
  for (const parent of parents) {
    const siblings = [...byId.values()].filter((other) => other.id !== person.id && parentIds(other).includes(parent));
    const linked = siblings.find((other) => other.id === rootId || rootAncestors.has(other.id));
    if (linked) {
      const kin = person.sex === "f" ? (lang === "en" ? "sister" : "сестра") : (lang === "en" ? "brother" : "брат");
      if (linked.id === rootId) {
        return lang === "en" ? `${name} — ${kin} of Oleksandr` : `${name} — ${kin} Олександра`;
      }
      const role = (linked.role || "").split(" (")[0];
      return lang === "en"
        ? `${name} — ${kin} of ${nameOf(linked)}, ${role} of Oleksandr`
        : `${name} — ${kin} ${nameOf(linked)}, ${genitiveRole(role, lang)} Олександра`;
    }
  }

  const role = person.role || "";
  return role ? `${name} — ${role}` : name;
}
