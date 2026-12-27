import { beforeAll, describe, expect, it } from "vitest";
import { GAMES, type Question, evidence, rng } from "../lib/engine";
import { alike, nextCard, settle, typical, verdict } from "../lib/party";

process.env.PGLITE_DIR ??= "memory://party";
let call: (method: string, path: string, token?: string, body?: unknown) => Promise<{ status: number; body: any }>;
const names = ["Pizza", "Tacos", "Sushi", "Ramen", "Falafel", "Curry"];
const items = names.map((name) => ({ name, emoji: null, image: null }));

/** Answers a card as someone who ranks the items by `order`. */
function pick({ g, i }: Question, order: number[]): number[] {
  const at = (k: number) => order.indexOf(k);
  const best = i.reduce((b, k, p) => (at(k) < at(i[b]) ? p : b), 0);
  const worst = i.reduce((b, k, p) => (at(k) > at(i[b]) ? p : b), 0);
  switch (g) {
    case "tug": return [best ? 80 : -80];
    case "best": return [best, worst];
    case "slot": return [i.slice(1).filter((k) => at(k) < at(i[0])).length];
    case "tier": return [Math.min(4, Math.floor((at(i[0]) / order.length) * 5))];
    case "king": { let c = i[0]; return i.slice(1).map((k) => { if (at(k) < at(c)) { c = k; return 1; } return 0; }); }
    case "blitz": return [best, 900];
    case "blind": { const s = [...i].sort((x, y) => at(x) - at(y)); return i.map((k) => s.indexOf(k)); }
    default: return [best];
  }
}

