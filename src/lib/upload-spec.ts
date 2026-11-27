export const uploadLimit = 150 * 1024;
export const attachmentLimit = 10;

export function uploadSpec(mime: unknown, bytes: unknown) {
  if (typeof bytes !== "number" || !Number.isInteger(bytes) || bytes < 1 || bytes > uploadLimit) return null;
  if (mime === "image/webp") return { mime, bytes, extension: "webp" } as const;
  if (mime === "application/pdf") return { mime, bytes, extension: "pdf" } as const;
  return null;
}

export function ownedUpload(userId: string, key: string) {
  const prefix = `u/${userId}/`;
  if (!key.startsWith(prefix)) return null;
  const match = /^(\d{1,6})-[a-f0-9-]{36}\.(webp|pdf)$/.exec(key.slice(prefix.length));
  return match ? uploadSpec(match[2] === "webp" ? "image/webp" : "application/pdf", Number(match[1])) : null;
}
