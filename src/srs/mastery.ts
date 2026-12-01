import { DAY_MS, retrievability, type MemoryCard } from "./fsrs.ts";

// Per woord twee geheugenkaarten: herkennen (PT→NL) en produceren (NL→PT).
// Herkennen is makkelijker dan produceren; "beheerst" vraagt daarom bewijs
// van actieve productie, verspreid over meerdere dagen.
export interface WordMemory {
  wordId: string;
  rec: MemoryCard; // herkenning
  prod: MemoryCard; // actieve productie
  introducedAt: number | null;
  firstSeenDay: string | null;
  /** Aantal correcte antwoorden per type en de dagen waarop dat gebeurde. */
  prodCorrect: number;
  prodWrong: number;
  recCorrect: number;
  recWrong: number;
  prodCorrectDays: string[]; // unieke yyyy-mm-dd
  sentenceUseCorrect: number; // zinnen maken/invullen in context
  /** Laatste 8 resultaten (true = goed), nieuwste laatst. */
  recent: boolean[];
  /** Is dit woord ooit actief beheerst geweest en later weer gefaald? */
  masteryRevoked: boolean;
}

export type MasteryStatus =
  | "nieuw"
  | "leren"
  | "in_ontwikkeling"
  | "actief_beheerst"
  | "langetermijn"
  | "opnieuw_leren";

export const STATUS_LABELS: Record<MasteryStatus, string> = {
  nieuw: "Nieuw",
  leren: "Aan het leren",
  in_ontwikkeling: "In ontwikkeling",
  actief_beheerst: "Actief beheerst",
  langetermijn: "Langetermijnherhaling",
  opnieuw_leren: "Opnieuw leren",
};

export const MASTERY = {
  minProdStabilityDays: 7,
  minRecStabilityDays: 7,
  minProdCorrect: 3,
  minDistinctDays: 3,
  longTermStabilityDays: 30,
};

export function masteryStatus(m: WordMemory | undefined, now: number): MasteryStatus {
  if (!m || (m.rec.state === "new" && m.prod.state === "new")) return "nieuw";

  // Herroepen: een kaart in relearning betekent "ik wist het, nu niet meer".
  const everReview = m.rec.lapses + m.prod.lapses > 0 || m.rec.state === "review" || m.prod.state === "review";
  if (everReview && (m.rec.state === "relearning" || m.prod.state === "relearning")) return "opnieuw_leren";

  const last3 = m.recent.slice(-3);
  const recentFail = last3.includes(false) && m.recent.length >= 3 && last3.filter((x) => !x).length >= 2;
  if (recentFail) return "opnieuw_leren";

  const prodOk =
    m.prod.state === "review" &&
    m.prod.stability >= MASTERY.minProdStabilityDays &&
    m.prodCorrect >= MASTERY.minProdCorrect &&
    m.prodCorrectDays.length >= MASTERY.minDistinctDays &&
    retrievability(m.prod, now) >= 0.7;
  const recOk = m.rec.state === "review" && m.rec.stability >= MASTERY.minRecStabilityDays;

  if (prodOk && recOk) {
    return m.prod.stability >= MASTERY.longTermStabilityDays ? "langetermijn" : "actief_beheerst";
  }
  const solid = (m.rec.state === "review" && m.rec.stability >= 3) || (m.prod.state === "review" && m.prod.stability >= 3);
  if (solid) return "in_ontwikkeling";
  return "leren";
}

export function isMastered(s: MasteryStatus): boolean {
  return s === "actief_beheerst" || s === "langetermijn";
}

/** Kalenderdag in de lokale tijdzone van de gebruiker (yyyy-mm-dd). */
export function dayKey(ms: number): string {
  const d = new Date(ms);
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}
export { DAY_MS };
