import { DurableObject } from "cloudflare:workers";
import { Oops } from "./store.ts";

/** Counts things per visitor for a while, then forgets the visitor. */
export class Limiter extends DurableObject<Env> {
  /** How often this happened within [ms], this time included. */
  async hits(kind: string, ms: number): Promise<number> {
    const recent = [...(this.ctx.storage.kv.get<number[]>(kind) ?? []).filter((t) => Date.now() - t < ms), Date.now()];
    this.ctx.storage.kv.put(kind, recent.slice(-200));
    await this.ctx.storage.setAlarm(Date.now() + 3_600_000);
    return recent.length;
  }
  async alarm() { await this.ctx.storage.deleteAll(); }
}

export async function throttle(env: Env, ip: string, kind: string, most: number, ms: number) {
  if ((await env.LIMITS.getByName(ip).hits(kind, ms)) > most) throw new Oops(429, "Too much at once from here. Try again in a while.");
}
