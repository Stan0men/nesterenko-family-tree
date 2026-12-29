import { transliterate } from "./translit";
import type { Lang } from "./i18n";
import type { Person, Scan, Source } from "./types";

const PLACE_EN: Record<string, string> = {
  "Гамарня (навпроти автошколи ДОСААФ)": "Hamarnia (opposite the DOSAAF driving school)",
  "Жидівська Гребля": "Zhydivska Hreblia",
  "Рокитнянщина / Таращанщина": "Rokytne area / Tarashcha area",
  "м. Борщів": "Borshchiv",
  "м. Полонне": "Polonne",
  "с. Веселий Кут, Таращанський р-н, Київська обл.": "Veselyi Kut, Tarashcha district, Kyiv oblast",
  "с. Жидівська Гребля": "Zhydivska Hreblia",
  "с. Коханівка, Липовецький р-н, Вінницька обл.": "Kokhanivka, Lypovets district, Vinnytsia oblast",
  "с. Потоки (біля Лісовичів)": "Potoky (near Lisovychi)",
  "с. Чапаєвка": "Chapaievka",
  "с. Чапаєвка (нині Калинове)": "Chapaievka (now Kalynove)",
  "с. Синява": "Syniava",
};

const DATE_EN: Record<string, string> = {
  "~1914 (за родиною) / ~1916–17 (за актом 1940)": "~1914 (family account) / ~1916–17 (1940 birth record)",
  "~1912 (за родиною) / ~1916–17 (за актом 1940)": "~1912 (family account) / ~1916–17 (1940 birth record)",
};

export function localizePlace(place: string, lang: Lang): string {
  if (lang !== "en") return place;
  return PLACE_EN[place] ?? transliterate(place);
}

export function localizeDate(display: string, lang: Lang): string {
  if (lang !== "en") return display;
  if (DATE_EN[display]) return DATE_EN[display];
  return transliterate(display.replaceAll("ст. ст.", "O.S.").replaceAll("н. ст.", "N.S."));
}

function givenName(person: Person): string {
  if (person.id === "mariia-maryna") return "Марія";
  return person.givenName;
}

export function personName(person: Person, lang: Lang): string {
  if (lang !== "en") {
    if (person.id === "mariia-maryna") return "Марія Андріївна";
    return person.displayName;
  }
  const surname = person.surname ? transliterate(person.surname) : "";
  const given = transliterate(givenName(person));
  const patronymic = person.patronymic ? transliterate(person.patronymic) : "";
  const maiden = person.maidenName && person.surname && person.maidenName !== person.surname
    ? ` (née ${transliterate(person.maidenName)})`
    : "";
  return `${[surname, given, patronymic].filter(Boolean).join(" ")}${maiden}`;
}

export function nameSubtitle(person: Person, lang: Lang): string {
  if (person.id === "mariia-maryna") {
    return lang === "en" ? "in another record — Maryna" : "в іншому записі — Марина";
  }
  if (person.id === "klyment") {
    return lang === "en" ? "short form — Klym" : "коротка форма — Клим";
  }
  if (person.id === "zina") {
    return lang === "en" ? "in the 1885 record — Zina" : "у записі 1885 р. — Зіна";
  }
  return "";
}

export function nameExplanation(person: Person, lang: Lang): string {
  if (person.id === "mariia-maryna") {
    return lang === "en"
      ? "The 1842 confession list writes her name as Mariia; the 1859 confession list writes Maryna Andriivna. Clerks often confused these names, and the exact form is unknown."
      : "У сповідному розписі 1842 р. її записано як Марію, а в сповідному розписі 1859 р. — як Марину Андріївну. Дяки часто плутали ці імена, точне ім’я невідоме.";
  }
  if (person.id === "klyment") {
    return lang === "en"
      ? "The 1875 birth record writes the name as Klyment. Klym is the short form of that name and is kept only so search can find him."
      : "У метричному записі про народження 1875 р. ім’я записане як Климент. Клим — коротка форма цього імені; її залишено лише для пошуку.";
  }
  if (person.id === "zina") {
    return lang === "en"
      ? "The 1885 birth record writes the name as Zina. The fuller form Zinoviia is the display name; Zina is kept so search can find her."
      : "У метричному записі про народження 1885 р. ім’я записане як Зіна. Повна форма Зіновія — основне написання; Зіна залишена для пошуку.";
  }
  return "";
}

