import { applyD1Migrations, runInDurableObject } from "cloudflare:test";
import { env, exports } from "cloudflare:workers";

declare global { namespace Cloudflare { interface Env { MIGRATIONS: Parameters<typeof applyD1Migrations>[1] } } }

export const setUp = () => applyD1Migrations(env.DB, env.MIGRATIONS);

/** Asks the real Worker, the way the app does. */
export async function call(method: "GET" | "POST" | "PATCH" | "DELETE", path: string, token = "", body?: unknown, headers: Record<string, string> = {}) {
  const res = await exports.default.fetch(new Request(`https://x/api${path}`, {
    method, body: body === undefined ? undefined : body instanceof Uint8Array ? (body as any) : JSON.stringify(body),
    headers: { "content-type": "application/json", "x-tierdrop-app": "1", ...(token && { authorization: `Bearer ${token}` }), ...headers },
  }));
  return { status: res.status, body: (await res.json()) as any, headers: res.headers };
}

let people = 0;
/** Everyone gets a network of their own, because one network may only make so many players. */
export const person = async () => (await call("POST", "/session", "", {}, { "cf-connecting-ip": `10.0.0.${people++}` })).body as { token: string; user: { id: string } };

/** Reaches into a live party, to move its clock. */
export const tamper = (code: string, change: (live: any) => void) => (runInDurableObject as any)(env.ROOMS.getByName(code), (room: any) => change(room.live));
