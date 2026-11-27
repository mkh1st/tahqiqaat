import { splitRuns } from "@/lib/bidi";

/** Renders mixed Bangla/English/Arabic text; Arabic runs get their own RTL isolate in larger Naskh. */
export function MixedText({ text }: { text: string }) {
  return splitRuns(text).map((r, i) =>
    r.arabic ? (
      <span key={i} lang="ar" dir="rtl" className="ar-inline">
        {r.text}
      </span>
    ) : (
      r.text
    ),
  );
}
