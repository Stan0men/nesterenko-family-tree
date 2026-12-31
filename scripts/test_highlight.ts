import data from "../data/family.json" with { type: "json" };
import { highlightedEdgeIds, relationLines } from "../src/highlight.ts";
import type { Person } from "../src/types.ts";

const people = data.people as Person[];
const byId = new Map(people.map((person) => [person.id, person]));
const childrenOf = new Map<string, string[]>();
for (const person of people) {
  for (const parent of [person.fatherId, person.motherId]) {
    if (!parent) continue;
    const list = childrenOf.get(parent) ?? [];
    list.push(person.id);
    childrenOf.set(parent, list);
  }
}

function expectEdges(id: string, expected: string[]) {
  const actual = [...highlightedEdgeIds(id, byId, childrenOf)].sort();
  const want = [...expected].sort();
  const missing = want.filter((edge) => !actual.includes(edge));
  const extra = actual.filter((edge) => !want.includes(edge));
  if (missing.length || extra.length) {
    throw new Error(`${id}\n missing: ${missing.join(", ")}\n extra: ${extra.join(", ")}`);
  }
}

expectEdges("nestor", [
  "down:yakiv>nestor",
  "couple:mariana-pylypivna+nestor",
  "down:mariana-pylypivna>makarii",
  "down:nestor>makarii",
  "couple:mariana-pylypivna+nestor",
  "down:mariana-pylypivna>hryhorii-nestorovych",
  "down:nestor>hryhorii-nestorovych",
  "down:mariana-pylypivna>stefan",
  "down:nestor>stefan",
]);

const nestor = highlightedEdgeIds("nestor", byId, childrenOf);
if ([...nestor].some((edge) => edge.includes("andrii-yakovych") || edge.includes("hypothesis") || edge.includes("tymofii"))) {
  throw new Error("Nestor highlight leaked into another family");
}

const vasyl = highlightedEdgeIds("vasyl", byId, childrenOf);
if (vasyl.has("down:hryhorii-klymovych>hanna-hryhorivna")) {
  throw new Error("Vasyl highlight included a sister drop");
}
if (!vasyl.has("down:hryhorii-klymovych>vasyl") || !vasyl.has("couple:hryhorii-klymovych+maryna-pylypivna")) {
  throw new Error("Vasyl highlight missed the parental family bar");
}
if (!vasyl.has("couple:lidiia+vasyl") || !vasyl.has("down:vasyl>mykola-vasylovych")) {
  throw new Error("Vasyl highlight missed spouse or descendant");
}

const makarii = relationLines(byId.get("makarii")!, "oleksandr", byId, childrenOf, (person) => person.givenName);
if (makarii[0] !== "Яків → Нестор → Макарій") {
  throw new Error(`Unexpected collateral line: ${makarii.join(" | ")}`);
}
if (makarii[1] !== "Яків → Андрій → Маркіян → Климент → Григорій → Василь → Микола → Олександр") {
  throw new Error(`Unexpected root line: ${makarii.join(" | ")}`);
}
const markiian = relationLines(byId.get("markiian")!, "oleksandr", byId, childrenOf, (person) => person.givenName);
if (markiian.length !== 1 || markiian[0] !== "Яків → Андрій → Маркіян → Климент → Григорій → Василь → Микола → Олександр") {
  throw new Error(`Unexpected ancestor line: ${markiian.join(" | ")}`);
}
if (makarii.some((line) => line.startsWith("Олександр"))) {
  throw new Error("Relation line still starts from Oleksandr");
}

console.log("highlight tests passed");
