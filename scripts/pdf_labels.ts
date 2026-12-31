import type { Lang } from "../src/i18n.ts";
import { transliterate } from "../src/translit.ts";
import type { Person } from "../src/types.ts";

const SHORT_UK: Record<string, string> = {
  "Прадід (4-те покоління по батькові)": "прадід · 4 пок. (бат.)",
  "Прабабуся (4-те покоління по батькові)": "прабабуся · 4 пок. (бат.)",
  "Прадід (4-те покоління по матері)": "прадід · 4 пок. (мат.)",
  "Прабабуся (4-те покоління по матері)": "прабабуся · 4 пок. (мат.)",
  "Прапрадід (5-те покоління по батькові)": "прапрадід · 5 пок. (бат.)",
  "Прапрабабуся (5-те покоління по батькові)": "прапрабабуся · 5 пок. (бат.)",
  "Прапрадід (5-те покоління по матері)": "прапрадід · 5 пок. (мат.)",
  "пра3дід (6-те покоління по батькові)": "пра3дід · 6 пок. (бат.)",
  "пра3бабуся (6-те покоління по батькові)": "пра3бабуся · 6 пок. (бат.)",
  "пра4дід (7-ме покоління по батькові)": "пра4дід · 7 пок. (бат.)",
  "пра4бабуся (7-ме покоління по батькові)": "пра4бабуся · 7 пок. (бат.)",
  "пра5дід (8-ме покоління по батькові)": "пра5дід · 8 пок. (бат.)",
  "Батько Ксенії, Горпини та матері Прядка": "батько Ксенії",
  "Гіпотетичний батько Олексія Прядка": "гіпот. батько Олексія",
  "Гіпотетичний батько Андрія Мельника": "гіпот. батько Андрія",
  "Гіпотетична мати Андрія Мельника": "гіпот. мати Андрія",
  "Сестра Ксенії, мати М. О. Прядка": "сестра Ксенії",
  "Син Тимофія Прядка (гіпотеза)": "син Тимофія",
  "Гіпотеза · V · СР 1913 р. (ДАЖО ф. 1, оп. 73, спр. 507, арк. 376–377)": "гіпотеза · 5 пок.",
  "Гіпотеза · V · СР 1913 р. (Петропавл. ц.)": "гіпотеза · 5 пок.",
  "Гіпотеза · V · СР 1913 р.": "гіпотеза · 5 пок.",
  "Гіпотеза · син Тимофія": "гіпотеза · син Тимофія",
  "Брат Андрія · СР 1842, 1859 (двір №215)": "брат Андрія",
  "Дружина Нестора · СР 1859": "дружина Нестора",
  "Син Нестора · СР 1859": "син Нестора",
};