export function personNotes(person: Person, lang: Lang): string[] {
  if (lang === "en") return person.notesEn ?? person.notes.map((note) => transliterate(note));
  return person.notes;
}

const CITATION_EN: Record<string, string> = {
  "Родинні дані — від Наталії Миколаївни Нестеренко (дів. Мельник), родичів і самого Олександра.": "Family information from Nataliia Mykolaivna Nesterenko (née Melnyk), relatives, and Oleksandr himself.",
  "слова Олександра, 29.12.2026": "Oleksandr's account, 29.12.2026",
  "ЦДІАК ф. 127, оп. 1015, спр. 636, сповідний розпис 1842 р., с. Жидівська Гребля, двір №180, арк. 395.": "TsDIAK (Central State Historical Archives of Ukraine, Kyiv), fond 127, opys 1015, sprava 636, 1842 confession list, village of Zhydivska Hreblia, household No. 180, folio 395.",
  "ЦДІАК ф. 127, оп. 1015, спр. 960, сповідний розпис 1859 р., двори №215–216.": "TsDIAK (Central State Historical Archives of Ukraine, Kyiv), fond 127, opys 1015, sprava 960, 1859 confession list, households No. 215–216.",
  "ЦДІАК ф. 127, оп. 1078, спр. 597 (1875–76), с. Жидівська Гребля.": "TsDIAK (Central State Historical Archives of Ukraine, Kyiv), fond 127, opys 1078, sprava 597 (1875–76), village of Zhydivska Hreblia.",
  "ЦДІАК ф. 127, оп. 1078, спр. 2833 (1885), с. Жидівська Гребля.": "TsDIAK (Central State Historical Archives of Ukraine, Kyiv), fond 127, opys 1078, sprava 2833 (1885), village of Zhydivska Hreblia.",
  "ЦДІАК ф. 127, оп. 1078, спр. 3080, запис №8, 1910 р., с. Жидівська Гребля.": "TsDIAK (Central State Historical Archives of Ukraine, Kyiv), fond 127, opys 1078, sprava 3080, record No. 8, 1910, village of Zhydivska Hreblia.",
  "ДАЖО ф. 1, оп. 73, спр. 507, м. Полонне, Петропавлівська церква, сповідний розпис 1913 р.": "DAZhO (State Archives of Zhytomyr Oblast), fond 1, opys 73, sprava 507, Polonne, Peter and Paul church, 1913 confession list.",
  "Покажчик Покровської парафії, арк. 590 — Мохначів не знайдено (лише контекст пошуку).": "Pokrovska parish index, folio 590 — the Mokhnach family was not found (search context only).",
  "Енциклопедія Сучасної України: Прядко Микола Олексійович.": "Encyclopedia of Modern Ukraine: Priadko Mykola Oleksiiovych.",
  "ЦДІАК ф.127 оп.1015 спр.636, арк. 395, двір №180, с. Жидівська Гребля. Яків Нестеренко (~1782), сини Андрій Якович (~1814) і Нестор Якович та їхні родини.": "TsDIAK fond 127, opys 1015, sprava 636, folio 395, household No. 180, Zhydivska Hreblia. Yakiv Nesterenko (~1782), sons Andrii Yakovych (~1814) and Nestor Yakovych, and their families.",
  "ЦДІАК ф.127 оп.1015 спр.960, двори №215–216. Родина Андрія Яковича: Маркіян (~1840) і брати та сестри.": "TsDIAK fond 127, opys 1015, sprava 960, households No. 215–216. Family of Andrii Yakovych: Markiian (~1840) and brothers and sisters.",
  "ЦДІАК ф.127 оп.1015 спр.960. Той самий Андрій Якович; ім’я по батькові в писаря — описка «Ивановъ».": "TsDIAK fond 127, opys 1015, sprava 960. The same Andrii Yakovych; the clerk wrote the patronymic by mistake as Ivanov.",
  "ЦДІАК, спр. 597, арк. 167, запис №9. Народження Климента Маркіяновича, 24.01.1875 ст. ст.": "TsDIAK, sprava 597, folio 167, record No. 9. Birth of Klyment Markiianovych, 24.01.1875 O.S.",
  "ЦДІАК, спр. 597, арк. 224. Народження Сили Маркіяновича, 1876 р.": "TsDIAK, sprava 597, folio 224. Birth of Syla Markiianovych, 1876.",
  "ЦДІАК, спр. 2833, арк. 128. Народження Зіновії Маркіянівни, 1885 р.": "TsDIAK, sprava 2833, folio 128. Birth of Zinoviia Markiianivna, 1885.",
  "ЦДІАК ф.127 оп.1078 спр.3080, запис №8. Батьки: Климент Маркіянович та Агрипина Федорівна.": "TsDIAK fond 127, opys 1078, sprava 3080, record No. 8. Parents: Klyment Markiianovych and Ahrypyna Fedorivna.",
  "ДАЖО ф.1 оп.73 спр.507, Петропавлівська парафія, арк. 376–377, двір №160. Родина Мельників: Григорій Осипович(?) та Акилина, син Андрій, 18 р. Гіпотеза щодо прадіда Андрія Мельника.": "DAZhO fond 1, opys 73, sprava 507, Peter and Paul parish, folios 376–377, household No. 160. Melnyk family: Hryhorii Osypovych(?) and Akylina, son Andrii, age 18. Hypothesis about great-grandfather Andrii Melnyk.",
  "ДАЖО ф.1 оп.73 спр.507, арк. 377. Продовження двору Мельників №160.": "DAZhO fond 1, opys 73, sprava 507, folio 377. Continuation of Melnyk household No. 160.",
  "ДАЖО ф.1 оп.73 спр.507, арк. 360, двір №73. Родина Прядків: Тимофій Романович, син Олексій, 24 р. Гіпотеза щодо батька Миколи Олексійовича Прядка.": "DAZhO fond 1, opys 73, sprava 507, folio 360, household No. 73. Priadko family: Tymofii Romanovych, son Oleksii, age 24. Hypothesis about the father of Mykola Oleksiiovych Priadko.",
  "ДАЖО ф.1 оп.73 спр.507, арк. 354. Двори Мохначів. Контекст пошуку: Ксенію та Горпину тут не знайдено.": "DAZhO fond 1, opys 73, sprava 507, folio 354. Mokhnach households. Search context: Kseniia and Horpyna were not found here.",
  "ДАЖО ф.1 оп.73 спр.507, арк. 357. Двори Мохначів. Контекст пошуку: Ксенію та Горпину тут не знайдено.": "DAZhO fond 1, opys 73, sprava 507, folio 357. Mokhnach households. Search context: Kseniia and Horpyna were not found here.",
  "ДАЖО ф.1 оп.73 спр.507, арк. 358. Двори Мохначів. Контекст пошуку: Ксенію та Горпину тут не знайдено.": "DAZhO fond 1, opys 73, sprava 507, folio 358. Mokhnach households. Search context: Kseniia and Horpyna were not found here.",
  "Покажчик Покровської парафії, арк. 590. Мохначів немає. Лише контекст пошуку.": "Pokrovska parish index, folio 590. No Mokhnach family. Search context only.",
  "ДАКО, ф. Р-5634, оп. 1, спр. 2915 (акти про народження, с. Чапаєвка Таращанського р-ну, 1940), арк. 263–263 зв., запис № 32 від 26.03.1940.": "DAKO (State Archives of Kyiv Oblast), fond R-5634, opys 1, sprava 2915 (birth records, village of Chapaievka, Tarashcha district, 1940), folios 263–263 verso, record No. 32 of 26.03.1940.",
  "ДАКО ф. 384, оп. 5, спр. 341–344, перепис 1897 р., с. Синява. Гіпотеза щодо походження прізвища Сатиренко; зв’язок не доведений.": "DAKO (State Archives of Kyiv Oblast), fond 384, opys 5, sprava 341–344, 1897 census, village of Syniava. Hypothesis about the origin of the Satyrenko surname; the link is unproven.",
  "ДАКО, ф. Р-5634, оп. 1, спр. 2915, арк. 263, запис № 32 від 26.03.1940. Микола Сатиренко, нар. 20.03.1940, с. Чапаєвка. Батько Сатиренко Терешко Сафронович, 23 р.; мати Сатиренко Санька Кононівна, 23 р.": "DAKO fond R-5634, opys 1, sprava 2915, folio 263, record No. 32 of 26.03.1940. Mykola Satyrenko, born 20.03.1940, village of Chapaievka. Father Satyrenko Tereshko Safronovych, age 23; mother Satyrenko Sanka Kononivna, age 23.",
  "ДАКО, ф. Р-5634, оп. 1, спр. 2915, арк. 263 зв. Підпис батька: Сатиренко Терешко Сафронович, с. Чапаєвка.": "DAKO fond R-5634, opys 1, sprava 2915, folio 263 verso. Father's signature: Satyrenko Tereshko Safronovych, village of Chapaievka.",
  "Народження Миколи Терентійовича Сатиренка, 1940 р.": "Birth of Mykola Terentiiovych Satyrenko, 1940",
  "Зворот запису про народження Миколи Сатиренка, 1940 р.": "Back of the 1940 birth record of Mykola Satyrenko",
  "ЗАГС 1940, Чапаєвка": "Civil registry 1940, Chapaievka",
  "Перепис 1897, Синява": "1897 census, Syniava",
};

