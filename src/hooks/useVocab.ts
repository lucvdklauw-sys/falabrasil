import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { VocabItem } from "../types/vocab";
import type { WordProgress } from "../types";
import { masteryStatus, isMastered, dayKey, type MasteryStatus, type WordMemory } from "../srs/mastery";
import { introduceWord, newWordMemory, planDay, recordAnswer, type AnswerKind, type DayPlan } from "../srs/scheduler";
import {
  exportBackup, loadVocabState, migrateLegacy, parseBackup, saveVocabState, type DayLog, type VocabSettings, type VocabState,
} from "../utils/vocabStore";

export interface VocabStats {
  total: number;
  introduced: number; // gezien
  recognized: number; // herkennen (PT→NL) staat in herhaalfase
  active: number; // actief produceren (NL→PT) staat in herhaalfase
  mastered: number; // duurzaam beheerst (actief beheerst + langetermijn)
  byStatus: Record<MasteryStatus, number>;
  byTheme: Record<string, { total: number; introduced: number; mastered: number }>;
  byCefr: Record<string, { total: number; introduced: number; mastered: number }>;
  difficult: number; // woorden met >= 2 fouten die nog niet stabiel zijn
}

const emptyLog = (date: string): DayLog => ({ date, introduced: 0, answered: 0, correct: 0, wrong: 0, newMastered: 0 });

