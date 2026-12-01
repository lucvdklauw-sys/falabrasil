import type { VocabItem, VocabPos } from "../../types/vocab";
import type { MasteryStatus } from "../../srs/mastery";

export const POS_LABELS: Record<VocabPos, string> = {
  nm: "zelfstandig naamwoord (m.)",
  nf: "zelfstandig naamwoord (v.)",
  nmf: "zelfstandig naamwoord (m./v.)",
  v: "werkwoord",
  adj: "bijvoeglijk naamwoord",
  adv: "bijwoord",
  prep: "voorzetsel",
  conj: "voegwoord",
  pron: "voornaamwoord",
  num: "telwoord",
  interj: "tussenwerpsel",
  exp: "uitdrukking",
};

export const STATUS_COLORS: Record<MasteryStatus, string> = {
  nieuw: "bg-gray-100 text-gray-600",
  leren: "bg-blue-100 text-blue-800",
  in_ontwikkeling: "bg-cyan-100 text-cyan-800",
  actief_beheerst: "bg-emerald-100 text-emerald-800",
  langetermijn: "bg-yellow-100 text-yellow-800",
  opnieuw_leren: "bg-red-100 text-red-800",
};

export function gramLine(it: VocabItem): string {
  const parts: string[] = [POS_LABELS[it.pos], it.cefr];
  if (it.plural) parts.push(`mv. ${it.plural}`);
  if (it.feminine) parts.push(`vr. ${it.feminine}`);
  if (it.prep) parts.push(`+ ${it.prep}`);
  return parts.join(" · ");
}

export function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Logische afleiders: zelfde woordsoort (en liefst zelfde thema), nooit dezelfde betekenis. */
export function pickDistractors(target: VocabItem, pool: VocabItem[], side: "nl" | "pt", n = 3): VocabItem[] {
  const ok = (x: VocabItem) => x.id !== target.id && x[side] !== target[side] && x.pos === target.pos;
  const sameTheme = shuffle(pool.filter((x) => ok(x) && x.theme === target.theme));
  const rest = shuffle(pool.filter((x) => ok(x) && x.theme !== target.theme));
  const out: VocabItem[] = [];
  const seen = new Set<string>([target[side]]);
  for (const x of [...sameTheme, ...rest]) {
    if (seen.has(x[side])) continue;
    seen.add(x[side]);
    out.push(x);
    if (out.length === n) break;
  }
  return out;
}
