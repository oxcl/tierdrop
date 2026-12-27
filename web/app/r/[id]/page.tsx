import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ResultView } from "@/components/ResultView";
import { viewer } from "@/lib/server";
import { getResult } from "@/lib/store";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ new?: string }> };
const load = cache(getResult);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const r = await load((await params).id);
  if (!r) return {};
  const title = `${r.name} crowned ${r.list.items[r.order[0]].name}`;
  const description = `See the full "${r.list.title}" tier list, then play it yourself and compare.`;
  const images = [{ url: `/r/${r.id}/card?c=og`, width: 1200, height: 630 }];
  return { title, description, openGraph: { title, description, images }, twitter: { card: "summary_large_image", images }, robots: { index: false } };
}

export default async function ResultPage({ params, searchParams }: Props) {
  const r = await load((await params).id);
  if (!r) notFound();
  const mine = (await viewer())?.id === r.userId;
  return <ResultView result={r} mine={mine} fresh={mine && "new" in (await searchParams)} />;
}
