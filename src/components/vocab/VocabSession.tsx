import { useMemo, useRef, useState, type FormEvent } from "react";
import { motion } from "framer-motion";
import type { VocabItem } from "../../types/vocab";
import type { VocabApi } from "../../hooks/useVocab";
import type { AnswerKind } from "../../srs/scheduler";
import { masteryStatus, STATUS_LABELS } from "../../srs/mastery";
import { gradeTyped, nlVariants, type TypedGrade } from "../../utils/answerCheck";
import { useTTS } from "../../hooks/useTTS";
import { ProgressBar } from "../ProgressBar";
import { gramLine, pickDistractors, shuffle, STATUS_COLORS } from "./vocabUi";

type Mode = "intro" | "mc-rec" | "mc-prod" | "type-prod" | "active-recall";
interface Step { id: string; mode: Mode; retry?: boolean }

const REVIEWS_PER_BLOCK = 30;
const NEW_PER_BLOCK = 8;

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

/** Bouwt één studieblok: eerst herhalingen die aan de beurt zijn, dan een
 * groepje nieuwe woorden (tonen → herkennen → kiezen → zelf typen). */
function buildBlock(api: VocabApi, extraNew: number): Step[] {
  const plan = api.getPlan(extraNew);
  const mem = api.state.memories;
  const endOfDay = new Date();
  endOfDay.setHours(23, 59, 59, 999);
  const end = endOfDay.getTime();
  const steps: Step[] = [];
  for (const id of [...plan.dueRelearn, ...plan.dueReviews].slice(0, REVIEWS_PER_BLOCK)) {
    const m = mem[id];
    if (!m) continue;
    if (m.rec.state !== "new" && m.rec.due <= end) steps.push({ id, mode: "mc-rec" });
    if (m.prod.state !== "new" && m.prod.due <= end) {
      const weak = m.prod.state !== "review" || m.prod.stability < 3;
      steps.push({ id, mode: weak ? "mc-prod" : hash(id + m.prod.reps) % 2 ? "type-prod" : "active-recall" });
    }
  }
  const fresh = [...plan.pendingFirst, ...plan.newWords].slice(0, NEW_PER_BLOCK);
  for (const id of fresh) if (!mem[id]) steps.push({ id, mode: "intro" });
  for (const id of fresh) steps.push({ id, mode: "mc-rec" });
  for (const id of shuffle(fresh)) steps.push({ id, mode: "mc-prod" });
  for (const id of shuffle(fresh)) steps.push({ id, mode: "type-prod" });
  return steps;
}

export function VocabSession({ api, extraNew, onExit }: { api: VocabApi; extraNew: number; onExit: () => void }) {
  const items = api.items as VocabItem[];
  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const [queue, setQueue] = useState<Step[]>(() => buildBlock(api, extraNew));
  const [pos, setPos] = useState(0);
  const [blockNo, setBlockNo] = useState(1);
  const [blockCorrect, setBlockCorrect] = useState({ right: 0, wrong: 0 });
  const retried = useRef(new Set<string>());
  const total = queue.length;
  const step = queue[pos];

  function next() {
    setPos((p) => p + 1);
  }

  /** Verwerkt een antwoord; fout beantwoorde woorden komen later in dit blok nog één keer terug. */
  function submit(s: Step, correct: boolean, spellingOk: boolean) {
    const kind: AnswerKind = s.mode === "intro" ? "mc-rec" : s.mode;
    api.answer(s.id, kind, correct, spellingOk);
    setBlockCorrect((c) => ({ right: c.right + (correct ? 1 : 0), wrong: c.wrong + (correct ? 0 : 1) }));
    if (!correct) {
      const key = s.id + s.mode;
      if (!retried.current.has(key)) {
        retried.current.add(key);
        setQueue((q) => {
          const at = Math.min(q.length, pos + 4);
          return [...q.slice(0, at), { id: s.id, mode: s.mode, retry: true }, ...q.slice(at)];
        });
      }
    }
  }

  if (!step) {
    return (
      <BlockSummary
        api={api}
        blockNo={blockNo}
        right={blockCorrect.right}
        wrong={blockCorrect.wrong}
        extraNew={extraNew}
        onNextBlock={() => {
          setQueue(buildBlock(api, extraNew));
          setPos(0);
          setBlockNo((n) => n + 1);
          setBlockCorrect({ right: 0, wrong: 0 });
          retried.current = new Set();
        }}
        onExit={onExit}
      />
    );
  }
  const item = byId.get(step.id);
  if (!item) return null;

  return (
    <div className="mx-auto max-w-xl px-4 py-6 sm:py-10">
      <div className="mb-5 flex items-center gap-3">
        <button onClick={onExit} className="btn-pop rounded-full px-3 py-1.5 text-sm font-bold text-blue-900/60 hover:bg-emerald-50" aria-label="Stop voor nu">
          ✕ Stop voor nu
        </button>
        <div className="flex-1">
          <ProgressBar value={Math.min(pos, total)} max={Math.max(total, 1)} colorClass="bg-emerald-500" />
        </div>
        <span className="text-xs font-bold text-blue-900/50">{Math.min(pos + 1, total)}/{total}</span>
      </div>

      {step.mode === "intro" ? (
        <IntroCard key={pos} item={item} onNext={() => { api.introduce(item.id); next(); }} />
      ) : step.mode === "mc-rec" || step.mode === "mc-prod" ? (
        <McQuestion key={pos} item={item} step={step} pool={items} onAnswer={(ok) => submit(step, ok, true)} onNext={next} api={api} />
      ) : (
        <TypeQuestion key={pos} item={item} step={step} onAnswer={(ok, spellingOk) => submit(step, ok, spellingOk)} onNext={next} api={api} />
      )}
    </div>
  );
}

