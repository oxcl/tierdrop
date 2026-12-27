import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { Drip } from "@/components/bits";
import { StartParty } from "@/components/JoinParty";
import { GroupPage } from "@/components/Party";
import { Safety } from "@/components/Safety";
import { getGroup } from "@/lib/party";
import { viewer } from "@/lib/server";

type Props = { params: Promise<{ id: string }> };
const load = cache(getGroup);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const r = await load((await params).id);
  if (!r) return {};
  const title = `${r.name} crowned ${r.list.items[r.order[0]].name}`;
  const description = `The tier list they made together for "${r.list.title}". Start a party and make yours.`;
  const images = [{ url: `/g/${r.id}/card?c=og`, width: 1200, height: 630 }];
  return { title, description, openGraph: { title, description, images }, twitter: { card: "summary_large_image", images }, robots: { index: false } };
}

export default async function Group({ params }: Props) {
  const r = await load((await params).id);
  if (!r) notFound();
  return (
    <GroupPage r={r}>
      <section className="dare"><Drip mood="wow" size={96} /><h2>Would your friends agree?</h2><p>Play the same list together, live, on your own phones.</p><StartParty listId={r.list.id} name={(await viewer())?.name} className="btn">Start a party</StartParty></section>
      <Safety listId={r.list.id} authorId={r.list.authorId} author={r.list.author} />
    </GroupPage>
  );
}
