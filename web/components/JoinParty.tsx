"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import { wake } from "@/lib/sound";
import { Drip, Sticker } from "./bits";

/** Opens a party on a list. Asks for a name first if there isn't one yet. */
export function StartParty({ listId, name, className = "btn white", children = "Play together" }: { listId: string; name?: string; className?: string; children?: string }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const known = name && name !== "Guest" ? name : "";
  const go = async (as: string) => {
    wake();
    setBusy(true);
    setError("");
    try {
      const { code } = await api("/parties", "POST", { listId, name: as });
      router.push(`/p/${code}`);
    } catch (e) {
      setError((e as Error).message);
      setAsking(true);
      setBusy(false);
    }
  };
  return (
    <>
      <button className={className} disabled={busy} onClick={() => (known ? go(known) : setAsking(true))}>{busy ? "Opening…" : children}</button>
      {asking && <AskName known={known} busy={busy} error={error} onClose={() => setAsking(false)} onName={go} />}
    </>
  );
}

function AskName({ known, busy, error, onClose, onName }: { known: string; busy: boolean; error: string; onClose: () => void; onName: (name: string) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState(known);
  useEffect(() => ref.current?.showModal(), []);
  return (
    <dialog ref={ref} className="ask" onClose={onClose}>
      <Drip mood="wow" size={96} /><h2>What do they call you?</h2><p>Everyone in the party sees this name.</p>
      <form onSubmit={(e) => { e.preventDefault(); onName(name); }}>
        <input value={name} maxLength={24} placeholder="Your name" aria-label="Your name" autoComplete="nickname" autoFocus onChange={(e) => setName(e.target.value)} />
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn" disabled={busy || !name.trim()}>{busy ? "Opening…" : "Open the party"}</button>
      </form>
      <button className="link" onClick={onClose}>Not now</button>
    </dialog>
  );
}

/** The multiplayer strip on the home page: start a party, or type a code to join one. */
export function PartyBar({ listId, name }: { listId?: string; name?: string }) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const join = (e: FormEvent) => { e.preventDefault(); wake(); if (code.length === 4) router.push(`/p/${code}`); };
  return (
    <section className="partybar">
      <span className="gang" aria-hidden="true">{["🦊", "🐼", "🦄"].map((e) => <Sticker key={e} item={{ name: "", emoji: e, image: null }} />)}</span>
      <div><h2>Better with friends</h2><p>Same cards, same time. See who picks what.</p></div>
      <div className="ways">
        {listId && <StartParty listId={listId} name={name} className="btn sun">Start a party</StartParty>}
        <form onSubmit={join}>
          <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4))} placeholder="CODE" aria-label="Party code" autoComplete="off" autoCapitalize="characters" spellCheck={false} />
          <button className="btn" disabled={code.length !== 4}>Join</button>
        </form>
      </div>
    </section>
  );
}