function SpeakButton({ text, label }: { text: string; label: string }) {
  const { speak, supported } = useTTS();
  if (!supported) {
    return <span className="text-xs text-blue-900/40" title="Je browser heeft geen Braziliaanse spraak beschikbaar">🔇 audio niet beschikbaar</span>;
  }
  return (
    <button onClick={() => speak(text)} aria-label={label} className="btn-pop flex h-10 w-10 items-center justify-center rounded-full bg-emerald-50 text-lg hover:bg-emerald-100">
      🔊
    </button>
  );
}

function IntroCard({ item, onNext }: { item: VocabItem; onNext: () => void }) {
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="rounded-3xl border-2 border-yellow-200 bg-white p-6 shadow-sm">
      <p className="text-xs font-bold uppercase tracking-wide text-yellow-700">Nieuw woord</p>
      <div className="mt-2 flex items-center gap-3">
        <h2 className="font-display text-4xl font-extrabold text-blue-950">{item.pt}</h2>
        <SpeakButton text={item.pt} label={`Beluister ${item.pt}`} />
      </div>
      <p className="mt-1 text-xl text-emerald-700">{item.nl}</p>
      <p className="mt-1 text-xs text-blue-900/50">{gramLine(item)}</p>
      <div className="mt-4 rounded-2xl bg-emerald-50 p-4">
        <div className="flex items-start gap-2">
          <p className="flex-1 font-semibold text-blue-950">{item.exPt}</p>
          <SpeakButton text={item.exPt} label="Beluister de voorbeeldzin" />
        </div>
        <p className="mt-1 text-sm text-blue-900/60">{item.exNl}</p>
      </div>
      {item.conj && (
        <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm text-blue-900/70">
          <p className="col-span-1 font-bold">Presente</p>
          <p className="col-span-1 font-bold">Pretérito perfeito</p>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="contents">
              <p>{["eu", "você/ele/a gente", "nós", "vocês/eles"][i]} {item.conj?.pres[i]}</p>
              <p>{["eu", "você/ele", "nós", "vocês/eles"][i]} {item.conj?.pret[i]}</p>
            </div>
          ))}
        </div>
      )}
      <button autoFocus onClick={onNext} className="btn-pop mt-5 w-full rounded-2xl bg-emerald-600 py-3 font-display text-lg font-bold text-white shadow hover:bg-emerald-700">
        Volgende
      </button>
    </motion.div>
  );
}

