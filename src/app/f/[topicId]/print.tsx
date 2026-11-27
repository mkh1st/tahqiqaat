"use client";

export function PrintButton() {
  return <button className="min-h-12 rounded border px-4 font-bold print:hidden" onClick={() => window.print()}>প্রিন্ট / PDF</button>;
}