export function useVocab(legacyProgress: Record<string, WordProgress>) {
  const [state, setState] = useState<VocabState>(() => loadVocabState());
  const [items, setItems] = useState<VocabItem[] | null>(null);
  const [saveError, setSaveError] = useState(false);
  const stateRef = useRef(state);
  stateRef.current = state;

  // Pakket 1 wordt pas geladen wanneer de leerder de woordenschat opent (code-splitting).
  const loadPack = useCallback(async () => {
    if (items) return;
    const mod = await import("../data/vocab/pack1");
    setItems(mod.PACK1_ITEMS);
  }, [items]);

  // Eenmalige migratie van de oude voortgang zodra het pakket er is.
  useEffect(() => {
    if (!items || stateRef.current.migratedLegacy) return;
    setState((s) => migrateLegacy(s, legacyProgress, items));
  }, [items, legacyProgress]);

  // Direct opslaan na elke wijziging (= na elk beantwoorde vraag).
  useEffect(() => {
    setSaveError(!saveVocabState(state));
  }, [state]);
  useEffect(() => {
    const flush = () => saveVocabState(stateRef.current);
    const onVis = () => document.visibilityState === "hidden" && flush();
    window.addEventListener("pagehide", flush);
    window.addEventListener("beforeunload", flush);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("pagehide", flush);
      window.removeEventListener("beforeunload", flush);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  const bumpLog = (s: VocabState, now: number, patch: Partial<DayLog>): Record<string, DayLog> => {
    const d = dayKey(now);
    const cur = s.log[d] ?? emptyLog(d);
    return {
      ...s.log,
      [d]: {
        ...cur,
        introduced: cur.introduced + (patch.introduced ?? 0),
        answered: cur.answered + (patch.answered ?? 0),
        correct: cur.correct + (patch.correct ?? 0),
        wrong: cur.wrong + (patch.wrong ?? 0),
        newMastered: cur.newMastered + (patch.newMastered ?? 0),
      },
    };
  };

  const introduce = useCallback((wordId: string) => {
    setState((s) => {
      if (s.memories[wordId]) return s;
      const now = Date.now();
      return {
        ...s,
        memories: { ...s.memories, [wordId]: introduceWord(wordId, now) },
        log: bumpLog(s, now, { introduced: 1 }),
        updatedAt: now,
      };
    });
  }, []);

  const answer = useCallback((wordId: string, kind: AnswerKind, correct: boolean, spellingOk = true) => {
    setState((s) => {
      const now = Date.now();
      const before = s.memories[wordId] ?? newWordMemory(wordId, now);
      const wasMastered = isMastered(masteryStatus(before, now));
      const next = recordAnswer(before, kind, correct, now, spellingOk);
      const nowMastered = isMastered(masteryStatus(next, now));
      const isNew = !s.memories[wordId];
      return {
        ...s,
        memories: { ...s.memories, [wordId]: next },
        log: bumpLog(s, now, {
          introduced: isNew ? 1 : 0,
          answered: 1,
          correct: correct ? 1 : 0,
          wrong: correct ? 0 : 1,
          newMastered: !wasMastered && nowMastered ? 1 : 0,
        }),
        updatedAt: now,
      };
    });
  }, []);

  const setSettings = useCallback((patch: Partial<VocabSettings>) => {
    setState((s) => ({ ...s, settings: { ...s.settings, ...patch }, updatedAt: Date.now() }));
  }, []);

  const order = useMemo(() => (items ? items.map((i) => i.id) : []), [items]);

  const todayKey = dayKey(Date.now());
  const todayLog: DayLog = state.log[todayKey] ?? emptyLog(todayKey);

  /** Dagplan; `extraNew` = extra nieuwe woorden bovenop het dagdoel (intensieve sessie). */
  const getPlan = useCallback(
    (extraNew = 0): DayPlan =>
      planDay(stateRef.current.memories, order, {
        now: Date.now(),
        newPerDay: stateRef.current.settings.newPerDay + extraNew,
        maxReviews: stateRef.current.settings.maxReviews,
        newAlreadyToday: stateRef.current.log[dayKey(Date.now())]?.introduced ?? 0,
      }),
    [order]
  );

  const plan = useMemo(() => getPlan(), [getPlan, state]);

  const stats: VocabStats | null = useMemo(() => {
    if (!items) return null;
    const now = Date.now();
    const byStatus: Record<MasteryStatus, number> = {
      nieuw: 0, leren: 0, in_ontwikkeling: 0, actief_beheerst: 0, langetermijn: 0, opnieuw_leren: 0,
    };
    const byTheme: VocabStats["byTheme"] = {};
    const byCefr: VocabStats["byCefr"] = {};
    let introduced = 0, recognized = 0, active = 0, mastered = 0, difficult = 0;
    for (const it of items) {
      const m: WordMemory | undefined = state.memories[it.id];
      const st = masteryStatus(m, now);
      byStatus[st]++;
      const t = (byTheme[it.theme] ??= { total: 0, introduced: 0, mastered: 0 });
      const c = (byCefr[it.cefr] ??= { total: 0, introduced: 0, mastered: 0 });
      t.total++; c.total++;
      if (m && m.introducedAt !== null) { introduced++; t.introduced++; c.introduced++; }
      if (m?.rec.state === "review") recognized++;
      if (m?.prod.state === "review") active++;
      if (isMastered(st)) { mastered++; t.mastered++; c.mastered++; }
      if (m && m.rec.lapses + m.prod.lapses >= 2 && !isMastered(st)) difficult++;
    }
    return { total: items.length, introduced, recognized, active, mastered, byStatus, byTheme, byCefr, difficult };
  }, [items, state.memories]);

  const exportJson = useCallback((): string => {
    let legacy: string | null = null;
    try { legacy = localStorage.getItem("bp-nl:progress:v1"); } catch { /* ignore */ }
    return exportBackup(stateRef.current, legacy);
  }, []);

  /** Vervangt de huidige leergegevens door een back-up. Gooit bij ongeldig bestand. */
  const importJson = useCallback((text: string) => {
    const { vocab, legacyProgress } = parseBackup(text);
    if (legacyProgress) {
      try { localStorage.setItem("bp-nl:progress:v1", JSON.stringify(legacyProgress)); } catch { /* ignore */ }
    }
    setState({ ...vocab, migratedLegacy: true, updatedAt: Date.now() });
    return !!legacyProgress; // true → pagina herladen om oude voortgang op te halen
  }, []);

  return {
    state, items, loadPack, introduce, answer, setSettings, plan, getPlan, stats,
    todayLog, saveError, exportJson, importJson,
  };
}

export type VocabApi = ReturnType<typeof useVocab>;
