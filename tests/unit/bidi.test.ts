import { describe, expect, it } from "vitest";
import { hasArabic, isArabicBlock, splitRuns } from "@/lib/bidi";

describe("splitRuns", () => {
  it("keeps a multi-word Arabic phrase as one run and Bangla around it", () => {
    const runs = splitRuns("বলা হয়েছে ٱلْحَمْدُ لِلَّهِ رَبِّ এবং শেষ");
    expect(runs.map((r) => r.arabic)).toEqual([false, true, false]);
    expect(runs[1].text).toBe("ٱلْحَمْدُ لِلَّهِ رَبِّ");
  });
  it("is lossless", () => {
    const t = "a ب ج، text ﷺ end";
    expect(splitRuns(t).map((r) => r.text).join("")).toBe(t);
  });
  it("no Arabic = single run; empty = none", () => {
    expect(splitRuns("শুধু বাংলা")).toEqual([{ text: "শুধু বাংলা", arabic: false }]);
    expect(splitRuns("")).toEqual([]);
  });
});

describe("isArabicBlock", () => {
  it("ayah with tashkeel is Arabic", () => {
    expect(isArabicBlock("بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ")).toBe(true);
  });
  it("Bangla and English are not", () => {
    expect(isArabicBlock("এটি একটি বাংলা বাক্য")).toBe(false);
    expect(isArabicBlock("plain english")).toBe(false);
  });
  it("short Arabic phrase inside Bangla stays LTR block", () => {
    expect(isArabicBlock("সূরা ফাতিহা পড়া ফরয, বলা হয়েছে ٱلْحَمْدُ لِلَّهِ এবং আরও অনেক কথা")).toBe(false);
  });
  it("ﷺ ligature and extended Arabic letters count (U+FDFA, U+08A0)", () => {
    expect(isArabicBlock("ﷺ")).toBe(true);
    expect(isArabicBlock("ࢠࢡࢢ")).toBe(true);
  });
  it("empty / digits / punctuation are not Arabic blocks", () => {
    expect(isArabicBlock("")).toBe(false);
    expect(isArabicBlock("123 ... ٣٤")).toBe(false);
  });
});

describe("hasArabic", () => {
  it("detects Quranic annotation marks (U+08D3)", () => {
    expect(hasArabic("࣓")).toBe(true);
    expect(hasArabic("abc")).toBe(false);
  });
});
