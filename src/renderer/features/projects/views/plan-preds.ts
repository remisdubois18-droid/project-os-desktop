/**
 * Prédécesseurs tapés dans le tableau du planning (D-1392, UC-16), sans React ni écriture : la forme de Microsoft Project, « A-14FD+3;A-15DD ».
 *
 * - Une tâche se nomme par **sa référence**, écrite à côté de son titre, jamais par un numéro de ligne : la ligne 14 devient la 9 quand on trie, plie ou
 *   filtre, et le lien tapé viserait une autre tâche. Le nombre seul (« 14 ») suffit : il désigne la tâche de la même sorte que la ligne (A-14 sur une
 *   ligne A-…), sinon la seule du planning qui porte ce nombre ; s'il y en a plusieurs, la saisie est refusée et les nomme.
 * - Types : FD, DD, FF, DF, ou les sigles anglais FS, SS, FF, SF : aucun sigle n'a deux sens d'une langue à l'autre.
 * - Tout ou rien : une seule faute et rien ne part, avec une phrase qui dit laquelle.
 * - Un lien vers une tâche qui n'a pas de ligne ici se lit à part et n'est jamais retiré par la case.
 */
import { effectiveTiming, isDefaultTiming, isValidLag, type DependencyType } from '../../../../core/domain/link-timing';
import { withParentLinks } from '../../../../core/domain/parent-links';
import { pushTo } from '../../../../core/domain/grouping';
import type { Timing } from '../gantt/gantt-write';

const CODES: Record<string, DependencyType> = { FD: 'fs', DD: 'ss', FF: 'ff', DF: 'sf', FS: 'fs', SS: 'ss', SF: 'sf' };
const SHOWN: Record<DependencyType, string> = { fs: 'FD', ss: 'DD', ff: 'FF', sf: 'DF' };
const TYPED = new RegExp(`^(.+?)\\s*(${Object.keys(CODES).join('|')})\\s*([+-].*)?$`, 'i');
const LAGGED = /^(.*\d)\s*([+-].*)$/;
/** « 9FD+0,5 » : la virgule est dans le décalage, pas entre deux tâches. */
const COMMA_LAG = new RegExp(`(?:${Object.keys(CODES).join('|')}|\\d)\\s*[+-]\\s*\\d+,\\d+\\s*(?:j|jours?|d|days?)?$`, 'i');
const LAG = /^([+-])\s*(\d+)\s*(?:j|jours?|d|days?)?$/i;

export const PREDS_EXAMPLE = '14FD+3;15DD';
export const PREDS_MAX = 2000;

export interface PredItem {
  id: string;
  ref: string;
  /** D'une sorte que ce planning montre : un nombre seul peut le désigner. */
  planned: boolean;
}
export interface PredLink extends Timing {
  pred: string;
}
export interface WrittenPred extends PredLink {
  id: string;
}

/** « A-14 », « A-14FD+3 », « A-15DD » : « fin → début » sans décalage ne s'écrit pas, comme dans Microsoft Project. */
export function predNotation(ref: string, timing: { type?: DependencyType; lag?: number }): string {
  const { type, lag } = effectiveTiming(timing);
  return isDefaultTiming({ type, lag }) ? ref : `${ref}${SHOWN[type]}${lag > 0 ? `+${lag}` : lag < 0 ? String(lag) : ''}`;
}

const quoted = (token: string): string => `« ${token} »`;
export const predsErrors = {
  format: (t: string) => `${quoted(t)} ne se lit pas. Écrivez par exemple ${PREDS_EXAMPLE}.`,
  comma: (t: string) => `${quoted(t)} : séparez les tâches par un point-virgule.`,
  commaLag: (t: string) => `${predsErrors.lag(t)} Pour deux tâches, séparez-les par un point-virgule.`,
  unknown: (t: string, who: string) => `${quoted(t)} : aucune tâche ${who} dans ce projet.`,
  several: (t: string, refs: readonly string[]) => `${quoted(t)} peut être ${refs.join(' ou ')}. Écrivez la référence entière.`,
  self: (t: string) => `${quoted(t)} : une tâche ne peut pas s’attendre elle-même.`,
  twice: (t: string, ref: string) => `${quoted(t)} : ${ref} est écrit deux fois.`,
  lag: (t: string) => `${quoted(t)} : le décalage est un nombre entier de jours de travail, de −365 à 365.`,
  loop: (t: string, pred: string, succ: string) => `${quoted(t)} : ${pred} attend déjà ${succ}, directement ou non. Ce lien formerait une boucle.`,
  loopByParent: (t: string, pred: string, succ: string) => `${quoted(t)} : ${pred} attend déjà ${succ} par un parent ou un sous-élément. Ce lien formerait une boucle.`,
  parent: (t: string, pred: string, succ: string) => `${quoted(t)} : ${succ} est dans ${pred}. Une tâche ne peut pas attendre celle qui la contient.`,
  child: (t: string, pred: string, succ: string) => `${quoted(t)} : ${pred} est dans ${succ}. Une tâche ne peut pas attendre ce qu’elle contient.`,
};

