// Bouwt pakket 1 ("Meu Vocabulário 1 – Palavras essenciais") uit:
//  - de 300 bestaande woorden (src/data/words.ts; ids blijven behouden)
//  - 701 nieuwe woorden (content/vocab1/<thema>.txt)
// Valideert streng en schrijft src/data/vocab/pack1.ts. Faalt bij elke afwijking.
// Draait automatisch vóór `npm run dev` en `npm run build`.
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const THEMES = [
  ["dagelijks", "Dagelijks leven en basiswoorden", "Vida diária", "🌞", 100],
  ["familie", "Familie en relaties", "Família", "👨‍👩‍👧‍👦", 60],
  ["huis", "Huis en wonen", "Casa", "🏠", 60],
  ["eten", "Eten en drinken", "Comida e bebida", "🍽️", 80],
  ["reizen", "Reizen en vervoer", "Viagem e transporte", "✈️", 80],
  ["werk", "Werk en studie", "Trabalho e estudo", "💼", 70],
  ["lichaam", "Lichaam en gezondheid", "Corpo e saúde", "🩺", 60],
  ["sport", "Sport en vrije tijd", "Esporte e lazer", "⚽", 50],
  ["emoties", "Emoties en karakter", "Emoções e personalidade", "😊", 60],
  ["stad", "Stad, winkels en diensten", "Cidade e serviços", "🏙️", 70],
  ["natuur", "Natuur en weer", "Natureza e clima", "🌴", 40],
  ["bijvoeglijk", "Bijvoeglijke naamwoorden", "Adjetivos", "✨", 80],
  ["werkwoorden", "Werkwoorden", "Verbos", "⚡", 100],
  ["bijwoorden", "Bijwoorden en verbindingswoorden", "Advérbios e conectivos", "🔗", 50],
  ["voorzetsels", "Voorzetsels en vaste uitdrukkingen", "Preposições e expressões", "💬", 40],
];
const OLD_CAT_TO_THEME = {
  personen: "dagelijks", dagen: "dagelijks", maanden: "dagelijks", kleuren: "dagelijks", cijfers: "dagelijks",
  familie: "familie", huis: "huis", eten: "eten", drinken: "eten", vervoer: "reizen",
  werk: "werk", school: "werk", lichaam: "lichaam", stad: "stad", kleding: "stad",
  natuur: "natuur", werkwoorden: "werkwoorden", bijvoeglijk: "bijvoeglijk",
};
const errors = [], warnings = [];
const err = (m) => errors.push(m);

// ---------- bestaande woorden ----------
const src = fs.readFileSync(path.join(root, "src/data/words.ts"), "utf8");
const re = /id: "(w-\d+)",\s*source: "([^"]*)",\s*target: "([^"]*)",[\s\S]*?categoryId: "([^"]*)",[\s\S]*?exampleSource: "([^"]*)",\s*exampleTarget: "([^"]*)"/g;
const NF_EXC = new Set(["mãe", "mão", "pele", "noite", "chave", "flor", "parede", "árvore", "nuvem", "costas", "moto", "ponte", "cidade", "universidade", "sobremesa", "areia", "sala de aula", "passagem"]);
const NM_EXC = new Set(["sofá", "e-mail", "metrô", "bebê", "short", "chapéu", "óculos", "ônibus", "dia"]);
const ADV_OLD = new Set(["hoje", "amanhã", "ontem"]);
const A0_VERBS = new Set(["ser", "estar", "ter", "ir", "fazer", "falar", "comer", "beber", "querer", "poder", "gostar"]);
const OLD_IRR = {
  ser: { pres: "sou/é/somos/são", pret: "fui/foi/fomos/foram" },
  estar: { pres: "estou/está/estamos/estão", pret: "estive/esteve/estivemos/estiveram" },
  ter: { pres: "tenho/tem/temos/têm", pret: "tive/teve/tivemos/tiveram" },
  ir: { pres: "vou/vai/vamos/vão", pret: "fui/foi/fomos/foram" },
  fazer: { pres: "faço/faz/fazemos/fazem", pret: "fiz/fez/fizemos/fizeram" },
  dormir: { pres: "durmo/dorme/dormimos/dormem" },
  querer: { pres: "quero/quer/queremos/querem", pret: "quis/quis/quisemos/quiseram" },
  poder: { pres: "posso/pode/podemos/podem", pret: "pude/pôde/pudemos/puderam" },
  saber: { pres: "sei/sabe/sabemos/sabem", pret: "soube/soube/soubemos/souberam" },
  ver: { pres: "vejo/vê/vemos/veem", pret: "vi/viu/vimos/viram" },
  ouvir: { pres: "ouço/ouve/ouvimos/ouvem" },
  ler: { pres: "leio/lê/lemos/leem", pret: "li/leu/lemos/leram" },
  sair: { pres: "saio/sai/saímos/saem", pret: "saí/saiu/saímos/saíram" },
};
const OLD_PREP = { gostar: "de", morar: "em", pensar: "em", entrar: "em", viajar: "para", esperar: "por" };
const A0_CATS = new Set(["personen", "familie", "cijfers", "kleuren", "dagen"]);
const old = [];
for (let m; (m = re.exec(src)); ) {
  const [, id, nl, pt, cat, exNl, exPt] = m;
  old.push({ id, nl, pt, cat, exNl, exPt });
}
if (old.length !== 300) err(`Verwacht 300 bestaande woorden, gevonden ${old.length}`);

