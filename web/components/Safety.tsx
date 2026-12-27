import { useRouter } from "@/lib/router";
import { useState } from "react";
import { api } from "@/lib/api";

const REASONS = ["Hateful or harassing", "Sexual or violent", "Uses someone's photo without consent", "Spam or something else"];

export function Safety({ setId, authorId, author }: { setId: string; authorId: string; author: string }) {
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
          <strong>What's wrong with this set?</strong>
          {REASONS.map((reason) => (
            <button key={reason} className="a-btn quiet" onClick={() => run(api("/reports", "POST", { kind: "set", id: setId, reason }), "Thanks. We'll take a look.")}>{reason}</button>
          ))}
          <button className="a-btn quiet" onClick={() => run(api("/reports", "POST", { kind: "user", id: authorId, reason: "user reported" }), "Thanks. We'll take a look.")}>Report {author === "Guest" ? "whoever made it" : author}</button>
          <button className="a-btn quiet" onClick={() => run(api("/blocks", "POST", { id: authorId }), `You won't see sets from them any more.`, () => router.push("/"))}>Block {author === "Guest" ? "whoever made it" : author}</button>
        </>
      )}
      <button className="link" onClick={() => { setOpen(false); setNote(""); }}>Close</button>
    </div>
  );
}
