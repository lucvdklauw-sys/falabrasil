// FSRS-4.5 geheugenmodel (Free Spaced Repetition Scheduler), pure functies,
// zonder DOM/Date.now() zodat planning controleerbaar en reproduceerbaar is.
// Bron van de formules: open-spaced-repetition/fsrs4anki (v4.5, standaardgewichten).

export type Rating = 1 | 2 | 3 | 4; // Again, Hard, Good, Easy
export type CardState = "new" | "learning" | "review" | "relearning";

export interface MemoryCard {
  state: CardState;
  stability: number; // dagen waarin retrievability daalt naar 90%
  difficulty: number; // 1..10
  due: number; // epoch ms
  lastReview: number | null; // epoch ms
  reps: number;
  lapses: number;
  step: number; // index in leerstappen (learning/relearning)
}

export const DAY_MS = 86_400_000;
const MIN_MS = 60_000;

export const W = [
  0.4872, 1.4003, 3.7145, 13.8206, 5.1618, 1.2298, 0.8975, 0.031, 1.6474,
  0.1367, 1.0461, 2.1072, 0.0793, 0.3246, 1.587, 0.2272, 2.8755,
];
const DECAY = -0.5;
const FACTOR = 19 / 81;
export const REQUEST_RETENTION = 0.9;
export const MAX_INTERVAL_DAYS = 365;

/** Korte leerstappen binnen dezelfde dag (nieuw woord / opnieuw leren). */
export const LEARNING_STEPS_MIN = [10, 240]; // 10 min, daarna later die dag
export const RELEARNING_STEPS_MIN = [10];

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

export function newCard(now: number): MemoryCard {
  return { state: "new", stability: 0, difficulty: 0, due: now, lastReview: null, reps: 0, lapses: 0, step: 0 };
}

export function retrievability(card: MemoryCard, now: number): number {
  if (card.state === "new" || card.lastReview === null || card.stability <= 0) return 0;
  const t = Math.max(0, (now - card.lastReview) / DAY_MS);
  return Math.pow(1 + (FACTOR * t) / card.stability, DECAY);
}

const initStability = (g: Rating) => Math.max(0.1, W[g - 1]);
const initDifficulty = (g: Rating) => clamp(W[4] - (g - 3) * W[5], 1, 10);

function nextDifficulty(d: number, g: Rating): number {
  const d1 = d - W[6] * (g - 3);
  return clamp(W[7] * W[4] + (1 - W[7]) * d1, 1, 10);
}

function recallStability(d: number, s: number, r: number, g: Rating): number {
  const hard = g === 2 ? W[15] : 1;
  const easy = g === 4 ? W[16] : 1;
  return s * (1 + Math.exp(W[8]) * (11 - d) * Math.pow(s, -W[9]) * (Math.exp(W[10] * (1 - r)) - 1) * hard * easy);
}

function forgetStability(d: number, s: number, r: number): number {
  return Math.min(
    s,
    W[11] * Math.pow(d, -W[12]) * (Math.pow(s + 1, W[13]) - 1) * Math.exp(W[14] * (1 - r))
  );
}

export function intervalDays(stability: number, retention = REQUEST_RETENTION): number {
  const i = (stability / FACTOR) * (Math.pow(retention, 1 / DECAY) - 1);
  return clamp(Math.round(i), 1, MAX_INTERVAL_DAYS);
}

/** Verwerk één beoordeling. Geeft een nieuwe kaart terug (geen mutatie). */
export function review(card: MemoryCard, rating: Rating, now: number): MemoryCard {
  const c: MemoryCard = { ...card, reps: card.reps + 1, lastReview: now };
  const r = retrievability(card, now);

  if (card.state === "new") {
    c.stability = initStability(rating);
    c.difficulty = initDifficulty(rating);
    return enterLearning(c, rating, now, LEARNING_STEPS_MIN, "learning");
  }

  if (card.state === "learning" || card.state === "relearning") {
    // Binnen dezelfde dag: stabiliteit alleen licht bijwerken.
    c.difficulty = nextDifficulty(card.difficulty, rating);
    const steps = card.state === "learning" ? LEARNING_STEPS_MIN : RELEARNING_STEPS_MIN;
    if (rating === 1) {
      return { ...c, step: 0, due: now + steps[0] * MIN_MS };
    }
    const nextStep = rating === 4 ? steps.length : card.step + 1;
    if (nextStep >= steps.length) return graduate(c, now);
    return { ...c, step: nextStep, due: now + steps[nextStep] * MIN_MS };
  }

  // review-state
  c.difficulty = nextDifficulty(card.difficulty, rating);
  if (rating === 1) {
    c.lapses = card.lapses + 1;
    c.stability = forgetStability(card.difficulty, card.stability, r);
    c.state = "relearning";
    c.step = 0;
    c.due = now + RELEARNING_STEPS_MIN[0] * MIN_MS;
    return c;
  }
  c.stability = recallStability(card.difficulty, card.stability, r, rating);
  c.state = "review";
  c.due = now + intervalDays(c.stability) * DAY_MS;
  return c;
}

function enterLearning(c: MemoryCard, rating: Rating, now: number, steps: number[], state: CardState): MemoryCard {
  if (rating === 4) return graduate(c, now);
  const step = rating === 1 ? 0 : Math.min(1, steps.length - 1);
  return { ...c, state, step, due: now + steps[step] * MIN_MS };
}

function graduate(c: MemoryCard, now: number): MemoryCard {
  const days = Math.max(1, intervalDays(c.stability));
  return { ...c, state: "review", step: 0, due: now + days * DAY_MS };
}
