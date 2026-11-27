import { MixedText } from "@/components/mixed-text";
import type { FinalDocument } from "@/db/schema";
import { fields } from "@/lib/final-ai";

export function FinalText({ doc }: { doc: FinalDocument }) {
  return <article className="final-text min-w-0 break-words">
    <h1 className="text-3xl font-bold" dir="auto"><MixedText text={doc.title} /></h1>
    {(["question", "evidences", "consensus", "ruling"] as const).map((key) => <section className="my-5" key={key}>
      <h2 className="text-xl font-bold">{fields[key]}</h2>
      {doc[key].split(/\n+/).map((line, index) => <p key={index} dir="auto" className="whitespace-pre-wrap"><MixedText text={line} /></p>)}
    </section>)}
  </article>;
}
