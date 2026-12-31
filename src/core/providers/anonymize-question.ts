/**
 * Nom seul écrit dans une question (D-1487). Dans les données, un prénom ou un nom seul a sa propre étiquette (D-344) : l'IA ne peut pas savoir
 * que « Léopoldine » et « Léopoldine Vauquelin » sont la même personne, et compterait zéro. Dans la question, un nom seul écrit avec une
 * majuscule reçoit donc l'étiquette de la seule personne connue qu'il désigne ; sinon, la personne est prévenue. Fonctions pures.
 */
import { normalizeLabel } from '../domain/text';
import { givenNamesOf, lettersCount, NAME_PARTICLES, surnamesOf } from './anonymize-names';

/** `several` : plusieurs noms connus correspondent ; `lower` : écrit sans majuscule, peut-être un mot courant ; `short` : trop court pour être masqué seul. */
export interface UnclearName {
  written: string;
  why: 'several' | 'lower' | 'short';
}

interface Found {
  start: number;
  end: number;
  kind: string;
  key: string;
}

export interface NameLinks {
  /** Personne désignée par cette donnée de la question ; `null` : son étiquette ne change pas. */
  at(h: Found): { key: string; original: string } | null;
  /** Noms que rien ne relie à une seule personne ; `masked` : ce qui a été masqué, en positions du même texte. */
  unclear(masked: readonly { start: number; end: number }[]): UnclearName[];
}

interface Known {
  /** Même clé que la recherche des noms : `p:` et le rang du groupe. */
  key: string;
  original: string;
  /** Nom de la liste des personnes ou d'un champ « personne ». */
  listed: boolean;
  names: readonly string[];
}

/** Longueur d'un nom trop court pour être masqué seul, mais à dire (« Léa »). */
const SHORT = [2, 3] as const;
const WORD = /[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu;

/** Mots par lesquels on désigne une personne : son prénom, son nom, et chaque partie d'un nom composé. */
function shortForms(name: string): string[] {
  const forms = [...surnamesOf(name), ...givenNamesOf(name)].flatMap((x) => [x, ...x.split(/[\s'’-]+/u)]);
  return [...new Set(forms.map(normalizeLabel))].filter((x) => x && lettersCount(x) >= SHORT[0] && !NAME_PARTICLES.has(x));
}

const sorted = (name: string) => normalizeLabel(name).split(' ').sort().join(' ');

export function nameLinks(text: string, from: number, hits: readonly Found[], people: readonly (readonly string[])[], listed: number, whole: readonly string[]): NameLinks {
  const known: Known[] = [
    ...people.map((names, i) => ({ key: `p:${i}`, original: (names[0] ?? '').trim(), listed: i < listed, names })),
    ...whole.map((name, i) => ({ key: `p:${people.length + i}`, original: name.trim(), listed: false, names: [name] })),
  ];
  /** Mot seul → noms connus de plusieurs mots qui le portent. */
  const byForm = new Map<string, Known[]>();
  for (const k of known) for (const form of new Set(k.names.flatMap(shortForms))) byForm.set(form, [...(byForm.get(form) ?? []), k]);
  /** Ce que les données envoyées avant la question portent déjà. */
  const inData = new Set(hits.filter((h) => h.kind === 'person' && h.end <= from).map((h) => h.key));

  /** La seule personne que ce mot désigne ; `null` : plusieurs ; `undefined` : aucune. */
  const personOf = (form: string): Known | null | undefined => {
    const holders = byForm.get(form);
    if (!holders) return undefined;
    // Les mêmes mots dans un autre ordre (« VAUQUELIN Léopoldine ») sont le même nom.
    const same = new Set(holders[0]!.names.map(sorted));
    if (!holders.every((k) => k.names.some((n) => same.has(sorted(n))))) return null;
    // Le mot est aussi, à lui seul, un nom connu : peut-être quelqu'un d'autre.
    if (known.some((k) => k.listed && !holders.includes(k) && k.names.some((n) => normalizeLabel(n) === form))) return null;
    const sent = holders.filter((k) => inData.has(k.key));
    return sent.length > 1 ? null : (sent[0] ?? holders[0]!);
  };

  const unclear = new Map<string, UnclearName>();
  const say = (written: string, why: UnclearName['why']) => void unclear.set(written, unclear.get(written) ?? { written, why });
  return {
    at(h) {
      if (h.kind !== 'person' || h.start < from) return null;
      const written = text.slice(h.start, h.end);
      const person = personOf(normalizeLabel(written));
      if (person === undefined || person?.key === h.key) return null;
      if (!/\p{Lu}/u.test(written)) return say(written, 'lower'), null;
      if (!person) return say(written, 'several'), null;
      // Les données ne nomment cette personne que par ce mot : son étiquette est déjà la bonne.
      if (!inData.has(person.key) && inData.has(h.key)) return null;
      return { key: person.key, original: person.original };
    },
    unclear(masked) {
      for (const m of text.slice(from).matchAll(WORD)) {
        const start = from + m.index;
        const letters = lettersCount(m[0]);
        if (letters < SHORT[0] || letters > SHORT[1] || !/^\p{Lu}/u.test(m[0])) continue;
        if (masked.some((s) => s.start < start + m[0].length && start < s.end)) continue;
        if (byForm.has(normalizeLabel(m[0]))) say(m[0], 'short');
      }
      return [...unclear.values()];
    },
  };
}

const UNCLEAR: Readonly<Record<UnclearName['why'], (name: string) => string>> = {
  several: (name) => `L’IA ne peut pas savoir qui est « ${name} » : plusieurs noms connus correspondent. Écrivez le prénom et le nom.`,
  lower: (name) => `« ${name} » est masqué comme un nom, sans dire à l’IA de qui il s’agit. Si c’est une personne, écrivez son prénom et son nom.`,
  short: (name) => `L’IA ne peut pas savoir qui est « ${name} » : un nom si court n’est pas reconnu seul. Écrivez le prénom et le nom.`,
};

/** Ce que la personne doit savoir avant l'envoi, et avec la réponse, car l'aperçu ne revient pas à chaque question. */
export const unclearNotices = (names: readonly UnclearName[]): string[] => names.map((n) => UNCLEAR[n.why](n.written));
/** Le même avis pour l'historique des envois, sans le nom. */
export const UNCLEAR_KEPT = 'Un nom seul de la question n’a pas été relié à une personne.';
