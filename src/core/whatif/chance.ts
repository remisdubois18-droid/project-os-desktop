/**
 * Chance de tenir la date de fin (D-1051, UC-16, UC-17) : noyau pur. Le planning est rejoué des centaines de fois ; à chaque tirage, chaque tâche dure un peu
 * moins ou un peu plus que prévu, chaque risque ouvert arrive ou non, et les dépendances repoussent la suite. Même planning, mêmes réglages : même réponse
 * (tirage à départ fixe).
 *
 * Règles :
 * - une tâche terminée ne bouge plus ; une tâche commencée garde son début, et seule la part qui reste varie ;
 * - une tâche ne commence jamais avant sa date prévue, ni avant ce que permettent ses dépendances (types et décalages de `link-timing.ts`), ni avant
 *   aujourd'hui si elle aurait déjà dû commencer ; une tâche en retard ne finit pas avant aujourd'hui ;
 * - un risque allonge les tâches auxquelles il est lié ; sans tâche liée, il repousse la fin du planning ; une opportunité fait l'inverse, sans finir
 *   avant aujourd'hui ni avant une tâche terminée (D-1238) ;
 * - les durées des tâches sont tenues pour indépendantes.
 */
import { dayNumber, fromDayNumber } from '../domain/dates';
import { cycleMembers, type CriticalPathLink } from '../domain/critical-path';
import { dayOfHalf, halfAt, halfCalendar, halvesFit, toHalves, type DayHalves } from '../domain/day-halves';
import { effectiveTiming, linkCalendar, predSide, succSide, type DependencyType } from '../domain/link-timing';
import { MAX_DATE, MIN_DATE, isWorkday, type WorkCalendar } from '../domain/workdays';
import { pushTo } from '../domain/grouping';
import type { Spread } from './model';

/** Durée au mieux et au pire, en part de la durée prévue ; la durée prévue est la plus probable. */
export const SPREAD_RANGE: Readonly<Record<Spread, readonly [number, number]>> = { sure: [1, 1], low: [0.95, 1.15], normal: [0.9, 1.4], high: [0.8, 2] };

export interface ChanceTask {
  id: string;
  start: string;
  end: string;
  milestone: boolean;
  calendar: WorkCalendar | null;
  /** `done` : dates définitives. */
  state: 'todo' | 'started' | 'done';
  /** Part déjà faite, de 0 à 1 (tâche commencée). */
  progress: number;
  spread: Spread;
  /** Commence l'après-midi, finit à midi (D-1368). */
  halves?: DayHalves | undefined;
  /** Interne : durée d'une tâche posée sur des jours chômés (deux places en demi-journées). */
  least?: number;
}
export interface ChanceRisk {
  id: string;
  /** De 0 à 1. */
  chance: number;
  /** Jours de travail ; négatif : une opportunité. */
  days: number;
  taskIds: readonly string[];
}
export interface ChanceInput {
  tasks: readonly ChanceTask[];
  links: readonly CriticalPathLink[];
  risks: readonly ChanceRisk[];
  calendar: WorkCalendar;
  today: string;
  draws?: number;
}
export interface ChanceWeight {
  id: string;
  /** Part des tirages où la tâche est sur le chemin qui décide de la fin. */
  decides: number;
  /** Jours de travail qu'elle ajoute à la fin, en moyenne de tous les tirages. */
  days: number;
}
export interface ChanceResult {
  draws: number;
  /** Fin de chaque tirage, de la plus tôt à la plus tard. */
  ends: string[];
  /** Tâches qui pèsent le plus, la plus lourde d'abord. */
  weights: ChanceWeight[];
  /** Tâches laissées de côté : elles s'attendent en boucle, ou leurs dates sortent du calendrier. */
  skipped: string[];
}

const DRAWS = 2000;
const WORK_MAX = 4_000_000;
/** Jours suivis après la fin prévue, au moins. */
const ROOM = 800;

