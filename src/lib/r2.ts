import { randomUUID } from "node:crypto";
import { AwsClient } from "aws4fetch";
import { env } from "./env";
import { ownedUpload, uploadSpec } from "./upload-spec";

function storage(key: string) {
  const config = env();
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET } = config;
  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET) throw new Error("R2 credentials are missing");
  const mock = config.TURSO_DATABASE_URL.startsWith("file:") ? process.env.R2_LOCAL_PORT : undefined;
  if (mock && !/^\d{4,5}$/.test(mock)) throw new Error("Invalid local mock port");
  const origin = mock ? `http://127.0.0.1:${mock}` : `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`;
  const url = new URL(`/${encodeURIComponent(R2_BUCKET)}/${key.split("/").map(encodeURIComponent).join("/")}`, origin);
  const client = new AwsClient({ accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY, service: "s3", region: "auto", retries: 0 });
  return { client, url };
}

export async function presignUpload(userId: string, spec: NonNullable<ReturnType<typeof uploadSpec>>) {
  const key = `u/${userId}/${spec.bytes}-${randomUUID()}.${spec.extension}`;
  const { client, url } = storage(key);
  url.searchParams.set("X-Amz-Expires", "300");
  const request = await client.sign(url, {
    method: "PUT",
    headers: { "Content-Type": spec.mime, "Content-Length": String(spec.bytes), "If-None-Match": "*" },
    aws: { signQuery: true, allHeaders: true },
  });
  return { key, url: request.url };
}

export async function verifyUpload(userId: string, key: string) {
  const spec = ownedUpload(userId, key);
  if (!spec) return null;
  const { client, url } = storage(key);
  const head = await client.fetch(url, { method: "HEAD", redirect: "error" });
  if (!head.ok || head.headers.get("content-type") !== spec.mime || head.headers.get("content-length") !== String(spec.bytes)) return null;
  const read = await client.fetch(url, { headers: { Range: "bytes=0-29" }, redirect: "error" });
  if (read.status !== 206) { await read.body?.cancel(); return null; }
  const data = new Uint8Array(await read.arrayBuffer());
  const text = String.fromCharCode(...data);
  if (spec.mime === "application/pdf") {
    return text.startsWith("%PDF-") ? { r2Key: key, bytes: spec.bytes, mime: spec.mime, width: null, height: null } : null;
  }
  if (data.length < 30 || !text.startsWith("RIFF") || text.slice(8, 12) !== "WEBP") return null;
  const view = new DataView(data.buffer);
  let width: number;
  let height: number;
  switch (text.slice(12, 16)) {
    case "VP8X":
      width = 1 + (view.getUint32(24, true) & 0xffffff);
      height = 1 + data[27] + data[28] * 256 + data[29] * 65536;
      break;
    case "VP8L": {
      const packed = view.getUint32(21, true);
      width = 1 + (packed & 0x3fff);
      height = 1 + ((packed >>> 14) & 0x3fff);
      break;
    }
    case "VP8 ":
      width = view.getUint16(26, true) & 0x3fff;
      height = view.getUint16(28, true) & 0x3fff;
      break;
    default: return null;
  }
  return width > 0 && height > 0 && width <= 1600 && height <= 1600 ?
    { r2Key: key, bytes: spec.bytes, mime: spec.mime, width, height } : null;
}

export function readObject(key: string) {
  const { client, url } = storage(key);
  return client.fetch(url, { redirect: "error" });
}
