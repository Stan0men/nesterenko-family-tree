export type Lang = "uk" | "en";

export const LANG_KEY = "nesterenko-lang";

export function isLang(value: string | null | undefined): value is Lang {
  return value === "uk" || value === "en";
}

function prefersUkrainian(languages: readonly string[]): boolean {
  return languages.some((item) => {
    const code = item.toLowerCase();
    return code === "uk" || code.startsWith("uk-") || code === "ru" || code.startsWith("ru-");
  });
}

export function resolveLang(input: {
  search?: string;
  saved?: string | null;
  languages?: readonly string[];
}): Lang {
  const params = new URLSearchParams(input.search ?? "");
  const fromUrl = params.get("lang");
  if (isLang(fromUrl)) return fromUrl;
  if (isLang(input.saved)) return input.saved;
  return prefersUkrainian(input.languages ?? []) ? "uk" : "en";
}

export function readLang(): Lang {
  return resolveLang({
    search: typeof location === "undefined" ? "" : location.search,
    saved: typeof localStorage === "undefined" ? null : localStorage.getItem(LANG_KEY),
    languages: typeof navigator === "undefined" ? [] : navigator.languages?.length ? navigator.languages : [navigator.language],
  });
}

const STRINGS = {
  uk: {
    eyebrow: "Родовід",
    siteTitle: "Родовідне дерево Олександра Миколайовича Нестеренка",
    shortTitle: "Родовід Нестеренків",
    pageTitle: "Родовід Нестеренків",
    metaDescription: "Інтерактивне родовідне дерево Олександра Миколайовича Нестеренка: архівні записи, родинні розповіді та гіпотези.",
    languageSwitch: "Language / Мова",
    moreMenu: "Меню",
    legendButton: "ⓘ Легенда",
    datesNote: "Дати до 1918 р.: ст. ст. / н. ст.",
    search: "Пошук за ім’ям",
    searchPlaceholder: "Знайти людину…",
    downloadPdf: "Завантажити PDF",
    legend: "Легенда",
    confirmed: "Підтверджено архівом",
    family: "Родинна розповідь",
    hypothesis: "Гіпотеза",
    collateral: "Бічна гілка / рідні",
    chronicle: "Хроніка",
    people: "Люди",
    close: "Закрити",
    born: "Народження",
    died: "Смерть",
    places: "Місця",
    notes: "Примітки",
    sources: "Джерела",
    scans: "Скани-джерела",
    searchedScans: "Де шукали, але не знайшли",
    parents: "Батьки",
    spouses: "Подружжя",
    children: "Діти",
    father: "Батько",
    mother: "Мати",
    unknown: "немає в джерелі",
    familyAccount: "family account",
    searchedNotFound: "шукали, ще не знайдено",
    hypothesisLink: "зв’язок-гіпотеза",
    zoomIn: "Наблизити",
    zoomOut: "Віддалити",
    fit: "Показати все дерево",
    reset: "Показати все дерево",
    fullscreen: "На весь екран",
    exitFullscreen: "Вийти з повного екрана",
    hint: "Перетягніть дерево · колесо або щипок — масштаб · клік — картка людини",
    noResults: "Нікого не знайдено",
    maiden: "Дівоче прізвище",
    married: "Прізвище у шлюбі",
    openScan: "Відкрити скан",
    paternal: "Батьківська гілка",
    maternal: "Материнська гілка",
    paternalLine: "Батькова лінія (Нестеренки)",
    maternalLine: "Материна лінія (Мельники)",
    paternalShort: "Батькова",
    maternalShort: "Материна",
    paternalHalf: "Батькова лінія",
    maternalHalf: "Материна лінія",
    expandAll: "Розгорнути все",
    collapseAll: "Згорнути все",
    andWife: "та дружина",
    andHusband: "та чоловік",
    generationShort: "пок.",
    sonOf: "Син",
    daughterOf: "Донька",
    husbandLabel: "Чоловік",
    wifeLabel: "Дружина",
    treeMode: "Дерево",
    listMode: "Список",
    familyOnly: "Дані лише з родинної розповіді. Архівного скана для цієї людини немає.",
    sourceBadgeArchive: "архів",
    sourceBadgeFamily: "родинна розповідь",
    sourceBadgeHypothesis: "гіпотеза",
    sharedScan: "На цьому скані також",
    noOnlineLink: "Окремого онлайн-переглядача для цього запису в джерелах немає. Нижче — скан, з якого взято дані.",
    walkParents: "Батьки",
    walkChildren: "Діти",
    tapForDetails: "Натисніть, щоб відкрити",
  },
  en: {
    eyebrow: "Family tree",
    siteTitle: "Family tree of Oleksandr Mykolaiovych Nesterenko",
    shortTitle: "Nesterenko family tree",
    pageTitle: "Nesterenko family tree",
    metaDescription: "Interactive family tree of Oleksandr Mykolaiovych Nesterenko: archive records, family accounts, and hypotheses.",
    languageSwitch: "Language / Мова",
    moreMenu: "Menu",
    legendButton: "ⓘ Legend",
    datesNote: "Dates before 1918: O.S. / N.S.",
    search: "Search by name",
    searchPlaceholder: "Find a person…",
    downloadPdf: "Download PDF",
    legend: "Legend",
    confirmed: "Confirmed in archives",
    family: "Family account",
    hypothesis: "Hypothesis",
    collateral: "Collateral / relatives",
    chronicle: "Chronicle",
    people: "People",
    close: "Close",
    born: "Birth",
    died: "Death",
    places: "Places",
    notes: "Notes",
    sources: "Sources",
    scans: "Source scans",
    searchedScans: "Where we searched and did not find them",
    parents: "Parents",
    spouses: "Spouse",
    children: "Children",
    father: "Father",
    mother: "Mother",
    unknown: "not in the source",
    familyAccount: "family account",
    searchedNotFound: "searched, not found yet",
    hypothesisLink: "hypothesis link",
    zoomIn: "Zoom in",
    zoomOut: "Zoom out",
    fit: "Fit the whole tree",
    reset: "Fit the whole tree",
    fullscreen: "Full screen",
    exitFullscreen: "Exit full screen",
    hint: "Drag the tree · wheel or pinch to zoom · click a person for details",
    noResults: "No matches",
    maiden: "Maiden name",
    married: "Married surname",
    openScan: "Open scan",
    paternal: "Paternal branch",
    maternal: "Maternal branch",
    paternalLine: "Paternal line (Nesterenko)",
    maternalLine: "Maternal line (Melnyk)",
    paternalShort: "Paternal",
    maternalShort: "Maternal",
    paternalHalf: "Paternal line",
    maternalHalf: "Maternal line",
    expandAll: "Expand all",
    collapseAll: "Collapse all",
    andWife: "and wife",
    andHusband: "and husband",
    generationShort: "gen.",
    sonOf: "Son of",
    daughterOf: "Daughter of",
    husbandLabel: "Husband",
    wifeLabel: "Wife",
    treeMode: "Tree",
    listMode: "List",
    familyOnly: "Family account only. There is no archive scan for this person.",
    sourceBadgeArchive: "archive",
    sourceBadgeFamily: "family account",
    sourceBadgeHypothesis: "hypothesis",
    sharedScan: "This scan also shows",
    noOnlineLink: "No online viewer for this record is listed in the sources. The scan below is the copy used.",
    walkParents: "Parents",
    walkChildren: "Children",
    tapForDetails: "Tap to open",
  },
} as const;

export type Strings = { [K in keyof (typeof STRINGS)["uk"]]: string };

export function t(lang: Lang): Strings {
  return STRINGS[lang];
}
