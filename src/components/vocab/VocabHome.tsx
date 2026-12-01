import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import type { VocabApi } from "../../hooks/useVocab";
import { STATUS_LABELS, type MasteryStatus } from "../../srs/mastery";
import { dayKey } from "../../srs/mastery";
import { ProgressBar } from "../ProgressBar";
import { STATUS_COLORS } from "./vocabUi";
import { VOCAB_THEMES_LITE } from "./themesLite";

const STATUS_ORDER: MasteryStatus[] = ["nieuw", "leren", "in_ontwikkeling", "actief_beheerst", "langetermijn", "opnieuw_leren"];

function programDay(start: string, days: number): { day: number; total: number } {
  const s = new Date(start + "T00:00:00").getTime();
  const d = Math.floor((new Date(dayKey(Date.now()) + "T00:00:00").getTime() - s) / 86_400_000) + 1;
  return { day: Math.max(0, Math.min(d, days)), total: days };
}

export function VocabHome({ api, onStart }: { api: VocabApi; onStart: (extraNew: number) => void }) {
  const { stats, plan, state, todayLog } = api;
  const [msg, setMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => { void api.loadPack(); }, [api]);

  if (!stats) {
    return <p className="p-10 text-center text-blue-900/50" role="status">Woordenschat laden…</p>;
  }

  const due = plan.dueRelearn.length + plan.dueReviews.length;
  const newToday = plan.newWords.length + plan.pendingFirst.length;
  const goal = state.settings.newPerDay;
  const pd = programDay(state.settings.programStart, state.settings.programDays);
  const expected = Math.min(stats.total, Math.round((pd.day / pd.total) * stats.total));
  const nothingToDo = due + newToday === 0;

  function download() {
    const blob = new Blob([api.exportJson()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `falabrasil-backup-${dayKey(Date.now())}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setMsg("Back-up gedownload.");
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    if (!window.confirm("Weet je het zeker? Je huidige leergegevens worden vervangen door deze back-up.")) return;
    try {
      const reload = api.importJson(await file.text());
      setMsg("Back-up hersteld.");
      if (reload) setTimeout(() => window.location.reload(), 600);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Importeren mislukt.");
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:py-10">
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
        className="rounded-[2rem] bg-gradient-to-br from-emerald-600 via-emerald-500 to-blue-800 p-6 text-white shadow-xl sm:p-8">
        <p className="text-sm font-bold uppercase tracking-wide text-yellow-200">Meu Vocabulário</p>
        <h1 className="font-display text-2xl font-extrabold sm:text-3xl">1.000 palavras</h1>
        <p className="mt-1 text-emerald-50/90">
          Vandaag: <b>{due}</b> herhalingen en <b>{newToday}</b> nieuwe woorden{goal ? ` (doel ${goal})` : ""}.
        </p>
        <button
          onClick={() => onStart(0)}
          disabled={nothingToDo}
          className="btn-pop mt-5 w-full rounded-2xl bg-yellow-400 py-4 font-display text-xl font-extrabold text-blue-950 shadow-lg hover:bg-yellow-300 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto sm:px-10"
        >
          {nothingToDo ? "Klaar voor vandaag ✅" : "Continuar aprendendo →"}
        </button>
        {nothingToDo && (
          <button onClick={() => onStart(50)} className="btn-pop mt-3 block rounded-xl bg-white/20 px-4 py-2 text-sm font-bold hover:bg-white/30">
            Intensieve sessie: +50 nieuwe woorden
          </button>
        )}
        {!nothingToDo && newToday > 0 && (
          <button onClick={() => onStart(50)} className="btn-pop mt-3 block rounded-xl bg-white/20 px-4 py-2 text-sm font-bold hover:bg-white/30">
            Intensief: 50 extra nieuwe woorden toevoegen
          </button>
        )}
      </motion.div>

      <h2 className="mt-8 font-display text-xl font-bold text-blue-950">Meu progresso</h2>
      <div className="mt-3 rounded-3xl border-2 border-emerald-100 bg-white p-5">
        <div className="flex items-center gap-3">
          <div className="flex-1"><ProgressBar value={stats.introduced} max={stats.total} colorClass="bg-emerald-500" /></div>
          <span className="whitespace-nowrap text-sm font-bold text-blue-950">{stats.introduced} / {stats.total}</span>
        </div>
        <p className="mt-1 text-xs text-blue-900/50">
          Programma dag {pd.day} van {pd.total} — schema: {expected} woorden · jij: {stats.introduced}
        </p>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="Gezien" value={stats.introduced} hint="geïntroduceerd" />
          <Stat label="Herkend" value={stats.recognized} hint="PT → NL" />
          <Stat label="Actief te gebruiken" value={stats.active} hint="NL → PT" />
          <Stat label="Duurzaam beheerst" value={stats.mastered} hint="verspreid bewezen" />
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {STATUS_ORDER.map((s) => (
            <span key={s} className={`rounded-full px-3 py-1 text-xs font-bold ${STATUS_COLORS[s]}`}>
              {STATUS_LABELS[s]}: {stats.byStatus[s]}
            </span>
          ))}
        </div>
        <p className="mt-3 text-xs text-blue-900/50">
          Een woord telt pas als beheerst na meerdere correcte, actief getypte antwoorden op verschillende dagen.
        </p>
      </div>

      <h2 className="mt-8 font-display text-xl font-bold text-blue-950">Vandaag</h2>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
        <Stat label="Nieuw geleerd" value={todayLog.introduced} />
        <Stat label="Goed" value={todayLog.correct} />
        <Stat label="Fout" value={todayLog.wrong} />
        <Stat label="Nieuw beheerst" value={todayLog.newMastered} />
        <Stat label="Nog te herhalen" value={due} />
      </div>

      <h2 className="mt-8 font-display text-xl font-bold text-blue-950">Per thema</h2>
      <div className="mt-3 grid gap-2">
        {VOCAB_THEMES_LITE.map((t) => {
          const s = stats.byTheme[t.id];
          if (!s) return null;
          return (
            <div key={t.id} className="rounded-2xl border border-emerald-100 bg-white p-3">
              <div className="flex items-center justify-between text-sm">
                <span className="font-bold text-blue-950"><span aria-hidden="true">{t.icon}</span> {t.nameNl}</span>
                <span className="text-blue-900/60">{s.introduced}/{s.total} gezien · {s.mastered} beheerst</span>
              </div>
              <div className="mt-1.5"><ProgressBar value={s.introduced} max={s.total} colorClass="bg-emerald-500" /></div>
            </div>
          );
        })}
      </div>

      <h2 className="mt-8 font-display text-xl font-bold text-blue-950">Instellingen en back-up</h2>
      <div className="mt-3 rounded-3xl border-2 border-emerald-100 bg-white p-5 text-sm">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex items-center justify-between gap-3 font-semibold text-blue-950">
            Nieuwe woorden per dag
            <select value={state.settings.newPerDay} onChange={(e) => api.setSettings({ newPerDay: Number(e.target.value) })}
              className="rounded-xl border-2 border-emerald-200 px-2 py-1">
              {[10, 20, 33, 50, 75].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
          <label className="flex items-center justify-between gap-3 font-semibold text-blue-950">
            Max. herhalingen per dag
            <select value={state.settings.maxReviews} onChange={(e) => api.setSettings({ maxReviews: Number(e.target.value) })}
              className="rounded-xl border-2 border-emerald-200 px-2 py-1">
              {[50, 100, 150, 250, 400].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
          <label className="flex items-center justify-between gap-3 font-semibold text-blue-950 sm:col-span-2">
            Programma gestart op
            <input type="date" value={state.settings.programStart} onChange={(e) => e.target.value && api.setSettings({ programStart: e.target.value })}
              className="rounded-xl border-2 border-emerald-200 px-2 py-1" />
          </label>
        </div>
        <button onClick={() => api.setSettings({ programStart: dayKey(Date.now()) })} className="btn-pop mt-3 rounded-xl border-2 border-blue-200 px-3 py-1.5 font-bold text-blue-900 hover:bg-blue-50">
          Maandprogramma opnieuw starten (vandaag) — voortgang blijft behouden
        </button>
        <div className="mt-4 flex flex-wrap gap-2 border-t border-emerald-100 pt-4">
          <button onClick={download} className="btn-pop rounded-xl bg-blue-900 px-4 py-2 font-bold text-white hover:bg-blue-950">⬇️ Back-up downloaden</button>
          <button onClick={() => fileRef.current?.click()} className="btn-pop rounded-xl border-2 border-blue-200 px-4 py-2 font-bold text-blue-900 hover:bg-blue-50">⬆️ Back-up herstellen</button>
          <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ""; }} />
        </div>
        {msg && <p className="mt-2 font-semibold text-emerald-700" role="status">{msg}</p>}
        {api.saveError && <p className="mt-2 font-semibold text-red-700" role="alert">Opslaan in de browser mislukt (opslag vol of geblokkeerd). Download een back-up!</p>}
        <p className="mt-3 text-xs text-blue-900/50">
          Je voortgang staat in deze browser. Gebruik een back-up om hem naar een ander apparaat mee te nemen; automatische synchronisatie via een account volgt.
        </p>
      </div>
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: number; hint?: string }) {
  return (
    <div className="rounded-2xl bg-emerald-50 p-3">
      <p className="font-display text-2xl font-extrabold text-blue-950">{value}</p>
      <p className="text-xs font-bold text-blue-900/70">{label}</p>
      {hint && <p className="text-[11px] text-blue-900/40">{hint}</p>}
    </div>
  );
}
