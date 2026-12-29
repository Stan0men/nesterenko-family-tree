import { hasCyrillic, transliterate } from "../src/translit.ts";

const cases: [string, string][] = [
  ["Нестеренко", "Nesterenko"],
  ["Олександр", "Oleksandr"],
  ["Миколайович", "Mykolaiovych"],
  ["Оніщенко", "Onishchenko"],
  ["Григорій", "Hryhorii"],
  ["Христина", "Khrystyna"],
  ["Щербак", "Shcherbak"],
  ["Йосип", "Yosyp"],
  ["Андрійович", "Andriiovych"],
  ["Яків", "Yakiv"],
  ["Марія", "Mariia"],
  ["Євгенія", "Yevheniia"],
  ["Юрій", "Yurii"],
  ["Їжакевич", "Yizhakevych"],
  ["Знам'янка", "Znamianka"],
  ["Корольов", "Korolov"],
  ["Жидівська Гребля", "Zhydivska Hreblia"],
  ["Полонне", "Polonne"],
  ["Калинове", "Kalynove"],
];

let failed = 0;
for (const [input, expected] of cases) {
  const actual = transliterate(input);
  if (actual !== expected) {
    console.error(`FAIL ${input}: expected ${expected}, got ${actual}`);
    failed += 1;
  }
}
if (hasCyrillic(transliterate("ЦДІАК ф. 127, с. Жидівська Гребля"))) {
  console.error("FAIL transliteration left Cyrillic");
  failed += 1;
}
if (failed) {
  console.error(`${failed} transliteration checks failed`);
  process.exit(1);
}
console.log(`transliteration ok: ${cases.length} cases`);
