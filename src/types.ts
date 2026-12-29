export type PersonStatus = "archive" | "family" | "hypothesis";

export interface DateFact {
  display: string;
  year?: number;
  place?: string;
  approx?: boolean;
  uncertain?: boolean;
  oldStyle?: string;
  newStyle?: string;
}

export interface Person {
  id: string;
  surname: string | null;
  givenName: string;
  patronymic: string | null;
  maidenName: string | null;
  marriedSurname: string | null;
  aliases: string[];
  sex: "m" | "f" | null;
  birth: DateFact | null;
  death: DateFact | null;
  places: string[];
  notes: string[];
  notesEn?: string[];
  role: string | null;
  generationLabel: string | null;
  status: PersonStatus;
  branch: "paternal" | "maternal" | "self";
  line: string;
  fatherId: string | null;
  motherId: string | null;
  parentLink: "hypothesis" | null;
  spouseIds: string[];
  sourceIds: string[];
  scanIds: string[];
  links: { label: string; href: string }[];
  living: boolean | null;
  highlight: boolean;
  displayName: string;
  searchText: string;
}

export interface Source {
  id: string;
  type: string;
  label: string;
  citation: string;
  href?: string;
}

export interface Scan {
  id: string;
  file: string;
  title: string;
  citation: string;
  kind: "archive" | "hypothesis" | "searched-not-found";
  personIds: string[];
}

export interface FamilyData {
  meta: {
    title: string;
    subtitle: string;
    updated: string;
    rootId: string;
    pdf: string;
    pdfLabel: string;
    datesNote: string;
    footerArchive: string;
    footerMaternal: string;
    chronicle: string[];
    peopleCount: number;
  };
  people: Person[];
  sources: Source[];
  scans: Scan[];
}

export interface LayoutNode {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}
