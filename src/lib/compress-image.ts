import { uploadLimit } from "./upload-spec";

export async function compressCanvas(width: number, height: number, encode: (width: number, height: number, quality: number) => Promise<Blob>) {
  const scale = Math.min(1, 1600 / Math.max(width, height));
  let w = Math.max(1, Math.round(width * scale));
  let h = Math.max(1, Math.round(height * scale));
  for (let step = 0; step < 12; step++) {
    for (const quality of [0.8, 0.7, 0.6, 0.5, 0.4]) {
      const blob = await encode(w, h, quality);
      if (blob.type !== "image/webp") throw new Error("WebP encoding unavailable");
      if (blob.size > 0 && blob.size <= uploadLimit) return { blob, width: w, height: h };
    }
    w = Math.max(1, Math.floor(w * 0.8));
    h = Math.max(1, Math.floor(h * 0.8));
  }
  throw new Error("Image could not fit the upload limit");
}

export async function compressImage(file: Blob) {
  const bitmap = await createImageBitmap(file);
  try { return await compressDrawable(bitmap, bitmap.width, bitmap.height); }
  finally { bitmap.close(); }
}

export function compressDrawable(source: CanvasImageSource, width: number, height: number) {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("Canvas unavailable");
  return compressCanvas(width, height, (w, h, q) => new Promise<Blob>((resolve, reject) => {
    canvas.width = w;
    canvas.height = h;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(source, 0, 0, w, h);
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Image encoding failed")), "image/webp", q);
  }));
}
