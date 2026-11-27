export const dynamic = "force-dynamic";

export function GET() {
  const fingerprint = process.env.TWA_SHA256_FINGERPRINT?.trim().toUpperCase();
  if (!fingerprint || !/^(?:[A-F0-9]{2}:){31}[A-F0-9]{2}$/.test(fingerprint)) {
    return Response.json([], { status: 404, headers: { "Cache-Control": "no-store" } });
  }

  return Response.json([{
    relation: ["delegate_permission/common.handle_all_urls"],
    target: { namespace: "android_app", package_name: "app.tahqiqaat", sha256_cert_fingerprints: [fingerprint] },
  }], { headers: { "Cache-Control": "public, max-age=300" } });
}