export function localizeCitation(text: string, lang: Lang): string {
  if (lang === "en" && CITATION_EN[text]) return CITATION_EN[text];
  if (lang !== "en") return text;
  const replaced = text
    .replaceAll("ЦДІАК", "TsDIAK (Central State Historical Archives of Ukraine, Kyiv)")
    .replaceAll("ДАЖО", "DAZhO (State Archives of Zhytomyr Oblast)")
    .replaceAll("ДАКО", "DAKO (State Archives of Kyiv Oblast)")
    .replaceAll("ЕСУ", "Encyclopedia of Modern Ukraine")
    .replaceAll("Енциклопедія Сучасної України", "Encyclopedia of Modern Ukraine")
    .replaceAll("сповідний розпис", "confession list")
    .replaceAll("Сповідний розпис", "Confession list")
    .replaceAll("запис", "record")
    .replaceAll("двір", "household")
    .replaceAll("двори", "households")
    .replaceAll("арк.", "folio")
    .replaceAll("спр.", "sprava")
    .replaceAll("оп.", "opys")
    .replaceAll("ф.", "fond")
    .replaceAll("ст. ст.", "O.S.")
    .replaceAll("н. ст.", "N.S.")
    .replaceAll("нині", "now")
    .replaceAll("м.", "")
    .replaceAll("с.", "");
  return transliterate(replaced).replace(/\s+/g, " ").trim();
}

export function sourceLabel(source: Source, lang: Lang): string {
  if (lang !== "en") return source.label;
  if (source.type === "family") return "Family account";
  return localizeCitation(source.label, lang);
}

export function scanTitle(scan: Scan, lang: Lang): string {
  if (lang !== "en") return scan.title;
  return localizeCitation(scan.title, lang);
}

export function searchHaystack(person: Person): string {
  const latin = [
    person.surname,
    person.givenName,
    person.patronymic,
    person.maidenName,
    person.marriedSurname,
    person.displayName,
    ...(person.aliases ?? []),
  ]
    .filter(Boolean)
    .map((part) => transliterate(String(part)))
    .join(" ");
  return `${person.searchText} ${latin}`.toLowerCase();
}
