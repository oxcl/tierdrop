/** What we know about everyone and everything in our sets, apart from what people voted. Only the Worker loads this: it's a lot. */
import { PEOPLE } from "../content/people.ts";
import facts from "./facts.json";
import type { Who } from "./people.ts";

/** From Wikidata (public domain) and, for intro, the start of the Wikipedia article (CC BY-SA). born is a whole date or only a year. */
type Known = { wiki: string; is?: string; born?: string; died?: string; from?: string; height?: number; since?: number; group?: string; team?: string; real?: string; rows?: string[][]; intro?: string };
const known = (w: Who) => ((facts as Record<string, Known>)[w.slug] ?? null);

export type About = {
  /** Such as "American actress". */ is: string; rows: { label: string; value: string }[]; known: string[];
  text: string; why: string;
  /** Their article. ours: the text is by us, and not from there. */ source: { url: string; ours: boolean } | null;
};

const dayOf = (d: string) => new Date(d.length === 4 ? `${d}-07-01` : d);
const long = (d: string) => (d.length === 4 ? d : dayOf(d).toLocaleDateString("en-US", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" }));
/** Whole years. With only a year it can be off by one, so then nobody gets an age. */
function age(k: Known, now: number): number | null {
  if (!k.born || k.born.length === 4 || k.died?.length === 4) return null;
  const [a, b] = [dayOf(k.born), k.died ? dayOf(k.died) : new Date(now)];
  return b.getUTCFullYear() - a.getUTCFullYear() - (b.getUTCMonth() * 40 + b.getUTCDate() < a.getUTCMonth() * 40 + a.getUTCDate() ? 1 : 0);
}
const feet = (cm: number) => { const i = Math.round(cm / 2.54); return `${Math.floor(i / 12)}'${i % 12}"`; };
const tall = (cm: number) => `${cm} cm (${feet(cm)})`;

function rows(k: Known, now: number) {
  const old = age(k, now);
  return ([
    ["Real name", k.real], ["Age", !k.died && old !== null ? String(old) : undefined], ["Born", k.born && long(k.born)], ["Died", k.died && `${long(k.died)}${old === null ? "" : `, aged ${old}`}`], ["From", k.from], ["Height", k.height && tall(k.height)],
    ["Group", k.group], ["Team", k.team], ["Active since", k.since && String(k.since)], ...(k.rows ?? []),
  ] as [string, string | undefined][]).flatMap(([label, value]) => (value ? [{ label, value }] : []));
}

export function about(w: Who, now: number): About {
  const k = known(w), own = PEOPLE[w.slug];
  if (!k) return { is: "", rows: [], known: [], text: "", why: "", source: null };
  return {
    is: k.is ?? "", rows: rows(k, now), known: own?.known ?? [], text: own?.text ?? k.intro ?? "", why: own?.why ?? "",
    source: { url: `https://en.wikipedia.org/wiki/${encodeURIComponent(k.wiki.replace(/ /g, "_"))}`, ours: !!own },
  };
}

type Asked = { q: string; a: string };
export function questions(w: Who, now: number): Asked[] {
  const k = known(w);
  if (!k) return [];
  const old = age(k, now), { name } = w;
  return [
    ...(old !== null && k.born && !k.died ? [{ q: `How old is ${name}?`, a: `${name} is ${old}, born on ${long(k.born)}.` }] : []),
    ...(k.height ? [{ q: `How tall is ${name}?`, a: `${name} is about ${tall(k.height)} tall.` }] : []),
    ...(k.from ? [{ q: `Where is ${name} from?`, a: `${name} was born in ${k.from}.` }] : []),
    ...(k.real ? [{ q: `What's ${name}'s real name?`, a: `${k.real}.` }] : []),
    ...(k.rows ?? []).flatMap(([label, value]) => {
      const q = { "Played by": `Who plays ${name}?`, "Made by": `Who makes the ${name}?` }[label];
      return q ? [{ q, a: `${value}.` }] : [];
    }),
  ];
}

/** What's known about both, in a table, in sentences and as questions. */
export function sideBySide(a: Who, b: Who, now: number): { same: { label: string; both: [string, string] }[]; sums: string[]; asked: Asked[] } {
  const [x, y] = [known(a), known(b)];
  if (!x || !y) return { same: [], sums: [], asked: [] };
  const other = rows(y, now);
  const same = rows(x, now).flatMap(({ label, value }) => { const o = other.find((r) => r.label === label); return o && label !== "Real name" ? [{ label, both: [value, o.value] as [string, string] }] : []; });
  const [ka, kb] = [PEOPLE[a.slug]?.known, PEOPLE[b.slug]?.known];
  if (ka && kb) same.push({ label: "Known for", both: [ka.slice(0, 3).join(", "), kb.slice(0, 3).join(", ")] });
  const sums: string[] = [], asked: Asked[] = [];
  const say = (q: string, a: string, s = a) => { sums.push(s); if (q) asked.push({ q, a }); };
  if (x.is && y.is) sums.push(x.is === y.is ? `${a.name} and ${b.name} are described in the same words: ${x.is.toLowerCase().replace(/^\w/, (c) => (/^(american|british|english|south|korean|indian|italian|spanish|french|german|brazilian|japanese|australian|canadian)/i.test(x.is!) ? c.toUpperCase() : c))}.` : "");
  if (x.born?.length === 10 && y.born?.length === 10 && !x.died && !y.died) {
    const gap = Math.abs(dayOf(x.born).getTime() - dayOf(y.born).getTime()) / 86_400_000;
    const [old, young] = x.born <= y.born ? [a, b] : [b, a], years = Math.floor(gap / 365.25), months = Math.round(gap / 30.44);
    say(`Who is older, ${a.name} or ${b.name}?`, gap < 1 ? "They were born on the same day." : `${old.name} is older than ${young.name}, by ${years >= 2 ? `${years} years` : months >= 2 ? `${months} months` : `${Math.round(gap)} days`}.`);
  }
  if (x.height && y.height) {
    const [up, down] = x.height >= y.height ? [a, b] : [b, a];
    say(`Who is taller, ${a.name} or ${b.name}?`, x.height === y.height ? `Neither: both are about ${tall(x.height)}.` : `${up.name} is taller than ${down.name}: about ${tall(Math.max(x.height, y.height))} against ${tall(Math.min(x.height, y.height))}.`);
  }
  if (x.since && y.since && x.since !== y.since) {
    const [first, then] = x.since < y.since ? [a, b] : [b, a], when = `in ${Math.min(x.since, y.since)}. ${then.name} followed in ${Math.max(x.since, y.since)}.`;
    say("Who started first?", `${first.name} did, ${when}`, `${first.name} started first, ${when}`);
  }
  if (x.from && x.from === y.from) say("", `Both were born in ${x.from}.`);
  if (x.group && x.group === y.group) say("", `They're both in ${x.group}.`);
  if (x.team && x.team === y.team) say("", `They're on the same team: ${x.team}.`);
  return { same, sums: sums.filter(Boolean), asked };
}
