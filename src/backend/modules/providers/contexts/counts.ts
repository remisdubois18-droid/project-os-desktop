/**
 * Comptages faits par Project OS et joints à une demande de l'assistant « Projet » (D-1396) : par type choisi, combien d'éléments,
 * combien d'ouverts et en retard, combien dans chaque état ; par personne si la classe « Personnes » part. Un modèle compte mal une
 * longue liste : il reprend ces nombres. Tous les éléments des types choisis y sont, même ceux qu'une borne empêche d'envoyer.
 *
 * Fonctions pures. Chaque nombre vient avant le nom qu'il compte : seuls les mots de Project OS et le nombre sont protégés du
 * masquage (`protect`), jamais le nom.
 */
import type { ContextEntry } from './types';

/** Élément compté, avec les mêmes faits que sa ligne. */
export interface CountedItem {
  state: string | null;
  open: boolean;
  late: boolean;
  /** Personnes nommées, par champ : `[libellé du champ, noms]`. */
  people: readonly (readonly [string, readonly string[]])[];
}

export interface CountedType {
  key: string;
  label: string;
  items: readonly CountedItem[];
}

export interface Counts {
  /** Lignes du bloc, avec leur référence : une réponse peut citer un comptage comme source. */
  entries: ContextEntry[];
  protect: string[];
}

/** Préfixe des références de comptage (« [TOTAL-1] »). */
export const COUNT_REF = 'TOTAL';
/** Place prise au plus dans une demande ; les types d'abord, puis les personnes. */
export const COUNTS_MAX_CHARS = 6000;
/** Personnes comptées une à une, par champ : les plus chargées. */
const PEOPLE_MAX = 40;

export const COUNTS_INSTRUCTION = `Project OS a déjà compté, entre les balises « comptages » : à une question « combien », réponds par ces nombres sans recompter la liste, et cite leur référence, par exemple [${COUNT_REF}-1]. Ce qui n’y est pas se compte dans les données.`;
export const COUNTS_NOTICE = 'Project OS joint ses propres comptages (par type, par état, en retard).';
export const COUNTS_NOTICE_PEOPLE = 'Project OS joint ses propres comptages (par type, par état, en retard, par personne).';

const COLLATOR = new Intl.Collator('fr', { numeric: true });

interface Tally {
  total: number;
  open: number;
  late: number;
}
const add = (t: Tally, i: CountedItem): void => {
  t.total += 1;
  if (i.open) t.open += 1;
  if (i.late) t.late += 1;
};
const tallied = (t: Tally): string => `total ${t.total}, non terminés ${t.open}, en retard ${t.late}`;

/** Du plus nombreux au moins nombreux, puis par nom. */
const ranked = <T>(m: ReadonlyMap<string, T>, size: (v: T) => number): [string, T][] => [...m].sort((a, b) => size(b[1]) - size(a[1]) || COLLATOR.compare(a[0], b[0]));

/** Partie d'une ligne : `counted` (mots de Project OS et nombres), puis le nom compté, s'il y en a un. */
interface Part {
  counted: string;
  name?: string;
}

function typeParts(t: CountedType): Part[] {
  const all: Tally = { total: 0, open: 0, late: 0 };
  const states = new Map<string, number>();
  for (const i of t.items) {
    add(all, i);
    if (i.state) states.set(i.state, (states.get(i.state) ?? 0) + 1);
  }
  return [{ counted: tallied(all) }, ...ranked(states, (n) => n).map(([name, n]) => ({ counted: `${n} à l’état : `, name }))];
}

function peopleParts(items: readonly CountedItem[], field: string): Part[] {
  const people = new Map<string, Tally>();
  const nobody: Tally = { total: 0, open: 0, late: 0 };
  for (const i of items) {
    const names = new Set((i.people.find(([label]) => label === field)?.[1] ?? []).map((n) => n.trim()).filter(Boolean));
    if (!names.size) add(nobody, i);
    for (const name of names) {
      const t = people.get(name) ?? { total: 0, open: 0, late: 0 };
      add(t, i);
      people.set(name, t);
    }
  }
  if (!people.size) return [];
  const order = ranked(people, (t) => t.total);
  const others = order.length - PEOPLE_MAX;
  return [
    ...order.slice(0, PEOPLE_MAX).map(([name, t]) => ({ counted: `${tallied(t)} pour : `, name })),
    ...(others > 0 ? [{ counted: `${others} autres personnes, non détaillées` }] : []),
    { counted: `${tallied(nobody)} sans personne` },
  ];
}

/**
 * Comptages des types choisis. `people` : la classe « Personnes » part. `clean` neutralise un libellé ou un nom comme une donnée.
 * Un champ « personne » d'un type est une ligne à part ; au-delà de la place prévue, les lignes suivantes sont laissées.
 */
export function countsOf(types: readonly CountedType[], people: boolean, clean: (v: string) => string): Counts {
  const entries: ContextEntry[] = [];
  const protect = new Set<string>();
  let size = 0;
  const line = (title: string, parts: readonly Part[]): void => {
    const ref = `${COUNT_REF}-${entries.length + 1}`;
    const text = `[${ref}] ${clean(title)} | ${parts.map((p) => `${p.counted}${p.name === undefined ? '' : clean(p.name)}`).join(' | ')} |`;
    if (size + text.length > COUNTS_MAX_CHARS) return;
    size += text.length + 1;
    entries.push({ ref, itemId: null, label: `Comptage fait par Project OS (${title})`, line: text });
    for (const p of parts) protect.add(`| ${p.counted}${p.name === undefined ? ' |' : ''}`);
  };
  const sorted = [...types].filter((t) => t.items.length > 0).sort((a, b) => COLLATOR.compare(a.key, b.key));
  for (const t of sorted) line(t.label, typeParts(t));
  if (people)
    for (const t of sorted)
      for (const field of [...new Set(t.items.flatMap((i) => i.people.map(([label]) => label)))]) {
        const parts = peopleParts(t.items, field);
        if (parts.length) line(`${t.label}, champ « ${field} »`, parts);
      }
  return { entries, protect: [...protect] };
}