// ---------- helpers ----------
const lc = (s) => s.toLowerCase();
const PLURAL_OVERRIDE = { pão: "pães", mão: "mãos", irmão: "irmãos", sol: "sóis", hotel: "hotéis", "e-mail": "e-mails" };
const NO_PLURAL = new Set(["abril", "mel", "sul", "norte", "leste", "oeste", "futebol", "padel", "vôlei", "basquete", "ioga", "surfe", "tênis", "internet", "trânsito", "gasolina", "saúde", "sangue", "calor", "neve", "lixo", "amor", "gente", "dinheiro", "arroz", "açúcar", "sal", "leite", "farinha", "azeite", "chocolate", "iogurte", "música", "comida", "estresse", "paciência", "calma", "felicidade", "sorte", "fome", "sede", "tosse", "febre", "gripe", "sono", "natação", "ginástica", "corrida", "caminhada", "leitura", "pescaria", "dança", "bagagem", "carona", "aposentadoria", "confiança", "saudade", "carinho", "coragem"]);
function pluralOf(pt, pos) {
  if (!["nm", "nf", "nmf"].includes(pos)) return undefined;
  if (PLURAL_OVERRIDE[pt]) return PLURAL_OVERRIDE[pt];
  if (NO_PLURAL.has(pt)) return undefined;
  const w = pt;
  if (/\s/.test(w) && !/-/.test(w)) return undefined; // samenstellingen: expliciet opgeven
  if (/ão$/.test(w)) return w.replace(/ão$/, "ões");
  if (/m$/.test(w)) return w.replace(/m$/, "ns");
  if (/[aeiouáéíóúâêôãõ]$/.test(w)) return w + "s";
  if (/(al|el|ol|ul)$/.test(w)) return w.replace(/l$/, "is").replace(/el$/, "éis");
  if (/il$/.test(w)) return w.replace(/il$/, "is");
  if (/[rz]$/.test(w)) return w + "es";
  if (/s$/.test(w)) return w;
  return w + "s";
}
function femOf(pt) { return /o$/.test(pt) ? pt.replace(/o$/, "a") : undefined; }
function conjugate(inf, refl, irr) {
  const base = refl ? inf.replace(/-se$/, "") : inf;
  const t = base.slice(-2) === "ôr" ? "ôr" : base.slice(-2);
  const stem = base.slice(0, -2);
  const T = { ar: ["o", "a", "amos", "am"], er: ["o", "e", "emos", "em"], ir: ["o", "e", "imos", "em"] }[t];
  let pres, pret;
  if (T) {
    let st1 = stem;
    if (/ger$|gir$/.test(base)) st1 = stem.replace(/g$/, "j");
    else if (/cer$/.test(base)) st1 = stem.replace(/c$/, "ç");
    pres = [st1 + T[0], stem + T[1], stem + T[2], stem + T[3]];
    const P = { ar: ["ei", "ou", "amos", "aram"], er: ["i", "eu", "emos", "eram"], ir: ["i", "iu", "imos", "iram"] }[t];
    let st2 = stem;
    if (t === "ar" && /car$/.test(base)) st2 = stem.replace(/c$/, "qu");
    else if (t === "ar" && /gar$/.test(base)) st2 = stem.replace(/g$/, "gu");
    else if (t === "ar" && /çar$/.test(base)) st2 = stem.replace(/ç$/, "c");
    pret = [st2 + P[0], stem + P[1], stem + P[2], stem + P[3]];
  }
  if (irr?.pres) pres = irr.pres.split("/");
  if (irr?.pret) pret = irr.pret.split("/");
  if (!pres || !pret) throw new Error("geen vervoeging voor " + inf);
  if (refl) {
    const cl = ["me ", "se ", "nos ", "se "];
    pres = pres.map((f, i) => cl[i] + f);
    pret = pret.map((f, i) => cl[i] + f);
  }
  return { pres, pret };
}

