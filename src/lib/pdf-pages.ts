import { getDocument, PDFWorker } from "pdfjs-dist";
import { compressDrawable } from "./compress-image";

export async function* rasterizePdf(file: File, available: number) {
  const port = new Worker(new URL("./pdf-worker.ts", import.meta.url), { type: "module" });
  const worker = PDFWorker.create({ port });
  const task = getDocument({ data: await file.arrayBuffer(), worker, useSystemFonts: true });
  try {
    const pdf = await task.promise;
    if (pdf.numPages > 20 || pdf.numPages > available) throw new Error("Too many PDF pages");
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const size = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: Math.min(2, 1600 / Math.max(size.width, size.height)) });
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.ceil(viewport.width));
      canvas.height = Math.max(1, Math.ceil(viewport.height));
      try {
        await page.render({ canvas, viewport }).promise;
        yield (await compressDrawable(canvas, canvas.width, canvas.height)).blob;
      } finally { page.cleanup(); }
    }
  } finally {
    try { await task.destroy(); } finally { worker.destroy(); port.terminate(); }
  }
}