const SHORT_EN: Record<string, string> = {
  "I · батько Святослава": "I · father of Sviatoslav",
  "I · головна особа": "I · main person",
  "I · двоюрідна сестра по батькові": "I · cousin, paternal",
  "I · двоюрідна сестра по матері": "I · cousin, maternal",
  "I · двоюрідний брат по батькові": "I · cousin, paternal",
  "I · дружина": "I · wife",
  "I · рідна сестра": "I · sister",
  "I · троюрідна сестра по матері": "I · second cousin, maternal",
  "I · троюрідний брат по матері": "I · second cousin, maternal",
  "II · батько": "II · father",
  "II · батько Катерини та Надії": "II · father of Kateryna and Nadiia",
  "II · двоюрідна сестра матері": "II · cousin of the mother",
  "II · двоюрідний брат матері": "II · cousin of the mother",
  "II · дядько по батькові": "II · paternal uncle",
  "II · мати": "II · mother",
  "II · тітка по батькові": "II · paternal aunt",
  "II · тітка по матері": "II · maternal aunt",
  "II · чоловік тітки по батькові": "II · husband of the paternal aunt",
  "III · бабуся по батькові": "III · paternal grandmother",
  "III · бабуся по матері": "III · maternal grandmother",
  "III · брат бабусі": "III · brother of the grandmother",
  "III · брат діда": "III · brother of the grandfather",
  "III · двоюрідний брат діда": "III · cousin of the grandfather",
  "III · дідусь по батькові": "III · paternal grandfather",
  "III · дідусь по матері": "III · maternal grandfather",
  "III · сестра бабусі": "III · sister of the grandmother",
  "III · сестра діда": "III · sister of the grandfather",
  "III · чоловік сестри діда": "III · husband of the grandfather's sister",
  "IV · гілка Прядків (через Мохначів)": "IV · Priadko branch",
  "IV · сестра Ксенії": "IV · sister of Kseniia",
  "V · брат Климента": "V · brother of Klyment",
  "V · дочка Михайла": "V · daughter of Mykhailo",
  "V · сестра Климента": "V · sister of Klyment",
  "VI · брат Маркіяна": "VI · brother of Markiian",
  "VI · дружина брата Маркіяна": "VI · wife of Markiian's brother",
  "VI · сестра Маркіяна": "VI · sister of Markiian",
  "Брат Андрія · СР 1842, 1859 (двір №215)": "brother of Andrii",
  "Дружина Нестора · СР 1859": "wife of Nestor",
  "Син Нестора · СР 1859": "son of Nestor",
  "Гіпотеза · V · СР 1913 р. (ДАЖО ф. 1, оп. 73, спр. 507, арк. 376–377)": "hypothesis · gen. 5",
  "Гіпотеза · V · СР 1913 р. (Петропавл. ц.)": "hypothesis · gen. 5",
  "Гіпотеза · V · СР 1913 р.": "hypothesis · gen. 5",
  "Гіпотеза · син Тимофія": "hypothesis · son of Tymofii",
  "Прабабуся (4-те покоління по батькові)": "great-grandmother · gen. 4 (pat.)",
  "Прабабуся (4-те покоління по матері)": "great-grandmother · gen. 4 (mat.)",
  "Прадід (4-те покоління по батькові)": "great-grandfather · gen. 4 (pat.)",
  "Прадід (4-те покоління по матері)": "great-grandfather · gen. 4 (mat.)",
  "Прапрабабуся (5-те покоління по батькові)": "2× great-grandmother · gen. 5 (pat.)",
  "Прапрадід (5-те покоління по батькові)": "2× great-grandfather · gen. 5 (pat.)",
  "Прапрадід (5-те покоління по матері)": "2× great-grandfather · gen. 5 (mat.)",
  "пра3бабуся (6-те покоління по батькові)": "3× great-grandmother · gen. 6 (pat.)",
  "пра3дід (6-те покоління по батькові)": "3× great-grandfather · gen. 6 (pat.)",
  "пра4бабуся (7-ме покоління по батькові)": "4× great-grandmother · gen. 7 (pat.)",
  "пра4дід (7-ме покоління по батькові)": "4× great-grandfather · gen. 7 (pat.)",
  "пра5дід (8-ме покоління по батькові)": "5× great-grandfather · gen. 8 (pat.)",
  "племінник": "nephew",
};

export function shortGenerationLabel(person: Person, lang: Lang): string {
  const raw = person.generationLabel || person.role || "";
  if (lang === "en") return SHORT_EN[raw] ?? transliterate(raw);
  return SHORT_UK[raw] ?? raw;
}

export function formalNameParts(person: Person, lang: Lang): { primary: string; secondary: string } {
  const given = person.id === "mariia-maryna" ? "Марія/Марина" : person.givenName;
  const patronymic =
    person.patronymic && !given.includes(person.patronymic) ? person.patronymic : "";
  const givenLine = [given, patronymic].filter(Boolean).join(" ");
  if (person.surname) {
    return {
      primary: lang === "en" ? transliterate(person.surname) : person.surname,
      secondary: lang === "en" ? transliterate(givenLine) : givenLine,
    };
  }
  return {
    primary: lang === "en" ? transliterate(givenLine) : givenLine,
    secondary: "",
  };
}

export function formalName(person: Person, lang: Lang): string {
  const parts = formalNameParts(person, lang);
  return [parts.primary, parts.secondary].filter(Boolean).join(" ");
}

export function maidenNote(person: Person, lang: Lang): string {
  if (!person.maidenName) return "";
  if (person.surname && person.maidenName === person.surname) return "";
  return lang === "en" ? `née ${transliterate(person.maidenName)}` : `дів. ${person.maidenName}`;
}