const items = [];
// bestaande
for (const o of old) {
  const theme = OLD_CAT_TO_THEME[o.cat];
  if (!theme) { err(`onbekende categorie ${o.cat} (${o.id})`); continue; }
  let pos;
  if (o.cat === "werkwoorden") pos = "v";
  else if (o.cat === "bijvoeglijk" || o.cat === "kleuren") pos = "adj";
  else if (o.cat === "cijfers") pos = "num";
  else if (ADV_OLD.has(o.pt)) pos = "adv";
  else if (o.pt === "jovem") pos = "nmf";
  else if (NF_EXC.has(o.pt)) pos = "nf";
  else if (NM_EXC.has(o.pt)) pos = "nm";
  else pos = /(a|ção|são|dade|gem|ie)$/.test(o.pt) ? "nf" : "nm";
  const it = {
    id: o.id, pt: o.pt, nl: o.nl, theme, pos,
    cefr: A0_CATS.has(o.cat) || A0_VERBS.has(o.pt) ? "A0" : "A1",
    exPt: o.exPt, exNl: o.exNl,
  };
  if (pos === "v") {
    it.conj = conjugate(o.pt, false, OLD_IRR[o.pt]);
    if (OLD_PREP[o.pt]) it.prep = OLD_PREP[o.pt];
  } else {
    const pl = ["maanden", "dagen", "cijfers"].includes(o.cat) ? undefined : pluralOf(o.pt, pos);
    if (pl && pl !== o.pt) it.plural = pl;
    if (["nm", "adj"].includes(pos) && /[ao]$/.test(o.pt) && (o.cat === "personen" || o.cat === "familie" || pos === "adj")) {
      const f = femOf(o.pt); if (f) it.feminine = f;
    }
  }
  items.push(it);
}
// laranja: één item (vrucht + kleur); oude kleur-id wordt alias
{
  const colour = items.find((i) => i.pt === "laranja" && i.theme === "dagelijks");
  const fruit = items.find((i) => i.pt === "laranja" && i.theme === "eten");
  if (colour && fruit) {
    fruit.nl = "sinaasappel / oranje (kleur)";
    fruit.aliases = [colour.id];
    items.splice(items.indexOf(colour), 1);
  } else err("laranja-samenvoeging mislukt");
}
// nieuwe
let n = 300;
for (const [theme] of THEMES) {
  const f = path.join(root, "content/vocab1", theme + ".txt");
  if (!fs.existsSync(f)) { err("ontbreekt: " + f); continue; }
  const lines = fs.readFileSync(f, "utf8").split("\n").filter((l) => l.trim());
  lines.forEach((l, ix) => {
    const p = l.split("|");
    if (p.length < 6) { err(`${theme}.txt regel ${ix + 1}: te weinig velden`); return; }
    const [pt, nl, pos, cefr, exPt, exNl, extra] = p.map((s) => s.trim());
    const kv = {};
    (extra ?? "").split(";").filter(Boolean).forEach((e) => { const [k, v] = e.split("="); kv[k] = v ?? true; });
    n++;
    const it = { id: "v1-" + String(n).padStart(4, "0"), pt, nl, theme, pos, cefr, exPt, exNl };
    if (pos === "v") {
      try { it.conj = conjugate(pt, !!kv.refl, kv); } catch (e) { err(e.message); }
      if (kv.refl) it.reflexive = true;
      if (kv.prep) it.prep = kv.prep;
    } else {
      const pl = kv.pl ?? pluralOf(pt, pos);
      if (pl && pl !== pt) it.plural = pl;
      const fm = kv.f ?? (["adj"].includes(pos) || /^(nm)$/.test(pos) ? femOf(pt) : undefined);
      if (fm && (pos === "adj" || kv.f)) it.feminine = fm;
    }
    items.push(it);
  });
}

