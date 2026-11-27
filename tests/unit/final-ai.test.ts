import { expect, test } from "vitest";
import { quorum, arabicWarnings, modelDraft } from "@/lib/final-ai";

test("an objection survives edits and blocks even the head", () => {
  const voters = [{ id: "head", isBoardHead: true }, { id: "other", isBoardHead: false }];
  const head = { userId: "head", decision: "approve", contentHash: "new" } as const;
  const objection = { userId: "other", decision: "object", contentHash: "old" } as const;
  expect(quorum(voters, [head, objection], "new")).toEqual({ quorumMet: true, hasObjection: true });
  expect(quorum(voters, [head, { ...objection, decision: "approve", contentHash: "new" }, objection], "new").hasObjection).toBe(false);
  expect(quorum(voters, [head], "old").quorumMet).toBe(false);
});

test("Arabic quotations are checked verbatim", () => {
  expect(arabicWarnings("قال الله / حديث جديد", ["قال الله"])).toEqual(["حديث جديد"]);
});

test("rate limiting falls through and total failure yields a manual draft", async () => {
  const sections = { title: "T", question: "Q", evidences: "E", consensus: "C", ruling: "R" };
  const config = { AI_MODELS: "first:free,second:free", AI_BASE_URL: "https://example.com", OPENROUTER_API_KEY: "test" };
  let attempts = 0;
  const result = await modelDraft(config, "T", "Q", [], async () => ++attempts === 1
    ? new Response(null, { status: 429 })
    : Response.json({ choices: [{ message: { content: JSON.stringify(sections) } }] }));
  expect(result).toEqual({ sections, model: "second:free" });
  expect(await modelDraft(config, "T", "Q", [], async () => new Response(null, { status: 503 }))).toBeNull();
});

test("a strict majority can publish without a head", () => {
  const voters = ["a", "b", "c", "d"].map((id) => ({ id, isBoardHead: false }));
  const votes = ["a", "b", "c"].map((userId) => ({ userId, decision: "approve" as const, contentHash: "v1" }));
  expect(quorum(voters, votes.slice(0, 2), "v1").quorumMet).toBe(false);
  expect(quorum(voters, votes, "v1").quorumMet).toBe(true);
});
