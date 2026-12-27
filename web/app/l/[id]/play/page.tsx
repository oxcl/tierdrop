import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Player } from "@/components/Player";
import { viewer } from "@/lib/server";
import { getList } from "@/lib/store";

export const metadata: Metadata = { title: "Playing", robots: { index: false } };

export default async function Play({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ vs?: string }> }) {
  const list = await getList((await params).id, await viewer());
  if (!list) notFound();
  const { vs } = await searchParams;
  return <Player list={list} vs={typeof vs === "string" ? vs : undefined} />;
}
