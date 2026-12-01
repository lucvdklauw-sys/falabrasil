import { review, retrievability, newCard, DAY_MS, type MemoryCard, type Rating } from "./fsrs.ts";
import { dayKey, masteryStatus, type WordMemory } from "./mastery.ts";

export type AnswerKind =
  | "mc-rec" // meerkeuze PT→NL (herkenning)
  | "mc-prod" // meerkeuze NL→PT
  | "type-rec" // typen PT→NL
  | "type-prod" // typen NL→PT (actief)
  | "active-recall" // alleen NL zichtbaar, zonder opties
  | "cloze" // invullen in zin
  | "sentence"; // eigen zin maken

/** Welke kaart (herkenning/productie) en hoe zwaar het bewijs is. */
export function ratingFor(kind: AnswerKind, correct: boolean, spellingOk = true): { track: "rec" | "prod"; rating: Rating } {
  const track = kind === "mc-rec" || kind === "type-rec" ? "rec" : "prod";
  if (!correct) return { track, rating: 1 };
  // Meerkeuze is zwakker bewijs dan zelf produceren → trager interval (Hard).
  if (kind === "mc-rec" || kind === "mc-prod") return { track, rating: 2 };
  // Goed, maar spelling niet perfect: niet als volledig goed tellen.
  if (!spellingOk) return { track, rating: 2 };
  if (kind === "active-recall" || kind === "sentence") return { track, rating: 4 };
  return { track, rating: 3 };
}

export function newWordMemory(wordId: string, now: number): WordMemory {
  return {
    wordId, rec: newCard(now), prod: newCard(now), introducedAt: null, firstSeenDay: null,
    prodCorrect: 0, prodWrong: 0, recCorrect: 0, recWrong: 0, prodCorrectDays: [],
    sentenceUseCorrect: 0, recent: [], masteryRevoked: false,
  };
}

export function recordAnswer(
  m: WordMemory, kind: AnswerKind, correct: boolean, now: number, spellingOk = true
): WordMemory {
  const before = masteryStatus(m, now);
  const { track, rating } = ratingFor(kind, correct, spellingOk);
  const next: WordMemory = { ...m, [track]: review(m[track], rating, now) } as WordMemory;
  // Een woord dat nog geen kaart in de andere richting heeft: start die ook,
  // zodat beide richtingen altijd in de planning terechtkomen.
  const other = track === "rec" ? "prod" : "rec";
  if (next[other].state === "new") next[other] = { ...next[other], due: now + DAY_MS };
  next.introducedAt ??= now;
  next.firstSeenDay ??= dayKey(now);
  next.recent = [...m.recent, correct].slice(-8);
  if (track === "prod") {
    if (correct) {
      next.prodCorrect++;
      const d = dayKey(now);
      if (!next.prodCorrectDays.includes(d)) next.prodCorrectDays = [...next.prodCorrectDays, d];
    } else next.prodWrong++;
  } else if (correct) next.recCorrect++; else next.recWrong++;
  if (kind === "cloze" || kind === "sentence") if (correct) next.sentenceUseCorrect++;
  const after = masteryStatus(next, now);
  if ((before === "actief_beheerst" || before === "langetermijn") && !correct) next.masteryRevoked = true;
  void after;
  return next;
}

export function earliestDue(m: WordMemory): number {
  const dues = [m.rec, m.prod].filter((c) => c.state !== "new").map((c) => c.due);
  return dues.length ? Math.min(...dues) : Infinity;
}

export interface DayPlanOptions {
  now: number;
  newPerDay: number; // doelen voor nieuwe woorden vandaag
  maxReviews: number; // bovengrens herhalingen per dag
  newAlreadyToday: number;
}

export interface DayPlan {
  dueRelearn: string[]; // fouten/opnieuw leren: eerst
  dueReviews: string[]; // volgens schema aan de beurt, minst onthouden eerst
  newWords: string[]; // nog niet gezien, in pakketvolgorde
  pendingFirst: string[]; // al getoond (intro) maar nog nooit geoefend
  backlog: number; // aantal due dat niet in de limiet paste
}

/** Bouwt het dagprogramma. Deterministisch: zelfde invoer → zelfde uitvoer. */
export function planDay(
  memories: Record<string, WordMemory>,
  packageOrder: string[],
  opt: DayPlanOptions
): DayPlan {
  const endOfToday = (() => {
    const d = new Date(opt.now);
    d.setHours(23, 59, 59, 999); // einde van de lokale dag
    return d.getTime();
  })();
  const relearn: { id: string; due: number }[] = [];
  const reviews: { id: string; r: number }[] = [];
  for (const id of Object.keys(memories)) {
    const m = memories[id];
    const status = masteryStatus(m, opt.now);
    if (status === "nieuw") continue;
    // alleen kaarten die vandaag (of eerder) aan de beurt zijn
    const dueCards: MemoryCard[] = [m.rec, m.prod].filter((c) => c.state !== "new" && c.due <= endOfToday);
    if (!dueCards.length) continue;
    if (status === "opnieuw_leren" || dueCards.some((c) => c.state === "learning" || c.state === "relearning")) {
      relearn.push({ id, due: Math.min(...dueCards.map((c) => c.due)) });
    } else {
      reviews.push({ id, r: Math.min(...dueCards.map((c) => retrievability(c, opt.now))) });
    }
  }
  relearn.sort((a, b) => a.due - b.due || a.id.localeCompare(b.id));
  reviews.sort((a, b) => a.r - b.r || a.id.localeCompare(b.id));
  const cap = Math.max(0, opt.maxReviews);
  const dueRelearn = relearn.slice(0, cap).map((x) => x.id);
  const room = cap - dueRelearn.length;
  const dueReviews = reviews.slice(0, Math.max(0, room)).map((x) => x.id);
  const backlog = relearn.length + reviews.length - dueRelearn.length - dueReviews.length;
  const wantNew = Math.max(0, opt.newPerDay - opt.newAlreadyToday);
  const newWords = packageOrder.filter((id) => !memories[id]).slice(0, wantNew);
  const pendingFirst = Object.keys(memories)
    .filter((id) => memories[id].rec.state === "new" && memories[id].prod.state === "new")
    .sort();
  return { dueRelearn, dueReviews, newWords, pendingFirst, backlog };
}

/** Een woord is "geïntroduceerd" zodra de leerder het heeft gezien; de kaarten
 * blijven nieuw tot het eerste antwoord. Zo telt het mee voor het dagdoel. */
export function introduceWord(wordId: string, now: number): WordMemory {
  const m = newWordMemory(wordId, now);
  return { ...m, introducedAt: now, firstSeenDay: dayKey(now) };
}
