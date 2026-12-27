/** Lets Android verify that share links may open straight in the app. */
export function GET() {
  const prints = process.env.ANDROID_CERT_SHA256?.split(",").map((s) => s.trim()).filter(Boolean) ?? [];
  return Response.json(
    prints.length
      ? [{ relation: ["delegate_permission/common.handle_all_urls"], target: { namespace: "android_app", package_name: "com.tierdrop.app", sha256_cert_fingerprints: prints } }]
      : [],
  );
}