beforeAll(async () => {
  const { POST, GET } = await import("../app/api/[...path]/route");
  call = async (method, path, token, body) => {
    const req = new Request(`http://x/api${path}`, {
      method, headers: { ...(token && { authorization: `Bearer ${token}` }), ...(body !== undefined && { "content-type": "application/json" }), "x-tierdrop-app": "1", "x-forwarded-for": "party" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const res = await (method === "GET" ? GET : POST)(req);
    return { status: res.status, body: await res.json() };
  };
});
const person = async () => (await call("POST", "/session", undefined, {})).body as { token: string; user: { id: string } };
const rewind = async (code: string) => (await import("../lib/db")).q("update parties set deadline = now() - interval '1 second' where code = $1", [code]);

describe("comparing answers", () => {
  it("knows same from opposite in every game", () => {
    for (const g of GAMES) {
      const i = { best: [0, 1, 2, 3], slot: [0, 1, 2, 3], king: [0, 1, 2, 3], blind: [0, 1, 2, 3, 4], tier: [0] }[g as string] ?? [0, 1];
      const mine = pick({ g, i }, [0, 1, 2, 3, 4, 5]);
      const theirs = pick({ g, i }, [5, 4, 3, 2, 1, 0]);
      expect(alike(g, i, mine, mine), g).toBe(1);
      expect(alike(g, i, mine, theirs), g).toBeLessThan(0.51);
    }
  });
  it("takes the majority, and breaks ties by what the group already thought", () => {
    const q = { g: "duel" as const, i: [0, 1] };
    expect(typical(q, [[1], [0], [1]], [0, 0])).toEqual([1]);
    expect(typical(q, [[0], [1]], [0, 1])).toEqual([1]);
    expect(typical(q, [[0], [1]], [1, 0])).toEqual([0]);
  });
  it("says who picked what", () => {
    const who = new Map([["a", "Ana"], ["b", "Bo"], ["c", "Cy"]]);
    const c = { g: "duel" as const, i: [0, 1] };
    expect(verdict(c, { a: [0], b: [0], c: [1] }, items, who)).toMatchObject({ text: "Cy against the world!", picks: [{ label: "Pizza", who: ["a", "b"] }, { label: "Tacos", who: ["c"] }] });
    expect(verdict(c, { a: [0], b: [0] }, items, who).text).toBe("Great minds!");
    expect(verdict(c, {}, items, who).picks).toEqual([]);
    expect(verdict({ g: "blitz", i: [0, 1] }, { a: [-1, 3000], b: [-1, 3000] }, items, who).text).toBe("All of you froze!");
    expect(verdict({ g: "slot", i: [0, 1, 2, 3] }, { a: [1] }, items, who).picks[0].label).toBe("Just above Sushi");
  });
  it("finds the group's favourite, with the final's winner on top", () => {
    for (let seed = 0; seed < 25; seed++) {
      const n = 12;
      const rand = rng(seed);
      const all = Array.from({ length: n }, (_, k) => k);
      // Three friends who mostly agree that lower numbers are better.
      const tastes = [0, 1, 2].map(() => all.map((k) => ({ k, s: k + rand() * 4 })).sort((x, y) => x.s - y.s).map((x) => x.k));
      const cards: Question[] = [];
      const answers: Record<string, number[]>[] = [];
      for (let c = nextCard(n, [...GAMES], cards, answers, seed); c; c = nextCard(n, [...GAMES], cards, answers, seed)) {
        cards.push(c);
        answers.push(Object.fromEntries(tastes.map((t, k) => [`p${k}`, pick(c, t)])));
      }
      expect(cards.length).toBeLessThanOrEqual(11);
      const end = settle(n, cards, answers, tastes.map((_, k) => ({ id: `p${k}`, face: k })));
      const final = cards[cards.length - 1];
      const votes = answers[answers.length - 1];
      const first = Object.values(votes).filter(([v]) => v === 0).length;
      expect(end.order[0]).toBe(final.i[first >= 2 ? 0 : 1]);
      expect(end.order[0]).toBeLessThan(5);
      expect([...end.order].sort((x, y) => x - y)).toEqual(all);
      expect(evidence([{ ...final, a: [0] }]).pairs).toHaveLength(1);
    }
  });
});

describe("parties", () => {
  it("plays a whole party with three people", { timeout: 30_000 }, async () => {
    const [ana, bo, cy, stranger] = [await person(), await person(), await person(), await person()];
    const listId = (await call("POST", "/lists", ana.token, { title: "Dinner", items, games: GAMES })).body.id;
    expect((await call("POST", "/parties", ana.token, { listId })).status).toBe(400);
    const { code } = (await call("POST", "/parties", ana.token, { listId, name: "Ana" })).body;
    expect(code).toMatch(/^[B-DF-HJ-NP-TV-XZ]{4}$/);
    const go = (who: { token: string }, path: string, body?: unknown) => call(body === undefined ? "GET" : "POST", `/parties/${code}${path}`, who.token, body);

    expect((await go(ana, "/host", { do: "start" })).status).toBe(400);
    expect((await go(bo, "/join", { name: "Guest" })).status).toBe(400);
    expect((await call("POST", `/parties/${code.toLowerCase()}/join`, bo.token, { name: "Bo" })).status).toBe(200);
    // Same name twice stays tellable apart.
    expect((await go(cy, "/join", { name: "bo" })).body.players.map((p: any) => p.name)).toEqual(["Ana", "Bo", "bo 2"]);
    expect(new Set((await go(cy, "")).body.players.map((p: any) => p.face)).size).toBe(3);
    expect((await go(bo, "/host", { do: "start" })).status).toBe(403);

    let v = (await go(ana, "/host", { do: "start" })).body;
    expect(v).toMatchObject({ phase: "play", n: 0, hostId: ana.user.id, you: ana.user.id });
    expect((await go(stranger, "")).body).toMatchObject({ you: null, question: null });
    expect((await go(stranger, "/answer", { n: 0, a: [0] })).status).toBe(403);
    const tastes = [[ana, [0, 1, 2, 3, 4, 5]], [bo, [0, 1, 2, 3, 5, 4]], [cy, [5, 4, 3, 2, 1, 0]]] as const;
    let cards = 0;
    while (v.phase !== "end" && cards++ < 20) {
      expect((await go(ana, "/answer", { n: v.n, a: [999] })).status).toBe(400);
      // Everyone answers at once. Nobody sees the outcome before the last one is in.
      const seen = await Promise.all(tastes.map(([p, t]) => go(p, "/answer", { n: v.n, a: pick(v.question, [...t]) })));
      expect(seen.every((s) => s.status === 200)).toBe(true);
      v = (await go(ana, "")).body;
      expect(v.phase).toBe("show");
      expect(v.verdict.picks.flatMap((p: any) => p.who).sort()).toEqual([ana, bo, cy].map((p) => p.user.id).sort());
      // Answering again changes nothing.
      expect((await go(ana, "/answer", { n: v.n, a: [0] })).body.phase).toBe("show");
      await rewind(code);
      const all = await Promise.all([ana, bo, cy].map((p) => go(p, "")));
      expect(new Set(all.map((s) => `${s.body.phase} ${s.body.n}`)).size).toBe(1);
      v = all[0].body;
    }
    expect(v.phase).toBe("end");
    expect(v.result.order[0]).toBe(0);
    expect(v.result.name).toBe("Ana, Bo & bo 2");
    expect(v.result.awards[0]).toMatchObject({ title: "Soulmates", line: expect.stringContaining("Ana and Bo") });
    expect(v.result.awards.at(-1)).toMatchObject({ title: "Lone wolf", line: expect.stringContaining("bo 2") });
    expect((await call("GET", `/plays/${v.playId}`)).body).toMatchObject({ userId: ana.user.id, order: expect.arrayContaining([0]) });
    expect((await call("GET", `/lists/${listId}`)).body.players).toBe(3);

    // Another round, on another list, without anyone having to join again.
    const other = (await call("POST", "/lists", ana.token, { title: "Lunch", items, games: ["duel"] })).body.id;
    v = (await go(ana, "/host", { do: "list", listId: other })).body;
    expect(v).toMatchObject({ phase: "lobby", list: { title: "Lunch" }, result: null, playId: null });
    expect(v.players).toHaveLength(3);
    expect((await go(ana, "/host", { do: "start" })).body.question.g).toBe("duel");
  });

  it("doesn't wait for people who vanished, and hands over the host", async () => {
    const { q } = await import("../lib/db");
    const [ana, bo, cy] = [await person(), await person(), await person()];
    const listId = (await call("POST", "/lists", ana.token, { title: "Dinner", items, games: ["duel"] })).body.id;
    const { code } = (await call("POST", "/parties", ana.token, { listId, name: "Ana" })).body;
    for (const [p, name] of [[bo, "Bo"], [cy, "Cy"]] as const) await call("POST", `/parties/${code}/join`, p.token, { name });
    await call("POST", `/parties/${code}/host`, ana.token, { do: "start" });
    await q("update party_players set seen_at = now() - interval '1 minute' where code = $1 and user_id = $2", [code, ana.user.id]);
    await call("POST", `/parties/${code}/answer`, bo.token, { n: 0, a: [0] });
    const v = (await call("POST", `/parties/${code}/answer`, cy.token, { n: 0, a: [0] })).body;
    expect(v).toMatchObject({ phase: "show", hostId: bo.user.id, verdict: { text: "Great minds!" } });
    expect(v.players.find((p: any) => p.name === "Ana").here).toBe(false);
    // Time running out moves things along too, even if nobody answered.
    await rewind(code);
    expect((await call("GET", `/parties/${code}`, bo.token)).body).toMatchObject({ phase: "play", n: 1 });
    await rewind(code);
    expect((await call("GET", `/parties/${code}`, bo.token)).body).toMatchObject({ phase: "show", verdict: { picks: [] } });
    // Ana is back, and hosts again.
    expect((await call("GET", `/parties/${code}`, ana.token)).body.hostId).toBe(ana.user.id);
    await call("POST", `/parties/${code}/host`, ana.token, { do: "kick", id: cy.user.id });
    expect((await call("POST", `/parties/${code}/join`, cy.token, { name: "Cy" })).status).toBe(403);
    await call("POST", `/parties/${code}/leave`, bo.token, {});
    expect((await call("GET", `/parties/${code}`, ana.token)).body.players).toHaveLength(1);
    expect((await call("POST", `/parties/${code}/join`, bo.token, { name: "Bo" })).body.players).toHaveLength(2);
  });

  it("fills up, and makes guessing codes slow", async () => {
    const host = await person();
    const listId = (await call("POST", "/lists", host.token, { title: "Dinner", items, games: ["duel"] })).body.id;
    const { code } = (await call("POST", "/parties", host.token, { listId, name: "Host" })).body;
    const crowd = await Promise.all(Array.from({ length: 12 }, person));
    const joined = await Promise.all(crowd.map((p, k) => call("POST", `/parties/${code}/join`, p.token, { name: `P${k}` })));
    expect(joined.filter((j) => j.status === 200)).toHaveLength(11);
    const v = (await call("GET", `/parties/${code}`, host.token)).body;
    expect(new Set(v.players.map((p: any) => p.face)).size).toBe(12);
    expect((await call("GET", "/parties/AAAA")).status).toBe(404);
    for (let k = 0; k < 40; k++) await call("GET", "/parties/AAAA");
    expect((await call("GET", "/parties/AAAA")).status).toBe(429);
    // Every way of asking counts, but whoever is already in keeps playing.
    expect((await call("POST", `/parties/AAAA/answer`, crowd[0].token, { n: 0, a: [0] })).status).toBe(429);
    expect((await call("GET", `/parties/${code}`, host.token)).status).toBe(200);
    (globalThis as any).partyMisses.clear();
  });

  it("leaves out people who answered and then left", async () => {
    const [ana, bo, cy] = [await person(), await person(), await person()];
    const listId = (await call("POST", "/lists", ana.token, { title: "Dinner", items, games: ["duel"] })).body.id;
    const { code } = (await call("POST", "/parties", ana.token, { listId, name: "Ana" })).body;
    for (const [p, name] of [[bo, "Bo"], [cy, "Cy"]] as const) await call("POST", `/parties/${code}/join`, p.token, { name });
    await call("POST", `/parties/${code}/host`, ana.token, { do: "start" });
    await call("POST", `/parties/${code}/answer`, cy.token, { n: 0, a: [1] });
    await call("POST", `/parties/${code}/leave`, cy.token, {});
    await call("POST", `/parties/${code}/answer`, bo.token, { n: 0, a: [0] });
    const v = (await call("POST", `/parties/${code}/answer`, ana.token, { n: 0, a: [0] })).body;
    expect(v).toMatchObject({ phase: "show", verdict: { text: "Great minds!" } });
    expect(v.verdict.picks).toHaveLength(1);
  });

  it("lets several parties finish the same list at the same moment", { timeout: 30_000 }, async () => {
    const maker = await person();
    const listId = (await call("POST", "/lists", maker.token, { title: "Dinner", items, games: ["duel"] })).body.id;
    const rooms = await Promise.all(Array.from({ length: 6 }, async () => {
      const [a, b] = [await person(), await person()];
      const { code } = (await call("POST", "/parties", a.token, { listId, name: "A" })).body;
      await call("POST", `/parties/${code}/join`, b.token, { name: "B" });
      let v = (await call("POST", `/parties/${code}/host`, a.token, { do: "start" })).body;
      while (true) {
        for (const p of [a, b]) await call("POST", `/parties/${code}/answer`, p.token, { n: v.n, a: [0] });
        await rewind(code);
        if (v.question.g === "final") return { code, a };
        v = (await call("GET", `/parties/${code}`, a.token)).body;
      }
    }));
    const ends = await Promise.all(rooms.map(({ code, a }) => call("GET", `/parties/${code}`, a.token)));
    expect(ends.map((e) => [e.status, e.body.phase])).toEqual(rooms.map(() => [200, "end"]));
    expect((await call("GET", `/lists/${listId}`)).body.players).toBe(12);
  });
});
