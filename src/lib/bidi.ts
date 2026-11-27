// Full Arabic-script ranges. The basic ؀-ۿ alone misses Quranic marks (\u08xx),
// presentation forms and the ﷺ / ﷽ ligatures (\uFDxx).
const ARABIC = /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/;

export const hasArabic = (text: string) => ARABIC.test(text);

export type Run = { text: string; arabic: boolean };

// Consecutive Arabic words (spaces / ZWNJ / ZWJ between them stay inside the run).
const ARABIC_RUN = /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]+(?:[\s‌‍]+[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]+)*/g;

/** Split mixed text into Arabic / non-Arabic runs so Arabic can be styled (bigger Naskh) inline. */
export function splitRuns(text: string): Run[] {
  const runs: Run[] = [];
  let last = 0;
  for (const m of text.matchAll(ARABIC_RUN)) {
    if (m.index > last) runs.push({ text: text.slice(last, m.index), arabic: false });
    runs.push({ text: m[0], arabic: true });
    last = m.index + m[0].length;
  }
  if (last < text.length) runs.push({ text: text.slice(last), arabic: false });
  return runs;
}

/** True when Arabic letters are the majority (>60%) of all letters: style the block as Naskh. */
export function isArabicBlock(text: string): boolean {
  let letters = 0;
  let arabic = 0;
  for (const ch of text) {
    if (!/\p{L}/u.test(ch)) continue;
    letters++;
    if (ARABIC.test(ch)) arabic++;
  }
  return letters > 0 && arabic / letters > 0.6;
}
