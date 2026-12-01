import type { VocabItem } from "../types/vocab";
import type { WordProgress } from "../types";
import type { MemoryCard } from "../srs/fsrs";
import { DAY_MS, newCard } from "../srs/fsrs";
import type { WordMemory } from "../srs/mastery";
import { dayKey } from "../srs/mastery";

const KEY = "bp-nl:vocab:v1";

export interface VocabSettings {
  newPerDay: number; // doel: nieuwe woorden per dag (1.000 in ~31 dagen = 33)
  maxReviews: number; // maximum aantal herhalingen per dag
  programStart: string; // yyyy-mm-dd; standaard 1 december
  programDays: number;
}

export interface DayLog {
  date: string;
  introduced: number;
  answered: number;
  correct: number;
  wrong: number;
  newMastered: number;
}

export interface VocabState {
  v: 1;
  memories: Record<string, WordMemory>;
  settings: VocabSettings;
  log: Record<string, DayLog>;
  migratedLegacy: boolean;
  updatedAt: number;
}

export function defaultSettings(): VocabSettings {
  const y = new Date().getFullYear();
  const now = new Date();
  // standaard: december van dit (of komend) jaar; nu december → vandaag
  const start = now.getMonth() === 11 ? dayKey(Date.now()) : `${now.getMonth() > 11 ? y + 1 : y}-12-01`;
  return { newPerDay: 33, maxReviews: 150, programStart: start, programDays: 31 };
}

export function emptyState(): VocabState {
  return { v: 1, memories: {}, settings: defaultSettings(), log: {}, migratedLegacy: false, updatedAt: Date.now() };
}

function normalizeCard(c: Partial<MemoryCard> | undefined, now: number): MemoryCard {
  const base = newCard(now);
  return { ...base, ...(c ?? {}) } as MemoryCard;
}

export function normalizeState(raw: unknown): VocabState {
  const r = (raw ?? {}) as Partial<VocabState>;
  const base = emptyState();
  const memories: Record<string, WordMemory> = {};
  const now = Date.now();
  for (const [id, m] of Object.entries(r.memories ?? {})) {
    const mm = m as Partial<WordMemory>;
    memories[id] = {
      wordId: id,
      rec: normalizeCard(mm.rec, now),
      prod: normalizeCard(mm.prod, now),
      introducedAt: mm.introducedAt ?? null,
      firstSeenDay: mm.firstSeenDay ?? null,
      prodCorrect: mm.prodCorrect ?? 0,
      prodWrong: mm.prodWrong ?? 0,
      recCorrect: mm.recCorrect ?? 0,
      recWrong: mm.recWrong ?? 0,
      prodCorrectDays: mm.prodCorrectDays ?? [],
      sentenceUseCorrect: mm.sentenceUseCorrect ?? 0,
      recent: mm.recent ?? [],
      masteryRevoked: mm.masteryRevoked ?? false,
    };
  }
  return {
    v: 1,
    memories,
    settings: { ...base.settings, ...(r.settings ?? {}) },
    log: r.log ?? {},
    migratedLegacy: !!r.migratedLegacy,
    updatedAt: typeof r.updatedAt === "number" ? r.updatedAt : now,
  };
}

export function loadVocabState(): VocabState {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return emptyState();
    return normalizeState(JSON.parse(raw));
  } catch {
    return emptyState();
  }
}

export function saveVocabState(s: VocabState): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
    return true;
  } catch {
    return false;
  }
}

const BOX_STABILITY = [0, 0.7, 2, 5, 12, 30];

/** Zet voortgang uit het oude Leitner-systeem (WordProgress) eenmalig om naar
 * geheugenkaarten. Alleen woorden die echt geoefend zijn. Oude id's van
 * samengevoegde items (aliases) verwijzen naar het nieuwe item. Productie
 * (typen) wordt niet overgenomen: dat bewijs bestond in het oude systeem niet. */
export function migrateLegacy(
  state: VocabState,
  legacy: Record<string, WordProgress>,
  items: VocabItem[]
): VocabState {
  if (state.migratedLegacy) return state;
  const idMap = new Map<string, string>();
  for (const it of items) {
    idMap.set(it.id, it.id);
    for (const a of it.aliases ?? []) idMap.set(a, it.id);
  }
  const memories = { ...state.memories };
  const now = Date.now();
  for (const [oldId, wp] of Object.entries(legacy)) {
    const id = idMap.get(oldId);
    if (!id || memories[id]) continue;
    const attempts = wp.timesCorrect + wp.timesWrong;
    if (attempts === 0 && !wp.introduced) continue;
    const last = wp.lastReviewedAt ? Date.parse(wp.lastReviewedAt) : now;
    const stability = BOX_STABILITY[wp.box] ?? 1;
    const inReview = attempts > 0 && wp.box >= 2;
    const rec: MemoryCard =
      attempts === 0
        ? newCard(now)
        : {
            state: inReview ? "review" : "learning",
            stability: Math.max(0.5, stability),
            difficulty: 5,
            due: inReview ? Math.max(now, last + Math.round(stability * DAY_MS)) : now,
            lastReview: last,
            reps: attempts,
            lapses: Math.min(wp.timesWrong, 3),
            step: 0,
          };
    memories[id] = {
      wordId: id,
      rec,
      prod: newCard(now),
      introducedAt: last,
      firstSeenDay: dayKey(last),
      prodCorrect: 0,
      prodWrong: 0,
      recCorrect: wp.timesCorrect,
      recWrong: wp.timesWrong,
      prodCorrectDays: [],
      sentenceUseCorrect: 0,
      recent: [],
      masteryRevoked: false,
    };
  }
  return { ...state, memories, migratedLegacy: true, updatedAt: now };
}

/** Volledige back-up (alles wat de leerder heeft opgebouwd). */
export function exportBackup(vocab: VocabState, legacyProgressJson: string | null): string {
  return JSON.stringify(
    { app: "falabrasil", kind: "backup", version: 1, exportedAt: new Date().toISOString(), vocab, legacyProgress: legacyProgressJson ? JSON.parse(legacyProgressJson) : null },
    null,
    2
  );
}

export function parseBackup(text: string): { vocab: VocabState; legacyProgress: unknown } {
  const data = JSON.parse(text);
  if (data?.app !== "falabrasil" || data?.kind !== "backup" || !data.vocab) {
    throw new Error("Dit lijkt geen FalaBrasil-back-up te zijn.");
  }
  return { vocab: normalizeState(data.vocab), legacyProgress: data.legacyProgress ?? null };
}
