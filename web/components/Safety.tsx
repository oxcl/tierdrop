"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";

const REASONS = ["Hateful or harassing", "Sexual or violent", "Uses someone's photo without consent", "Spam or something else"];

export function Safety({ listId, authorId, author }: { listId: string; authorId: string; author: string }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const router = useRouter();
  const run = (work: Promise<unknown>, done: string, then?: () => void) =>
    work.then(() => (setNote(done), then?.()), (e) => setNote(e.message));
  if (!open) return <button className="link" onClick={() => setOpen(true)}>Report or block</button>;
  return (
    <div className="safety">
      {note ? <p role="status">{note}</p> : (
        <>
          <strong>What's wrong with this list?</strong>
          {REASONS.map((reason) => (
            <button key={reason} className="btn ghost small" onClick={() => run(api("/reports", "POST", { kind: "list", id: listId, reason }), "Thanks. We'll take a look.")}>{reason}</button>
          ))}
          <button className="btn ghost small" onClick={() => run(api("/reports", "POST", { kind: "user", id: authorId, reason: "user reported" }), "Thanks. We'll take a look.")}>Report {author}</button>
          <button className="btn ghost small" onClick={() => run(api("/blocks", "POST", { id: authorId }), `You won't see lists from ${author} any more.`, () => router.push("/"))}>Block {author}</button>
        </>
      )}
      <button className="link" onClick={() => { setOpen(false); setNote(""); }}>Close</button>
    </div>
  );
}
