// Name normalisation for combining grocery lines (AC-28, plan §4.4).
// Conservative on purpose: unknown words are never stripped, so the safe
// failure is two separate lines rather than a wrong merge.

const IRREGULAR: Record<string, string> = {
  gulerødder: "gulerod",
  kartofler: "kartoffel",
  tomater: "tomat",
  cherrytomater: "cherrytomat",
  æg: "æg",
  løg: "løg",
  rødløg: "rødløg",
  forårsløg: "forårsløg",
  skalotteløg: "skalotteløg",
  hvidløg: "hvidløg",
  porrer: "porre",
  bønner: "bønne",
  ærter: "ært",
  nødder: "nød",
  hasselnødder: "hasselnød",
  valnødder: "valnød",
  rødder: "rod",
  persillerødder: "persillerod",
  jordskokker: "jordskok",
  agurker: "agurk",
  rejer: "reje",
  muslinger: "musling",
  blåbær: "blåbær",
  jordbær: "jordbær",
  hindbær: "hindbær",
  krydderurter: "krydderurt",
  kyllingelår: "kyllingelår",
  kyllingebryster: "kyllingebryst",
  bananer: "banan",
  pærer: "pære",
  appelsiner: "appelsin",
  oliven: "oliven",
};

// Singular forms we know; regular plural suffixes are only stripped when the
// result is in this set.
const LEXICON = new Set<string>([
  "æble", "abrikos", "agurk", "ananas", "appelsin", "artiskok", "asparges", "aubergine", "avocado",
  "banan", "basilikum", "blomkål", "bladselleri", "broccoli", "bønne", "champignon", "chili", "chilipeber",
  "citron", "courgette", "dild", "estragon", "fennikel", "figen", "grape", "grønkål", "gulerod", "hvidkål",
  "hvidløg", "ingefær", "jordskok", "kartoffel", "kirsebær", "kiwi", "koriander", "kål", "lime", "limefrugt",
  "mango", "majs", "majroe", "melon", "mynte", "nektarin", "oregano", "pastinak", "peberfrugt", "peberrod",
  "persille", "persillerod", "porre", "purløg", "pære", "radise", "rosenkål", "rosmarin", "rucola", "rødbede",
  "rødkål", "salat", "selleri", "spidskål", "spinat", "squash", "svamp", "timian", "tomat", "cherrytomat",
  "ært", "blomme", "fersken", "drue", "jordbær", "hindbær", "blåbær", "skalotteløg", "forårsløg", "rødløg",
  "kylling", "kyllingebryst", "kyllingefilet", "kyllingelår", "frikadelle", "fiskefrikadelle", "pølse",
  "medister", "bøf", "kotelet", "laks", "torsk", "rødspætte", "reje", "musling", "tun", "sild", "makrel",
  "bacon", "skinke", "hamburgerryg", "rullepølse", "mørbrad", "culotte", "frikadellefars", "fiskefars",
  "æg", "ost", "parmesan", "mozzarella", "feta", "pizzaost", "flødeost", "rygeost", "yoghurt", "skyr",
  "creme fraiche", "smør", "mælk", "fløde", "kærnemælk",
  "boller", "bolle", "rundstykke", "tortilla", "pitabrød", "rugbrød", "franskbrød", "baguette", "burgerbolle",
  "lasagneplade", "pastaplade", "nudel", "spaghetti", "ris", "risottoris", "couscous", "bulgur", "linse",
  "kikært", "kidneybønne", "hakket tomat", "flået tomat", "tomatpuré", "bouillonterning", "terning",
  "kokosmælk", "olie", "olivenolie", "eddike", "sennep", "ketchup", "mayonnaise", "remoulade", "kapers",
  "nød", "mandel", "hasselnød", "valnød", "rosin", "sukker", "rørsukker", "honning", "sirup", "mel", "hvedemel",
  "gær", "bagepulver", "salt", "peber", "karry", "paprika", "spidskommen", "kanel", "muskat", "laurbærblad",
  "krydderurt", "chips", "tortillachip", "pizzadej", "butterdej",
]);

const SUFFIXES = ["er", "e", "r"];

function lemmaWord(word: string): string {
  if (IRREGULAR[word]) return IRREGULAR[word];
  if (LEXICON.has(word)) return word;
  for (const suffix of SUFFIXES) {
    if (word.length > suffix.length + 2 && word.endsWith(suffix)) {
      const stem = word.slice(0, -suffix.length);
      if (LEXICON.has(stem)) return stem;
    }
  }
  return word;
}

export function itemKey(name: string): string {
  const words = name.trim().toLowerCase().replace(/\s+/g, " ").split(" ").filter(Boolean);
  if (words.length === 0) return "";
  const last = words.length - 1;
  words[last] = lemmaWord(words[last]);
  return words.join(" ");
}
