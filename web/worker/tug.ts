import { DurableObject } from "cloudflare:workers";
import { getSet } from "./store.ts";

/** What everyone on a rope gets told. `you` and `seen` differ per person. */
export type Rope = {
  phase: "lobby" | "count" | "pull" | "won" | "over";
  /** Which set the photos are from, by id. */
  set: string; pair: [number, number]; count: number; score: [number, number]; crowd: [number, number];
  /** -100 (side 1 has it) to 100 (side 0 has it). */
  pull: number;
  /** How far one tap from your side goes right now. */
  step: number;
  you: 0 | 1;
  /** How many of your taps have counted so far. */
  seen: number;
};
type Puller = { side: 0 | 1; seen: number; credit: number; at: number };

const MOST = 200;
/** Nobody taps faster than this with their own fingers. */
const PER_SECOND = 25;
const IDLE_MS = 5 * 60_000;

/** One tug of war. Everyone holds a socket to it, and nothing is stored: when they've all left, it's gone. */
export class Tug extends DurableObject<Env> {
  private people = new Map<WebSocket, Puller>();
  private set = "";
  private size = 0;
  private deck: number[] = [];
  private game = { phase: "lobby" as Rope["phase"], pair: [0, 1] as [number, number], count: 0, score: [0, 0] as [number, number], pull: 0 };
  private since = 0;
  private next?: ReturnType<typeof setTimeout>;
  private beat?: ReturnType<typeof setInterval>;
  private idle?: ReturnType<typeof setTimeout>;

  async fetch(req: Request): Promise<Response> {
    if (this.people.size >= MOST) return new Response("Full", { status: 403 });
    // Whoever is first decides what it's about.
    if (!this.set) {
      const set = await getSet(new URL(req.url).searchParams.get("set") ?? "");
      // Two people may have been waiting for that at once.
      if (!this.set) [this.set, this.size] = set ? [set.id, set.pics.length] : ["women", (await getSet("women"))!.pics.length];
    }
    const { 0: theirs, 1: ours } = new WebSocketPair();
    ours.accept();
    const [a, b] = this.crowd;
    this.people.set(ours, { side: b < a ? 1 : 0, seen: 0, credit: PER_SECOND, at: Date.now() });
    ours.addEventListener("message", (e) => this.hear(ours, e.data));
    const gone = () => this.leave(ours);
    ours.addEventListener("close", gone);
    ours.addEventListener("error", gone);
    this.awake();
    this.tell();
    return new Response(null, { status: 101, webSocket: theirs });
  }

  private get crowd(): [number, number] {
    const n: [number, number] = [0, 0];
    for (const p of this.people.values()) n[p.side]++;
    return n;
  }

  /** A forgotten phone shouldn't hold the rope forever. */
  private awake() {
    clearTimeout(this.idle);
    this.idle = setTimeout(() => { for (const ws of [...this.people.keys()]) { ws.close(4000, "idle"); this.leave(ws); } }, IDLE_MS);
  }

  private leave(ws: WebSocket) {
    if (!this.people.delete(ws)) return;
    if (this.people.size < 2) {
      this.stop();
      this.game = { ...this.game, phase: "lobby", score: [0, 0], pull: 0 };
      if (!this.people.size) clearTimeout(this.idle);
    } else {
      // An empty side gets someone from the other one.
      const empty = this.crowd.indexOf(0);
      if (empty >= 0) this.people.values().next().value!.side = empty as 0 | 1;
    }
    this.tell();
  }

  private hear(ws: WebSocket, data: unknown) {
    const p = this.people.get(ws);
    let m: { tap?: unknown; go?: unknown } | null = null;
    try { m = JSON.parse(String(data)); } catch {}
    if (!p || !m) return;
    this.awake();
    const { phase } = this.game;
    if (m.go && (phase === "lobby" || phase === "over") && this.people.size > 1) {
      this.game.score = [0, 0];
      return this.count(3);
    }
    const taps = Math.floor(Number(m.tap));
    if (!(taps > 0)) return;
    p.seen += taps;
    const now = Date.now();
    p.credit = Math.min(PER_SECOND, p.credit + ((now - p.at) / 1000) * PER_SECOND);
    p.at = now;
    const real = Math.min(taps, Math.floor(p.credit));
    p.credit -= real;
    if (phase !== "pull") return;
    this.game.pull += (p.side ? -1 : 1) * real * this.step(p.side);
    if (Math.abs(this.game.pull) >= 100) this.win(this.game.pull > 0 ? 0 : 1);
  }

  /** A bigger team pulls less per person. Taps get stronger over time, so no round lasts forever. */
  private step(side: 0 | 1) {
    const secs = this.game.phase === "pull" ? (Date.now() - this.since) / 1000 : 0;
    return (5 + secs * 0.6) / Math.max(1, this.crowd[side]);
  }

  private count(n: number) {
    if (n === 3) {
      if (this.deck.length < 2) this.deck = Array.from({ length: this.size }, (_, k) => [Math.random(), k]).sort((a, b) => a[0] - b[0]).map(([, k]) => k);
      this.game.pair = [this.deck.pop()!, this.deck.pop()!];
      this.game.pull = 0;
    }
    Object.assign(this.game, { phase: n ? "count" : "pull", count: n });
    if (n) this.next = setTimeout(() => this.count(n - 1), 800);
    else {
      this.since = Date.now();
      this.beat = setInterval(() => this.tell(), 60);
    }
    this.tell();
  }

  private win(side: 0 | 1) {
    this.stop();
    this.game.score[side]++;
    Object.assign(this.game, { phase: "won", pull: side ? -100 : 100 });
    this.tell();
    this.next = setTimeout(() => {
      if (this.game.score[side] < 2) return this.count(3);
      this.game.phase = "over";
      this.tell();
    }, 1700);
  }

  private stop() { clearTimeout(this.next); clearInterval(this.beat); }

  private tell() {
    const all = { ...this.game, set: this.set, crowd: this.crowd };
    for (const [ws, p] of this.people) {
      try { ws.send(JSON.stringify({ ...all, you: p.side, seen: p.seen, step: this.step(p.side) } satisfies Rope)); } catch {}
    }
  }
}
