// Default store-aisle assignment (AC-33) with per-household overrides (AC-34).

export const AISLE_ORDER = ["produce", "meat", "dairy", "bakery", "pantry", "frozen", "other"] as const;
export type Aisle = (typeof AISLE_ORDER)[number];

export function isAisle(value: string): value is Aisle {
  return (AISLE_ORDER as readonly string[]).includes(value);
}

/** i18n key for an aisle's Danish label */
export const AISLE_LABEL_KEY = {
  produce: "aisle.produce",
  dairy: "aisle.dairy",
  meat: "aisle.meat",
  bakery: "aisle.bakery",
  pantry: "aisle.pantry",
  frozen: "aisle.frozen",
  other: "aisle.other",
} as const;

// Exact item keys (lemmatised, see item-key.ts).
const EXACT: Record<string, Aisle> = {};
function add(aisle: Aisle, words: string[]) {
  for (const w of words) EXACT[w] = aisle;
}
add("produce", [
  "æble", "abrikos", "agurk", "ananas", "appelsin", "asparges", "aubergine", "avocado", "banan", "basilikum",
  "blomkål", "bladselleri", "broccoli", "champignon", "chili", "citron", "courgette", "dild", "fennikel",
  "grønkål", "gulerod", "hvidkål", "hvidløg", "ingefær", "kartoffel", "koriander", "lime", "limefrugt", "mango",
  "melon", "mynte", "pastinak", "peberfrugt", "persille", "persillerod", "porre", "purløg", "pære", "radise",
  "rosenkål", "rosmarin", "rucola", "rødbede", "rødkål", "salat", "selleri", "spidskål", "spinat", "squash",
  "svamp", "timian", "tomat", "cherrytomat", "løg", "rødløg", "forårsløg", "skalotteløg", "frisk timian",
  "frisk basilikum", "frisk persille", "jordbær", "hindbær", "blåbær", "drue", "kiwi", "majs", "oregano",
]);
add("meat", [
  "kylling", "kyllingebryst", "kyllingefilet", "kyllingelår", "pølse", "medister", "bøf", "kotelet", "laks",
  "torsk", "rødspætte", "reje", "musling", "bacon", "skinke", "mørbrad", "culotte", "fiskefars", "frikadellefars",
  "hakket svinekød", "hakket oksekød", "hakket kalvekød", "hakket kalv og flæsk", "hakket kyllingekød",
  "makrel", "sild", "tun",
]);
add("dairy", [
  "æg", "ost", "parmesan", "mozzarella", "feta", "pizzaost", "flødeost", "yoghurt", "skyr", "creme fraiche",
  "smør", "mælk", "fløde", "piskefløde", "madlavningsfløde", "kærnemælk", "letmælk", "sødmælk", "revet ost",
]);
add("bakery", ["rugbrød", "franskbrød", "baguette", "pitabrød", "tortilla", "burgerbolle", "bolle", "rundstykke"]);
add("pantry", [
  "hvedemel", "mel", "ris", "risottoris", "pasta", "spaghetti", "lasagneplade", "nudel", "couscous", "bulgur",
  "linse", "kikært", "hakkede tomat", "hakket tomat", "flåede tomat", "tomatpuré", "bouillon", "bouillonterning",
  "kokosmælk", "olie", "olivenolie", "rapsolie", "eddike", "sennep", "ketchup", "mayonnaise", "remoulade",
  "kapers", "sukker", "rørsukker", "honning", "sirup", "gær", "bagepulver", "salt", "peber", "karry", "paprika",
  "spidskommen", "kanel", "muskat", "laurbærblad", "oregano tørret", "mandel", "nød", "valnød", "hasselnød",
  "rosin", "syltede agurk", "pizzadej", "butterdej", "oliven",
]);
add("frozen", ["frosne ærter", "frossen spinat", "is", "frosne bær"]);

// Suffix/word heuristics for compound Danish words not in the list.
const SUFFIX_RULES: [RegExp, Aisle][] = [
  [/^(frosne|frossen|frost)\b/, "frozen"],
  [/(kød|fars|filet|bryst|lår|fisk|laks|rejer?|bacon|pølse)$/, "meat"],
  [/(ost|mælk|fløde|yoghurt|smør)$/, "dairy"],
  [/(brød|boller?)$/, "bakery"],
  [/(mel|ris|pasta|olie|eddike|sukker|krydderi|bouillon|tomat|bønne|plade)$/, "pantry"],
  [/(løg|kål|salat|bær|frugt|rod|urt)$/, "produce"],
];

export function defaultAisle(key: string): Aisle {
  if (EXACT[key]) return EXACT[key];
  const lastWord = key.split(" ").at(-1) ?? key;
  if (EXACT[lastWord]) return EXACT[lastWord];
  for (const [re, aisle] of SUFFIX_RULES) if (re.test(key)) return aisle;
  return "other";
}

export function resolveAisle(key: string, overrides: ReadonlyMap<string, string>): Aisle {
  const o = overrides.get(key);
  if (o && isAisle(o)) return o;
  return defaultAisle(key);
}