/** Générateur « mulberry32 » : suite de nombres de 0 à 1, toujours la même pour un même départ. */
function generator(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** Loi en triangle : `low` au mieux, 1 le plus probable, `high` au pire. */
export function triangle(u: number, low: number, high: number): number {
  const width = high - low;
  if (width === 0) return 1;
  const peak = (1 - low) / width;
  return u < peak ? low + Math.sqrt(u * width * (1 - low)) : high - Math.sqrt((1 - u) * width * (high - 1));
}

/**
 * Jours de travail d'un calendrier, numérotés : ajouter des jours devient une addition. Le calendrier se lit à mesure (D-1321) : une seule date très
 * lointaine ne fait plus parcourir des siècles pour chaque personne.
 */
class Days {
  private readonly day: number[] = [];
  /** Pour chaque jour lu depuis `base` : rang du dernier jour de travail au plus tard ce jour (−1 : aucun). */
  private readonly rank: number[] = [];
  private readonly size: number;
  constructor(
    private readonly cal: WorkCalendar,
    private readonly base: number,
    last: number,
  ) {
    this.size = last - base + 1;
  }
  /** Lit jusqu'à tenir `days` jours et `workdays` jours de travail, sans dépasser la fin de la période étudiée. */
  private read(days: number, workdays: number): void {
    while (this.rank.length < this.size && (this.rank.length < days || this.day.length < workdays)) {
      const d = this.base + this.rank.length;
      if (isWorkday(this.cal, fromDayNumber(d))) this.day.push(d);
      this.rank.push(this.day.length - 1);
    }
  }
  get empty(): boolean {
    this.read(0, 1);
    return this.day.length === 0;
  }
  /** Rang du dernier jour de travail au plus tard `d`. */
  upTo(d: number): number {
    const i = Math.min(Math.max(d - this.base, 0), this.size - 1);
    if (i >= this.rank.length) this.read(i + 1, 0);
    return this.rank[i]!;
  }
  /** Rang du premier jour de travail à partir de `d`. */
  from(d: number): number {
    return this.upTo(d - 1) + 1;
  }
  at(rank: number): number {
    const from = Math.max(rank, 0);
    if (from >= this.day.length) this.read(0, from + 1);
    return this.day[Math.min(from, this.day.length - 1)]!;
  }
  /** Dernier jour de travail au plus tard `d` ; `d` s'il n'y en a aucun. */
  last(d: number): number {
    const r = this.upTo(d);
    return r < 0 ? d : this.at(r);
  }
  /** Comme `shiftWorkdays`. */
  shift(d: number, n: number): number {
    return n === 0 ? d : n > 0 ? this.at(this.upTo(d) + n) : this.at(this.from(d) + n);
  }
}

interface Node {
  task: ChanceTask;
  days: Days;
  start: number;
  end: number;
  duration: number;
  low: number;
  high: number;
  risks: number[];
  links: { pred: number; type: DependencyType; lag: number; days: Days; fromEnd: boolean; toEnd: boolean }[];
}

/** Même calcul en demi-journées (D-1368), dès qu'une tâche en porte une : deux places par jour, puis retour en jours. */
function inHalves(a: ChanceInput): ChanceResult | null {
  const r = chanceOfEnd({
    ...a,
    calendar: halfCalendar(a.calendar),
    today: halfAt(a.today, 0),
    links: a.links.map((l) => (l.lag ? { ...l, lag: l.lag * 2 } : l)),
    risks: a.risks.map((x) => ({ ...x, days: x.days * 2 })),
    tasks: a.tasks.map((t) => {
      const cal = t.calendar ?? a.calendar;
      return { ...t, ...toHalves(cal, t), calendar: halfCalendar(cal), halves: undefined, least: 2 };
    }),
  });
  return r && { ...r, ends: r.ends.map(dayOfHalf), weights: r.weights.map((w) => ({ ...w, days: Math.round(w.days * 5) / 10 })) };
}

export function chanceOfEnd(a: ChanceInput): ChanceResult | null {
  if (a.tasks.some((t) => t.halves) && halvesFit([a.today, ...a.tasks.flatMap((t) => [t.start, t.end])])) return inHalves(a);
  const usable = a.tasks.filter((t) => t.start >= MIN_DATE && t.end <= MAX_DATE && t.start <= t.end);
  const known = new Set(usable.map((t) => t.id));
  const next = new Map<string, string[]>();
  const links = a.links.filter((l) => !l.external && known.has(l.pred) && known.has(l.succ));
  for (const l of links) pushTo(next, l.pred, l.succ);
  const loops = cycleMembers([...known], next);
  const kept = usable.filter((t) => !loops.has(t.id));
  const skipped = a.tasks.filter((t) => !known.has(t.id) || loops.has(t.id)).map((t) => t.id);
  if (kept.length === 0) return { draws: 0, ends: [], weights: [], skipped };

  const today = dayNumber(a.today);
  const first = Math.min(today, ...kept.map((t) => dayNumber(t.start))) - 60;
  const end = Math.max(today, ...kept.map((t) => dayNumber(t.end)));
  const last = Math.min(end + Math.max(ROOM, 2 * (end - first)), dayNumber(MAX_DATE));
  const base = Math.max(first, dayNumber(MIN_DATE));
  const made = new Map<WorkCalendar, Days>();
  const daysOf = (cal: WorkCalendar): Days => {
    const had = made.get(cal);
    if (had) return had;
    const one = new Days(cal, base, last);
    made.set(cal, one);
    return one;
  };
  const team = daysOf(a.calendar);
  if (team.empty) return null;
  const calOf = (t: ChanceTask): WorkCalendar => (t.calendar && !daysOf(t.calendar).empty ? t.calendar : a.calendar);

  // Ordre des dépendances : chaque tâche après toutes celles qu'elle attend.
  const waits = new Map(kept.map((t) => [t.id, 0]));
  const inner = links.filter((l) => waits.has(l.pred) && waits.has(l.succ));
  for (const l of inner) waits.set(l.succ, waits.get(l.succ)! + 1);
  const byId = new Map(kept.map((t) => [t.id, t]));
  const order = kept.filter((t) => waits.get(t.id) === 0);
  for (let i = 0; i < order.length; i += 1) {
    for (const succ of next.get(order[i]!.id) ?? []) {
      if (!waits.has(succ)) continue;
      waits.set(succ, waits.get(succ)! - 1);
      if (waits.get(succ) === 0) order.push(byId.get(succ)!);
    }
  }
  const at = new Map(order.map((t, i) => [t.id, i]));
  const nodes = order.map((task): Node => {
    const days = daysOf(calOf(task));
    const start = dayNumber(task.start);
    const stop = dayNumber(task.end);
    const [low, high] = SPREAD_RANGE[task.spread];
    return { task, days, start, end: stop, duration: task.milestone ? 0 : days.upTo(stop) - days.upTo(start - 1) || (task.least ?? 1), low, high, risks: [], links: [] };
  });
  for (const l of inner) {
    const [p, s] = [byId.get(l.pred)!, byId.get(l.succ)!];
    const { type, lag } = effectiveTiming({ type: l.type, lag: l.lag });
    nodes[at.get(l.succ)!]!.links.push({ pred: at.get(l.pred)!, type, lag, days: daysOf(linkCalendar({ type, lag }, calOf(p), calOf(s))), fromEnd: predSide(type, p) === 'end', toEnd: succSide(type, s) === 'end' });
  }
  const loose: number[] = [];
  a.risks.forEach((r, i) => {
    const on = r.taskIds.flatMap((id) => (at.has(id) && byId.get(id)!.state !== 'done' ? [at.get(id)!] : []));
    if (on.length > 0) for (const n of on) nodes[n]!.risks.push(i);
    // Lié seulement à des tâches terminées : il ne peut plus rien retarder.
    else if (!r.taskIds.some((id) => byId.get(id)?.state === 'done')) loose.push(i);
  });

  const draws = Math.max(200, Math.min(a.draws ?? DRAWS, Math.floor(WORK_MAX / (nodes.length + inner.length))));
  const random = generator(1051);
  const starts = new Float64Array(nodes.length);
  const ends = new Float64Array(nodes.length);
  const extra = new Float64Array(nodes.length);
  const driver = new Int32Array(nodes.length);
  const decides = new Float64Array(nodes.length);
  const added = new Float64Array(nodes.length);
  const hit = a.risks.map(() => false);
  const finals: number[] = [];
  // Une opportunité sans tâche liée avance la fin, jamais avant ce qui est déjà fait, ni avant aujourd'hui s'il reste du travail.
  const soonest = nodes.reduce((m, x) => Math.max(m, x.task.state === 'done' ? x.end : today), base);
  for (let n = 0; n < draws; n += 1) {
    for (let r = 0; r < hit.length; r += 1) hit[r] = random() < a.risks[r]!.chance;
    let final = -1;
    for (let i = 0; i < nodes.length; i += 1) {
      const node = nodes[i]!;
      const { task, days, duration } = node;
      driver[i] = -1;
      extra[i] = 0;
      if (task.state === 'done') {
        starts[i] = node.start;
        ends[i] = node.end;
      } else {
        let length = duration;
        // Commencée et déjà à sa fin : le travail qui reste part d'aujourd'hui, comme au recalcul du planning.
        const late = task.state === 'started' && !task.milestone && node.end <= today;
        if (!task.milestone) {
          const left = duration * (task.state === 'started' ? 1 - task.progress : 1);
          const exact = (late ? 0 : duration - left) + left * triangle(random(), node.low, node.high);
          // Arrondi au hasard, juste en moyenne : une tâche d'un jour garde sa part d'incertitude.
          length = Math.max(1, Math.floor(exact + random()));
        }
        let more = 0;
        for (const r of node.risks) if (hit[r]) more += a.risks[r]!.days;
        // `span` : jours de travail entre le début et la fin ; un jalon n'en a que par ses risques.
        const span = task.milestone ? Math.max(0, Math.round(more)) : Math.max(1, Math.round(length + more)) - 1;
        extra[i] = span + (task.milestone ? 0 : 1) - duration;
        let rank = days.from(late ? today : task.state === 'started' ? node.start : Math.max(node.start, today));
        if (task.state === 'todo') {
          for (const l of node.links) {
            const pv = l.days.shift(l.fromEnd ? ends[l.pred]! : starts[l.pred]!, l.lag);
            // Mêmes trois cas que `linkGap`, comptés comme lui en jours de travail du lien.
            const need = l.fromEnd && !l.toEnd ? days.from(l.days.last(pv) + 1) : l.fromEnd === l.toEnd || task.milestone ? days.from(l.days.last(pv)) : days.from(l.days.last(pv - 1));
            const at0 = l.toEnd && !task.milestone ? need - span : need;
            if (at0 > rank || (at0 === rank && driver[i] === -1)) {
              rank = at0;
              driver[i] = l.pred;
            }
          }
        }
        // Un jalon sur un jour chômé reste à sa date tant que rien ne le repousse.
        const own = task.milestone && driver[i] === -1 && node.start >= today && span === 0;
        starts[i] = own ? node.start : days.at(rank);
        ends[i] = own ? node.end : days.at(rank + span);
        if (late) {
          starts[i] = node.start;
          extra[i] = days.upTo(ends[i]!) - days.upTo(node.end);
        }
        if (ends[i]! < today) ends[i] = days.at(days.from(today));
      }
      if (final === -1 || ends[i]! > ends[final]!) final = i;
    }
    let late = 0;
    for (const r of loose) if (hit[r]) late += a.risks[r]!.days;
    const shift = Math.round(late);
    finals.push(shift === 0 ? ends[final]! : shift > 0 ? team.shift(ends[final]!, shift) : Math.min(ends[final]!, Math.max(soonest, team.shift(ends[final]!, shift))));
    for (let i = final; i !== -1; i = driver[i]!) {
      decides[i] = decides[i]! + 1;
      added[i] = added[i]! + extra[i]!;
    }
  }
  finals.sort((x, y) => x - y);
  const weights = nodes
    .map((node, i) => ({ id: node.task.id, decides: decides[i]! / draws, days: Math.round((added[i]! / draws) * 10) / 10 }))
    .filter((w, i) => nodes[i]!.task.state !== 'done' && w.decides >= 0.01 && w.days > 0)
    .sort((x, y) => y.days - x.days || y.decides - x.decides);
  return { draws, ends: finals.map(fromDayNumber), weights, skipped };
}

/** Date tenue dans cette part des cas (0,8 : « 8 fois sur 10, le projet finit au plus tard ce jour »). */
export const endAt = (r: ChanceResult, share: number): string | null => r.ends[Math.min(r.ends.length - 1, Math.max(0, Math.ceil(r.ends.length * share) - 1))] ?? null;

/** Chance, de 0 à 1, de finir au plus tard `date`. */
export function chanceBy(r: ChanceResult, date: string): number {
  if (r.ends.length === 0) return 0;
  let count = 0;
  while (count < r.ends.length && r.ends[count]! <= date) count += 1;
  return count / r.ends.length;
}

/** Fins possibles rangées en tranches de même durée, au plus `max` (graphique). */
export function endBins(r: ChanceResult, max = 24): { from: string; to: string; share: number }[] {
  if (r.ends.length === 0) return [];
  const low = dayNumber(r.ends[0]!);
  const span = dayNumber(r.ends.at(-1)!) - low + 1;
  const step = Math.ceil(span / max) <= 1 ? 1 : Math.ceil(span / max / 7) * 7;
  const counts = new Array<number>(Math.ceil(span / step)).fill(0);
  for (const e of r.ends) {
    const k = Math.floor((dayNumber(e) - low) / step);
    counts[k] = counts[k]! + 1;
  }
  return counts.map((c, k) => ({ from: fromDayNumber(low + k * step), to: fromDayNumber(low + (k + 1) * step - 1), share: c / r.ends.length }));
}
