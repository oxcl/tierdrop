import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { Party } from "@/components/Party";
import { getParty, guarded, ipOf } from "@/lib/party";
import { viewer } from "@/lib/server";
import { Oops } from "@/lib/store";

type Props = { params: Promise<{ code: string }> };
const load = cache(async (code: string) => {
  try {
    const user = await viewer();
    return await guarded(ipOf(await headers()), user, code, () => getParty(code, user));
  } catch (e) {
    if (e instanceof Oops) return null;
    throw e;
  }
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await load((await params).code);
  if (!p) return { title: "Party" };
  const host = p.players.find((x) => x.id === p.hostId)?.name;
  const title = host ? `Join ${host}'s party` : "Join the party";
  const description = `Rank "${p.list.title}" together, live. Code: ${p.code}`;
  return { title, description, openGraph: { title, description }, robots: { index: false } };
}

export default async function PartyPage({ params }: Props) {
  const { code } = await params;
  const p = await load(code);
  if (!p) notFound();
  if (p.code !== code) redirect(`/p/${p.code}`);
  const me = await viewer();
  return <Party initial={p} name={me && me.name !== "Guest" ? me.name : ""} />;
}
