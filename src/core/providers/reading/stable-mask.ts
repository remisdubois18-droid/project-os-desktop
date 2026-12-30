/**
 * Masquage d'une réponse lue par une application extérieure (D-741). Chaque valeur est masquée, jamais les mots de la réponse elle-même. Une même
 * donnée garde la même étiquette d'une lecture à l'autre tant que l'Espace de travail reste ouvert : la correspondance ne quitte pas la mémoire.
 * Personnes et montants ne restent lisibles que si la personne l'a permis ; tout le reste (courriel, téléphone, adresse, compte bancaire,
 * identifiant, santé, mot de passe) est toujours masqué.
 */
import { normalizeLabel } from '../../domain/text';
import { listedWordIn, maskText, type KnownData, type MaskKind } from '../anonymize';
import { GAP } from '../anonymize-signs';

export interface Shown {
  people: boolean;
  amounts: boolean;
}

/** Mots des étiquettes, tels que `maskText` les pose. */
const WORDS: Readonly<Record<string, MaskKind>> = { Personne: 'person', Courriel: 'email', Téléphone: 'phone', Montant: 'amount', Adresse: 'address', IBAN: 'iban', Identifiant: 'identifier', Santé: 'health', Secret: 'secret', Masqué: 'word' };
/**
 * Une seule écriture par signe avant de chercher ce qui est à masquer : espaces, tirets et chiffres particuliers (Word, PDF) ramenés à l'ordinaire, signes
 * invisibles retirés. Un numéro ou un nom coupé par un signe invisible passerait sinon en clair. Vaut aussi pour les noms connus.
 */
export function plainText(v: string): string {
  return cleaned(v, /[\p{Cf}\u115F\u1160\u3164]|\u034F|[\uFE00-\uFE0F]/gu);
}
/** Garde les signes sans largeur qui peuvent séparer deux mots : `maskText` les lit des deux façons. */
const toMask = (v: string): string => cleaned(v, /(?![\u200B\u2060\uFEFF])[\p{Cf}\u115F\u1160\u3164]|\u034F|[\uFE00-\uFE0F]/gu);
const GAPS = new RegExp(GAP.source, 'g');
const withoutGaps = (v: string): string => (GAP.test(v) ? v.replace(GAPS, '').normalize('NFC') : v);

function cleaned(v: string, invisible: RegExp): string {
  return v
    // Une puissance ou une fraction garde son sens : « 10² » n'est pas « 102 ».
    .replace(/[\u00B2\u00B3\u00B9\u2070\u2074-\u2079]+/g, '^$&')
    .replace(/[\u00BC-\u00BE\u2150-\u215E]/g, (f) => ` ${f.normalize('NFKC').replace('\u2044', '/')}`)
    .normalize('NFKC')
    .replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, ' ')
    .replace(invisible, '')
    .replace(/\p{Zs}+/gu, ' ')
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/(?<!\d)0[1-9](?:\/\d{2}){4}(?!\d)/g, (n) => n.replaceAll('/', ' '))
    // Un signe retiré peut réunir une lettre et son accent : le texte doit rester tel que `maskText` le lit.
    .normalize('NFC')
    .trim();
}
const LABEL = new RegExp(`(?<![\\p{L}\\p{N}])(?:${Object.keys(WORDS).join('|')}) \\d+(?![\\p{L}\\p{N}])`, 'gu');
/** Étiquettes écrites dans un texte. */
export const labelsIn = (text: string): string[] => [...text.matchAll(LABEL)].map((m) => m[0]);
/** Entre deux valeurs : aucune donnée reconnue ne peut l'enjamber. */
const BREAK = '\n|\n';

export class StableMask {
  readonly #labels = new Map<string, string>();
  readonly #counts = new Map<string, number>();
  /** Étiquette posée et donnée qu'elle remplace. */
  readonly #originals = new Map<string, string>();
  /** Mots d'un projet écrits comme une étiquette (« Personne 1 ») : on ne sait plus lequel des deux l'application recopie. */
  readonly #ambiguous = new Set<string>();

  /** Les mêmes valeurs, masquées, dans le même ordre. Un saut de ligne dans une valeur devient une espace. `posed` reçoit les étiquettes posées. */
  apply(values: readonly string[], known: KnownData, shown: Shown, posed?: Set<string>): string[] {
    const clean = values.map(toMask);
    for (const v of clean) for (const label of labelsIn(withoutGaps(v))) this.#ambiguous.add(label);
    const text = clean.join(BREAK);
    // `maskText` compte ses positions dans la forme composée : ailleurs, elles tomberaient à côté.
    if (text !== text.normalize('NFC')) throw new Error('Texte non composé.');
    const mask = maskText(text, known);
    const out: string[] = [];
    let start = 0;
    let n = 0;
    for (const value of clean) {
      const end = start + value.length;
      let done = '';
      let at = start;
      while (n < mask.spans.length && mask.spans[n]!.end <= start) n += 1;
      for (; n < mask.spans.length && mask.spans[n]!.start < end; n += 1) {
        const span = mask.spans[n]!;
        const kind = WORDS[span.label.split(' ')[0]!];
        const from = Math.max(span.start, start);
        const to = Math.min(span.end, end);
        // Un mot toujours masqué le reste à l'intérieur d'un nom que la personne laisse lire (D-1012).
        const clear = ((kind === 'person' && shown.people) || (kind === 'amount' && shown.amounts)) && (!known.words?.length || listedWordIn(text.slice(from, to), known.words) === null);
        const label = clear ? null : this.#label(span.label.split(' ')[0]!, mask.table.get(span.label) ?? span.original);
        if (label !== null) posed?.add(label);
        done += text.slice(at, from) + (label ?? text.slice(from, to));
        at = to;
        // Une donnée à cheval sur deux valeurs est masquée dans les deux.
        if (span.end > end) break;
      }
      out.push(withoutGaps(done + text.slice(at, end)));
      start = end + BREAK.length;
    }
    return out;
  }

  #label(word: string, written: string): string {
    const original = withoutGaps(written);
    const key = `${word}|${normalizeLabel(original) || original}`;
    let label = this.#labels.get(key);
    if (!label) {
      const rank = (this.#counts.get(word) ?? 0) + 1;
      this.#counts.set(word, rank);
      label = `${word} ${rank}`;
      this.#labels.set(key, label);
      this.#originals.set(label, original);
    }
    return label;
  }

  /**
   * Remet les données à la place des étiquettes d'un texte écrit par l'application, pour la personne seule (D-1142). `allowed` juge chaque étiquette ;
   * une étiquette inconnue ou refusée arrête tout et est rendue dans `refused`.
   */
  restore(text: string, allowed: (label: string) => boolean): { text: string } | { refused: string } {
    let refused: string | null = null;
    const out = text.replace(LABEL, (label) => {
      const original = this.#originals.get(label);
      if (original !== undefined && allowed(label) && !this.#ambiguous.has(label)) return original;
      refused ??= label;
      return label;
    });
    return refused === null ? { text: out } : { refused };
  }
}
