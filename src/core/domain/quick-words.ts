/**
 * Découpage en mots de l'ajout rapide (D-563) : chaque mot garde sa place exacte dans le texte saisi. Les lectures de `quick-date.ts` et de
 * `quick-duration.ts` avancent de mot en mot, plutôt que par de longues expressions sur tout le texte.
 */
import { searchFold } from './search-text';

export interface Word {
  /** Le mot sans accents ni majuscules ; un nombre est un mot à lui seul (« 14h » en fait deux). */
  t: string;
  start: number;
  end: number;
  /** Ce qui le sépare du mot d'avant ; pour le premier, le début du texte. */
  gap: string;
  /** Entre guillemets : une citation, pas une consigne. */
  quoted: boolean;
}

type NumberWord = Word & { t: `${number}` };

/** Un nombre, un mois abrégé avec son point (« janv. »), ou un mot. */
const WORD = /[0-9]+|(?:janv|f[ée]vr?|avr|juil|sept|oct|nov|d[ée]c)\.(?=\s|$)|[\p{L}\p{M}]+/giu;

export function splitWords(text: string): Word[] {
  const quotes = [...text.matchAll(/«[^»]*»|“[^”]*”|"[^"]*"/g)].map((m) => [m.index, m.index + m[0].length] as const);
  const out: Word[] = [];
  let last = 0;
  let quote = 0;
  for (const m of text.matchAll(WORD)) {
    const end = m.index + m[0].length;
    while (quote < quotes.length && quotes[quote]![1] <= m.index) quote++;
    out.push({ t: searchFold(m[0].replace('.', '')), start: m.index, end, gap: text.slice(last, m.index), quoted: quote < quotes.length && quotes[quote]![0] < m.index });
    last = end;
  }
  return out;
}

/** Deux mots qui se suivent dans la même tournure : une espace, une apostrophe ou un trait d'union. */
const FOLLOWS = /^(?:\s*['’ʼ‘]?\s*|[-‐‑])$/;
export const follows = (w: Word | undefined): w is Word => w !== undefined && FOLLOWS.test(w.gap);
export const spaced = (w: Word | undefined): w is Word => w !== undefined && /^\s+$/.test(w.gap);
export const isNumber = (w: Word | undefined, digits = 2): w is NumberWord => w !== undefined && w.t.length <= digits && /^[0-9]/.test(w.t);

/** Un signe collé fait du mot un morceau d'autre chose : « plan-demain », « demain.html », « #lundi », « jusqu'au 12 ». */
export const gluedBefore = (words: readonly Word[], at: number): boolean => (at > 0 && words[at]!.gap === '') || /[-‐‑/\\_@#&=+.'’ʼ‘*%$€]$/.test(words[at]!.gap);
export const gluedAfter = (words: readonly Word[], to: number): boolean => to < words.length && /^(?:|[-‐‑/\\_@#&=+.'’ʼ‘*%$€]\S*)$/.test(words[to]!.gap);

/** Une suite de mots attendue. `read` rend la place du mot d'après, ou -1. */
export type Phrase = (words: readonly Word[], at: number) => number;

/** « fin de|du ce? mois » : des mots à la suite, « a|b » au choix, « x? » facultatif. */
export function phrase(pattern: string): Phrase {
  const steps = pattern.split(' ').map((p) => ({ any: new Set(p.replace('?', '').split('|')), optional: p.endsWith('?') }));
  return (words, at) => {
    let i = at;
    for (const { any, optional } of steps) {
      const w = words[i];
      if (w && any.has(w.t) && (i === at || follows(w))) i++;
      else if (!optional) return -1;
    }
    return i;
  };
}

/** Première tournure reconnue à cette place ; -1 : aucune. */
export function firstOf(phrases: readonly Phrase[], words: readonly Word[], at: number): number {
  for (const read of phrases) {
    const to = read(words, at);
    if (to > at) return to;
  }
  return -1;
}

const COUNTS: Record<string, number> = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, treize: 13, quatorze: 14, quinze: 15, seize: 16, vingt: 20, trente: 30 };
/** « 3 », « trois » ; `null` : pas un nombre lu. */
export const countOf = (w: Word | undefined): number | null => (isNumber(w, 3) ? Number(w.t) : w ? (COUNTS[w.t] ?? null) : null);

const TENS: Record<string, number> = { vingt: 20, trente: 30, quarante: 40, cinquante: 50 };
/** Nombre en lettres, de un à cinquante-neuf : « dix-huit », « vingt et une », « quarante-cinq ». `[place d'après, nombre]`. */
export function spelledAt(words: readonly Word[], at: number): [to: number, n: number] | null {
  const word = (i: number): string => (i === at || follows(words[i]) ? (words[i]?.t ?? '') : '');
  const unit = COUNTS[word(at + 1)] ?? 0;
  if (word(at) === 'dix' && unit >= 7 && unit <= 9) return [at + 2, 10 + unit];
  const tens = TENS[word(at)];
  if (tens === undefined) return COUNTS[word(at)] === undefined ? null : [at + 1, COUNTS[word(at)]!];
  if (word(at + 1) === 'et' && /^une?$/.test(word(at + 2))) return [at + 3, tens + 1];
  return unit >= 2 && unit <= 9 ? [at + 2, tens + unit] : [at + 1, tens];
}

const HOUR = phrase('h|heure|heures');
/** Une heure de la journée commence ici : « 14h », « 14:30 », « à 14h », « de 9h », « à midi ». */
export function clockAt(words: readonly Word[], at: number): boolean {
  if (!follows(words[at])) return false;
  const i = /^(?:a|de|des|vers|entre|avant|apres)$/.test(words[at].t) ? at + 1 : at;
  if (i > at && words[i]?.t === 'midi' && follows(words[i])) return true;
  return isNumber(words[i]) && follows(words[i]) && ((follows(words[i + 1]) && HOUR(words, i + 1) > 0) || (words[i + 1]?.gap === ':' && isNumber(words[i + 1])));
}
/** Rien ne s'y rattache après : fin du texte, ponctuation, « # », « @ », « ! ». */
export const endsAt = (words: readonly Word[], at: number): boolean => at >= words.length || !follows(words[at]);
