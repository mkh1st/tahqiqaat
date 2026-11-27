import { expect, test } from "vitest";
import { uploadSpec, ownedUpload } from "../../src/lib/upload-spec";
import { compressCanvas } from "../../src/lib/compress-image";

test("only accepts supported types and exact bounded integer lengths", () => {
  expect(uploadSpec("image/png", 10)).toBeNull();
  expect(uploadSpec("image/webp", 151 * 1024)).toBeNull();
  expect(uploadSpec("application/pdf", 1.5)).toBeNull();
  expect(uploadSpec("image/webp", 150 * 1024)).toEqual({ mime: "image/webp", bytes: 153600, extension: "webp" });
  const key = "u/alice/100-00000000-0000-4000-8000-000000000000.webp";
  expect(ownedUpload("alice", key)?.bytes).toBe(100);
  expect(ownedUpload("bob", key)).toBeNull();
  expect(ownedUpload("alice", key + "/other")).toBeNull();
});

test("WebP compressor reduces quality and dimensions", async () => {
  const attempts: number[] = [];
  const image = await compressCanvas(3200, 1600, async (width, _height, quality) => {
    attempts.push(width);
    return new Blob([new Uint8Array(width === 1600 || quality > 0.4 ? 160000 : 100)], { type: "image/webp" });
  });
  expect(image.width).toBeLessThan(1600);
  expect(image.height).toBe(image.width / 2);
  expect(attempts.length).toBeGreaterThan(5);
});