function Feedback({
  item, grade, onNext, api,
}: { item: VocabItem; grade: TypedGrade; onNext: () => void; api: VocabApi }) {
  const st = masteryStatus(api.state.memories[item.id], Date.now());
  const ok = grade !== "wrong";
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
      className={`mt-4 rounded-3xl border-2 p-5 ${grade === "correct" ? "border-emerald-300 bg-emerald-50" : grade === "spelling" ? "border-yellow-300 bg-yellow-50" : "border-red-300 bg-red-50"}`}
      role="status">
      <p className="font-display text-lg font-bold text-blue-950">
        {grade === "correct" ? "Goed zo! ✅" : grade === "spelling" ? "Betekenis goed, let op de spelling ✏️" : "Nog niet — kijk goed 👀"}
      </p>
      <p className="mt-1 text-blue-950"><span className="font-bold">{item.pt}</span> = {item.nl}</p>
      <div className="mt-2 flex items-start gap-2">
        <p className="flex-1 text-sm text-blue-900/80">{item.exPt}<br /><span className="text-blue-900/50">{item.exNl}</span></p>
        <SpeakButton text={item.exPt} label="Beluister de voorbeeldzin" />
      </div>
      <div className="mt-3 flex items-center justify-between gap-2">
        <span className={`rounded-full px-3 py-1 text-xs font-bold ${STATUS_COLORS[st]}`}>{STATUS_LABELS[st]}</span>
        {!ok && <span className="text-xs text-blue-900/50">Dit woord komt zo terug.</span>}
        <button autoFocus onClick={onNext} className="btn-pop rounded-xl bg-blue-900 px-5 py-2 font-bold text-white hover:bg-blue-950">Volgende</button>
      </div>
    </motion.div>
  );
}

function McQuestion({
  item, step, pool, onAnswer, onNext, api,
}: { item: VocabItem; step: Step; pool: VocabItem[]; onAnswer: (ok: boolean) => void; onNext: () => void; api: VocabApi }) {
  const side = step.mode === "mc-rec" ? "nl" : "pt"; // wat de leerder moet kiezen
  const options = useMemo(() => shuffle([item, ...pickDistractors(item, pool, side)]), [item, pool, side]);
  const [picked, setPicked] = useState<string | null>(null);
  const prompt = step.mode === "mc-rec" ? item.pt : item.nl;
  return (
    <div>
      <div className="rounded-3xl border-2 border-emerald-100 bg-white p-6 shadow-sm">
        <p className="text-xs font-bold uppercase tracking-wide text-blue-900/40">
          {step.mode === "mc-rec" ? "Wat betekent dit?" : "Hoe zeg je dit in het Portugees?"}{step.retry ? " · nog een keer" : ""}
        </p>
        <div className="mt-2 flex items-center gap-3">
          <h2 className="font-display text-3xl font-extrabold text-blue-950">{prompt}</h2>
          {step.mode === "mc-rec" && <SpeakButton text={item.pt} label={`Beluister ${item.pt}`} />}
        </div>
        <div className="mt-5 grid gap-2.5">
          {options.map((o, i) => {
            const isRight = o.id === item.id;
            const chosen = picked === o.id;
            const cls = picked === null
              ? "border-emerald-100 bg-white hover:border-emerald-300 hover:bg-emerald-50"
              : isRight ? "border-emerald-400 bg-emerald-50"
              : chosen ? "border-red-400 bg-red-50" : "border-gray-100 bg-white opacity-60";
            return (
              <button key={o.id} disabled={picked !== null}
                onClick={() => { setPicked(o.id); onAnswer(isRight); }}
                className={`btn-pop flex items-center gap-3 rounded-2xl border-2 p-3.5 text-left font-semibold text-blue-950 ${cls}`}>
                <span className="text-xs font-bold text-blue-900/30">{i + 1}</span>
                <span>{o[side]}</span>
              </button>
            );
          })}
        </div>
      </div>
      {picked !== null && <Feedback item={item} grade={picked === item.id ? "correct" : "wrong"} onNext={onNext} api={api} />}
    </div>
  );
}