const lettersOf = (ref: string): string => ref.slice(0, ref.lastIndexOf('-') + 1).toLowerCase();

type Found = { id: string; ref: string } | { several: string[] } | null;

function finder(items: readonly PredItem[], row: string): (who: string) => Found {
  const byRef = new Map(items.map((i) => [i.ref.toLowerCase(), i]));
  return (who) => {
    const exact = byRef.get(who.toLowerCase());
    if (exact) return exact;
    if (!/^\d+$/.test(who)) return null;
    const number = String(Number(who));
    const same = byRef.get(`${lettersOf(row)}${number}`);
    if (same) return same;
    const all = items.filter((i) => i.planned && i.ref.endsWith(`-${number}`));
    return all.length > 1 ? { several: all.map((i) => i.ref) } : (all[0] ?? null);
  };
}

export type ParsedPreds = { ok: true; links: (PredLink & { token: string })[] } | { ok: false; why: string };

/** Lit la case de la tâche `row`. Toutes les fautes sont dites, dans l'ordre de la saisie. */
export function parsePreds(text: string, row: { id: string; ref: string }, items: readonly PredItem[]): ParsedPreds {
  const find = finder(items, row.ref);
  const links: (PredLink & { token: string })[] = [];
  const errors: string[] = [];
  const read = (token: string): string | null => {
    if (token.includes(',')) return COMMA_LAG.test(token) ? predsErrors.commaLag(token) : predsErrors.comma(token);
    // Une référence passe d'abord : « SF-3 » est une session, pas une tâche « SF » avec trois jours d'avance.
    const typed = TYPED.exec(token);
    const lagged = LAGGED.exec(token);
    const readings = [
      { who: token, code: 'FD', lag: '' },
      ...(typed ? [{ who: typed[1]!, code: typed[2]!, lag: typed[3] ?? '' }] : []),
      ...(lagged ? [{ who: lagged[1]!, code: 'FD', lag: lagged[2]! }] : []),
    ].map((r) => ({ ...r, who: r.who.trim() }));
    const known = readings.find((r) => find(r.who) !== null);
    if (!known) {
      const named = readings.findLast((r) => /^(\p{L}[\p{L}\d]*-)?\d+$/u.test(r.who));
      return named ? predsErrors.unknown(token, named.who.toUpperCase()) : predsErrors.format(token);
    }
    const found = find(known.who)!;
    if ('several' in found) return predsErrors.several(token, found.several);
    const m = LAG.exec(known.lag.trim());
    const lag = known.lag === '' ? 0 : m ? Number(`${m[1]}${m[2]}`) : NaN;
    if (!isValidLag(lag)) return predsErrors.lag(token);
    if (found.id === row.id) return predsErrors.self(token);
    if (links.some((l) => l.pred === found.id)) return predsErrors.twice(token, found.ref);
    // `+ 0` : jamais −0.
    links.push({ pred: found.id, type: CODES[known.code.toUpperCase()]!, lag: lag + 0, token });
    return null;
  };
  const clean = text.replace(/[−–]/g, '-').replace(/\s+/gu, ' ');
  for (const token of clean.split(';').map((t) => t.trim()).filter((t) => t !== '')) {
    const why = read(token);
    if (why) errors.push(why);
  }
  return errors.length > 0 ? { ok: false, why: errors.join(' ') } : { ok: true, links };
}

export interface PredsChange {
  remove: WrittenPred[];
  change: { link: WrittenPred; after: Timing }[];
  add: PredLink[];
}

/**
 * Ce que la saisie change : `mine`, les liens que la case montre ; `written`, tous ceux de la ligne. Un lien absent de la saisie n'est retiré que s'il
 * était dans la case.
 */
export function predsChange(wanted: readonly PredLink[], mine: readonly WrittenPred[], written: readonly WrittenPred[]): PredsChange {
  const asked = new Set(wanted.map((l) => l.pred));
  const known = new Map(written.map((l) => [l.pred, l]));
  return {
    remove: mine.filter((l) => !asked.has(l.pred)),
    change: wanted.flatMap(({ pred, type, lag }) => {
      const link = known.get(pred);
      return link && (link.type !== type || link.lag !== lag) ? [{ link, after: { type, lag } }] : [];
    }),
    add: wanted.filter((l) => !known.has(l.pred)).map(({ pred, type, lag }) => ({ pred, type, lag })),
  };
}
export const isUnchanged = (c: PredsChange): boolean => c.remove.length + c.change.length + c.add.length === 0;