// ---------- validatie ----------
const seen = new Map();
for (const it of items) {
  const k = lc(it.pt);
  if (seen.has(k)) err(`DUBBEL: "${it.pt}" (${seen.get(k)} en ${it.id})`); else seen.set(k, it.id);
  if (!it.nl) err(`${it.id} mist Nederlandse betekenis`);
  if (!it.exPt || !it.exNl) err(`${it.id} (${it.pt}) mist voorbeeldzin`);
  if (!["A0", "A1", "A2"].includes(it.cefr)) err(`${it.id} ongeldig niveau ${it.cefr}`);
  if (!["nm","nf","nmf","v","adj","adv","prep","conj","pron","num","interj","exp"].includes(it.pos)) err(`${it.id} (${it.pt}) ongeldige pos ${it.pos}`);
  if (/\b(autocarro|telemóvel|comboio|casa de banho|pequeno-almoço|tu és|vós)\b/i.test(it.pt + " " + it.exPt)) err(`${it.id} Europees Portugees: ${it.pt}`);
  // voorbeeldzin moet het woord (of een gebogen vorm) bevatten
  const norm = (s) => lc(s).normalize("NFD").replace(/[̀-ͯ]/g, "");
  const stem = norm(it.pt.split(" ")[0]).replace(/-se$/, "").slice(0, Math.max(3, Math.min(4, it.pt.length - 2)));
  if (it.pos !== "v" ? !norm(it.exPt).includes(stem) : !norm(it.exPt).includes(stem.slice(0, 3)) && !(it.conj && it.conj.pres.concat(it.conj.pret).some((f) => norm(it.exPt).includes(norm(f.split(" ").pop()))))) {
    warnings.push(`voorbeeldzin bevat "${it.pt}" niet duidelijk: ${it.exPt}`);
  }
}
// accentloze botsingen (bv. pais/país)
const bare = new Map();
for (const it of items) {
  const b = lc(it.pt).normalize("NFD").replace(/[̀-ͯ]/g, "");
  if (bare.has(b) && bare.get(b).pt !== it.pt) warnings.push(`accent-verschil: ${bare.get(b).pt} / ${it.pt}`);
  bare.set(b, it);
}
if (items.length !== 1000) err(`Totaal ${items.length}, verwacht 1000`);
for (const [id, , , , q] of THEMES) {
  const c = items.filter((i) => i.theme === id).length;
  if (c !== q) err(`thema ${id}: ${c} woorden, verwacht ${q}`);
}
const cefrCount = { A0: 0, A1: 0, A2: 0 };
items.forEach((i) => cefrCount[i.cefr]++);

// ---------- uitvoer ----------
const themeOrder = Object.fromEntries(THEMES.map((t, i) => [t[0], i]));
const cefrRank = { A0: 0, A1: 1, A2: 2 };
const ordered = items
  .map((it, i) => ({ it, i }))
  .sort((a, b) => cefrRank[a.it.cefr] - cefrRank[b.it.cefr] || themeOrder[a.it.theme] - themeOrder[b.it.theme] || a.i - b.i)
  .map((x) => x.it);

if (process.argv.includes("--check") || errors.length) {
  console.log(`woorden: ${items.length}  niveaus: ${JSON.stringify(cefrCount)}`);
  for (const t of THEMES) console.log(`  ${t[0].padEnd(12)} ${items.filter((i) => i.theme === t[0]).length}/${t[4]}`);
  console.log(`warnings: ${warnings.length}`); warnings.slice(0, 80).forEach((w) => console.log("  ⚠", w));
  if (errors.length) { console.log("FOUTEN:"); errors.forEach((e) => console.log("  ✗", e)); process.exit(1); }
  if (process.argv.includes("--check")) process.exit(0);
}
const themesJson = JSON.stringify(THEMES.map(([id, nameNl, namePt, icon, quota]) => ({ id, nameNl, namePt, icon, quota })), null, 2);
const file =
  `import type { VocabItem, VocabPack, VocabTheme } from "../../types/vocab";\n\n` +
  `// Gegenereerd door scripts/build-vocab.mjs — niet met de hand bewerken.\n` +
  `export const PACK1: VocabPack = { id: "pack1", nameNl: "Meu Vocabulário 1 – Palavras essenciais", namePt: "Palavras essenciais", order: 1 };\n\n` +
  `export const VOCAB_THEMES: VocabTheme[] = ${themesJson};\n\n` +
  `/** Alle 1.000 items, in leervolgorde: niveau (A0 → A2), dan thema. */\n` +
  `export const PACK1_ITEMS: VocabItem[] = [\n${ordered.map((i) => "  " + JSON.stringify(i)).join(",\n")},\n];\n`;
fs.mkdirSync(path.join(root, "src/data/vocab"), { recursive: true });
fs.writeFileSync(path.join(root, "src/data/vocab/pack1.ts"), file);
console.log(`OK: ${items.length} woorden geschreven. niveaus ${JSON.stringify(cefrCount)}; warnings: ${warnings.length}`);
warnings.slice(0, 60).forEach((w) => console.log("  ⚠", w));