function TypeQuestion({
  item, step, onAnswer, onNext, api,
}: { item: VocabItem; step: Step; onAnswer: (ok: boolean, spellingOk: boolean) => void; onNext: () => void; api: VocabApi }) {
  const [value, setValue] = useState("");
  const [grade, setGrade] = useState<TypedGrade | null>(null);
  const active = step.mode === "active-recall";
  function submit(e: FormEvent) {
    e.preventDefault();
    if (grade !== null || !value.trim()) return;
    const g = gradeTyped(value, item.pt);
    setGrade(g);
    onAnswer(g !== "wrong", g === "correct");
  }
  return (
    <div>
      <form onSubmit={submit} className="rounded-3xl border-2 border-emerald-100 bg-white p-6 shadow-sm">
        <p className="text-xs font-bold uppercase tracking-wide text-blue-900/40">
          {active ? "Actieve herhaling — zonder hulp" : "Typ het Portugese woord"}{step.retry ? " · nog een keer" : ""}
        </p>
        <h2 className="mt-2 font-display text-3xl font-extrabold text-blue-950">{nlVariants(item.nl).join(" / ")}</h2>
        {!active && <p className="mt-1 text-sm text-blue-900/50">Begint met “{item.pt[0]}” · {item.pt.length} tekens</p>}
        <input
          autoFocus autoCapitalize="none" autoCorrect="off" spellCheck={false}
          value={value} onChange={(e) => setValue(e.target.value)} disabled={grade !== null}
          aria-label="Jouw antwoord in het Portugees"
          className="mt-4 w-full rounded-2xl border-2 border-emerald-200 px-4 py-3 text-xl font-semibold text-blue-950 outline-none focus:border-emerald-500"
          placeholder="Typ hier…"
        />
        {grade === null && (
          <button type="submit" className="btn-pop mt-3 w-full rounded-2xl bg-emerald-600 py-3 font-display text-lg font-bold text-white hover:bg-emerald-700">Controleer</button>
        )}
      </form>
      {grade !== null && <Feedback item={item} grade={grade} onNext={onNext} api={api} />}
    </div>
  );
}

function BlockSummary({
  api, blockNo, right, wrong, extraNew, onNextBlock, onExit,
}: { api: VocabApi; blockNo: number; right: number; wrong: number; extraNew: number; onNextBlock: () => void; onExit: () => void }) {
  const plan = api.getPlan(extraNew);
  const more = plan.dueRelearn.length + plan.dueReviews.length + plan.newWords.length + plan.pendingFirst.length;
  const log = api.todayLog;
  return (
    <div className="mx-auto max-w-xl px-4 py-10">
      <div className="rounded-3xl border-2 border-emerald-200 bg-white p-6 text-center shadow-sm">
        <p className="text-4xl" aria-hidden="true">🎉</p>
        <h2 className="mt-2 font-display text-2xl font-extrabold text-blue-950">Blok {blockNo} klaar!</h2>
        <p className="mt-1 text-blue-900/70">{right} goed · {wrong} fout in dit blok</p>
        <div className="mt-5 grid grid-cols-2 gap-2 text-left text-sm sm:grid-cols-3">
          <Tile label="Nieuw geleerd vandaag" value={log.introduced} />
          <Tile label="Goed beantwoord" value={log.correct} />
          <Tile label="Fout beantwoord" value={log.wrong} />
          <Tile label="Actief beheerst (nieuw)" value={log.newMastered} />
          <Tile label="Nog te herhalen" value={plan.dueRelearn.length + plan.dueReviews.length} />
          <Tile label="Nog nieuw vandaag" value={plan.newWords.length} />
        </div>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row">
          {more > 0 && (
            <button autoFocus onClick={onNextBlock} className="btn-pop flex-1 rounded-2xl bg-emerald-600 py-3 font-display text-lg font-bold text-white hover:bg-emerald-700">Volgend blok</button>
          )}
          <button onClick={onExit} className="btn-pop flex-1 rounded-2xl border-2 border-blue-200 py-3 font-bold text-blue-900 hover:bg-blue-50">
            {more > 0 ? "Pauzeren" : "Klaar voor vandaag"}
          </button>
        </div>
      </div>
    </div>
  );
}

function Tile({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-2xl bg-emerald-50 p-3">
      <p className="font-display text-2xl font-extrabold text-blue-950">{value}</p>
      <p className="text-xs text-blue-900/60">{label}</p>
    </div>
  );
}
