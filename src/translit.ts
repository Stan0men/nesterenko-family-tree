/** Ukrainian national transliteration, KMU resolution No. 55 of 27 January 2010. */

const ALWAYS: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "h", ґ: "g", д: "d", е: "e", ж: "zh", з: "z",
  и: "y", і: "i", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r",
  с: "s", т: "t", у: "u", ф: "f", х: "kh", ц: "ts", ч: "ch", ш: "sh", щ: "shch",
  ь: "", "'": "", "’": "", "ʼ": "",
  // Russian letters that appear in quoted record spellings.
  ы: "y", э: "e", ъ: "", ё: "e",
};

const POSITIONAL: Record<string, { initial: string; mid: string }> = {
  є: { initial: "ye", mid: "ie" },
  ї: { initial: "yi", mid: "i" },
  й: { initial: "y", mid: "i" },
  ю: { initial: "yu", mid: "iu" },
  я: { initial: "ya", mid: "ia" },
};

function isLetter(char: string): boolean {
  return /\p{L}/u.test(char);
}

function isApostrophe(char: string): boolean {
  return char === "'" || char === "’" || char === "ʼ";
}

function applyCase(sample: string, latin: string): string {
  if (!latin) return "";
  if (sample === sample.toUpperCase() && sample !== sample.toLowerCase()) {
    return latin.charAt(0).toUpperCase() + latin.slice(1);
  }
  return latin;
}

export function transliterate(input: string): string {
  let out = "";
  for (let i = 0; i < input.length; i += 1) {
    const char = input[i];
    const lower = char.toLowerCase();
    const prev = i > 0 ? input[i - 1] : "";
    const initial = !prev || (!isLetter(prev) && !isApostrophe(prev));
    const positional = POSITIONAL[lower];
    if (positional) {
      out += applyCase(char, initial ? positional.initial : positional.mid);
      continue;
    }
    if (lower in ALWAYS) {
      out += applyCase(char, ALWAYS[lower]);
      continue;
    }
    out += char;
  }
  return out;
}

export function hasCyrillic(input: string): boolean {
  return /\p{Script=Cyrillic}/u.test(input);
}
