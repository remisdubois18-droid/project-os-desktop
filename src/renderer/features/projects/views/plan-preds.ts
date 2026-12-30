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
import type { Timing } from '../gantt/gantt-write';

const CODES: Record<string, DependencyType> = { FD: 'fs', DD: 'ss', FF: 'ff', DF: 'sf', FS: 'fs', SS: 'ss', SF: 'sf' };
const SHOWN: Record<DependencyType, string> = { fs: 'FD', ss: 'DD', ff: 'FF', sf: 'DF' };
const TYPED = new RegExp(`^(.+?)\\s*(${Object.keys(CODES).join('|')})\\s*([+-].*)?$`, 'i');
const LAGGED = /^(.*\d)\s*([+-].*)$/;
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
  unknown: (t: string, who: string) => `${quoted(t)} : aucune tâche ${who} dans ce projet.`,
  several: (t: string, refs: readonly string[]) => `${quoted(t)} peut être ${refs.join(' ou ')}. Écrivez la référence entière.`,
  self: (t: string) => `${quoted(t)} : une tâche ne peut pas s’attendre elle-même.`,
  twice: (t: string, ref: string) => `${quoted(t)} : ${ref} est écrit deux fois.`,
  lag: (t: string) => `${quoted(t)} : le décalage est un nombre entier de jours de travail, de −365 à 365.`,
  loop: (t: string, pred: string, succ: string) => `${quoted(t)} : ${pred} attend déjà ${succ}, directement ou non. Ce lien formerait une boucle.`,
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
    if (token.includes(',')) return predsErrors.comma(token);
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
  for (const l of links) if (!gone.has(l.id)) next.set(l.succ, [...(next.get(l.succ) ?? []), l.pred]);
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

/** Phrase d'une saisie qui change plusieurs liens ; un seul garde la phrase des gestes du Gantt. */
export const predsSentence = (ref: string, notations: readonly string[]): string =>
  notations.length === 0 ? `${ref} n’attend plus aucune tâche montrée ici.` : `${ref} attend ${notations.join(' ; ')}.`;
export const keptSentence = (rest: string): string => `Reste aussi, sans être montré ici : ${rest}.`;
