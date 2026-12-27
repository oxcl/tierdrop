export function GET() {
  const client = process.env.NEXT_PUBLIC_ADSENSE_CLIENT;
  if (!client) return new Response("Not found", { status: 404 });
  return new Response(`google.com, ${client.replace("ca-", "")}, DIRECT, f08c47fec0942fa0\n`);
}
