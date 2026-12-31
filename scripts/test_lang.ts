import { resolveLang } from "../src/i18n.ts";

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

assert(resolveLang({ search: "?lang=en", saved: "uk", languages: ["uk-UA"] }) === "en", "URL en overrides saved Ukrainian");
assert(resolveLang({ search: "?lang=uk", saved: "en", languages: ["en-US"] }) === "uk", "URL uk overrides saved English");
assert(resolveLang({ search: "?lang=fr", saved: "en", languages: ["uk"] }) === "en", "Unknown URL lang falls back to saved choice");
assert(resolveLang({ search: "", saved: "en", languages: ["uk-UA"] }) === "en", "Saved English wins over browser Ukrainian");
assert(resolveLang({ search: "", saved: null, languages: ["uk-UA", "en"] }) === "uk", "Browser Ukrainian opens Ukrainian");
assert(resolveLang({ search: "", saved: null, languages: ["ru-RU"] }) === "uk", "Browser Russian opens Ukrainian");
assert(resolveLang({ search: "", saved: null, languages: ["en-US", "de"] }) === "en", "Other browser languages open English");
assert(resolveLang({ search: "", saved: "nope", languages: ["pl"] }) === "en", "Invalid saved value is ignored");

console.log("lang tests passed");