/** Premier ajout qui fermerait une boucle, liens retirés mis à part : la tâche attendue attend déjà la ligne, de proche en proche. */
export function loopingPred(row: string, change: PredsChange, links: readonly { id: string; pred: string; succ: string }[]): string | null {
  const gone = new Set(change.remove.map((l) => l.id));
  const next = new Map<string, string[]>();
  for (const l of links) if (!gone.has(l.id)) pushTo(next, l.succ, l.pred);
  const waits = (from: string): boolean => {
    const seen = new Set<string>();
    const todo = [from];
    while (todo.length > 0) {
      const id = todo.pop()!;
      if (id === row) return true;
      if (seen.has(id)) continue;
      seen.add(id);
      todo.push(...(next.get(id) ?? []));
    }
    return false;
  };
  return change.add.find((l) => waits(l.pred))?.pred ?? null;
}

/** Parent de chaque élément du projet, qu'il ait des dates ou non. */
export type ParentOf = ReadonlyMap<string, string | null>;

function isInside(id: string, above: string, parentOf: ParentOf): boolean {
  const seen = new Set<string>();
  for (let p = parentOf.get(id) ?? null; p !== null && !seen.has(p); p = parentOf.get(p) ?? null) {
    if (p === above) return true;
    seen.add(p);
  }
  return false;
}
/** Premier lien demandé entre la ligne et un de ses parents (`parent`) ou un de ses sous-éléments (`child`) : le calcul des dates le saute, il ne servirait à rien. */
export function relatedPred(row: string, change: PredsChange, parentOf: ParentOf): { pred: string; is: 'parent' | 'child' } | null {
  for (const { pred } of [...change.change.map((c) => c.link), ...change.add]) {
    if (isInside(row, pred, parentOf)) return { pred, is: 'parent' };
    if (isInside(pred, row, parentOf)) return { pred, is: 'child' };
  }
  return null;
}

type AnyLink = { pred: string; succ: string; type?: DependencyType; lag?: number };
/**
 * Premier lien demandé qui ferme une boucle par un parent et ses sous-éléments, que le service ne voit pas : un lien posé sur un parent vaut pour ce qu'il
 * contient (`withParentLinks`). Se lit sur les liens seuls : une tâche sans dates compte aussi. `counted` : les tâches que le calcul suit (non annulées).
 */
export function loopingByParent(row: string, change: PredsChange, links: readonly (AnyLink & { id: string })[], parentOf: ParentOf, counted: ReadonlySet<string>): string | null {
  const touched = new Set([...change.remove, ...change.change.map((c) => c.link)].map((l) => l.id));
  const kept = links.filter((l) => !touched.has(l.id));
  const asked = (l: PredLink): AnyLink => ({ pred: l.pred, succ: row, type: l.type, lag: l.lag });
  const [added, changed] = [change.add.map(asked), change.change.map((c) => ({ before: asked(c.link), after: asked({ pred: c.link.pred, ...c.after }) }))];
  /** Tâches qui attendent chacune, tous ces liens posés. */
  const waitersOf = (all: readonly AnyLink[]): ReadonlyMap<string, readonly string[]> => {
    const next = new Map<string, string[]>();
    for (const l of withParentLinks(parentOf, [...all], counted)) (next.get(l.pred) ?? next.set(l.pred, []).get(l.pred)!).push(l.succ);
    return next;
  };
  /** Ce que vaut `link` revient-il à son point de départ ? */
  const closes = (link: AnyLink, waiters: ReadonlyMap<string, readonly string[]>): boolean => {
    const own = withParentLinks(parentOf, [link], counted);
    const from = new Set(own.map((l) => l.pred));
    const seen = new Set(own.map((l) => l.succ));
    for (const id of seen) {
      if (from.has(id)) return true;
      for (const x of waiters.get(id) ?? []) seen.add(x);
    }
    return false;
  };
  const after = waitersOf([...kept, ...added, ...changed.map((c) => c.after)]);
  const closing = added.find((l) => closes(l, after));
  if (closing) return closing.pred;
  const suspects = changed.filter((c) => closes(c.after, after));
  if (suspects.length === 0) return null;
  // Un lien déjà là n'est refusé que si c'est son nouveau type qui ferme la boucle.
  const before = waitersOf(links);
  return suspects.find((c) => !closes(c.before, before))?.after.pred ?? null;
}

/** Phrase d'une saisie qui change plusieurs liens ; un seul garde la phrase des gestes du Gantt. */
export const predsSentence = (ref: string, notations: readonly string[]): string =>
  notations.length === 0 ? `${ref} n’attend plus aucune tâche montrée ici.` : `${ref} attend ${notations.join(' ; ')}.`;
export const keptSentence = (rest: string): string => `Reste aussi, sans être montré ici : ${rest}.`;
