import { normalize } from "./textMatch";

export type TypedGrade = "correct" | "spelling" | "wrong";

function lev(a: string, b: string): number {
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const t = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = t;
    }
  }
  return dp[b.length];
}

const tidy = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

/** Beoordeelt een getypt antwoord:
 * - "correct": exact goed (hoofdletters en spaties genegeerd, accenten tellen mee)
 * - "spelling": betekenis/woord herkend, maar accent of een kleine typfout wijkt af
 * - "wrong": ander woord */
export function gradeTyped(typed: string, answer: string): TypedGrade {
  const t = tidy(typed);
  const a = tidy(answer);
  if (!t) return "wrong";
  if (t === a) return "correct";
  const nt = normalize(typed);
  const na = normalize(answer);
  if (nt === na) return "spelling"; // alleen accenten/leestekens
  if (na.length >= 5 && lev(nt, na) === 1) return "spelling"; // één typfout in langer woord
  return "wrong";
}

/** NL-betekenis kan meerdere delen hebben ("zeggen / vertellen"); elk deel is goed. */
export function nlVariants(nl: string): string[] {
  return nl
    .split(/\s*\/\s*|\s*,\s*|\s*;\s*/)
    .map((x) => x.replace(/\(.*?\)/g, "").trim())
    .filter(Boolean);
}
