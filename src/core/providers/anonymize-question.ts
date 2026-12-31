/**
 * Nom seul écrit dans une question (D-1487). Dans les données, un prénom ou un nom seul a sa propre étiquette (D-344) : l'IA ne peut pas savoir
 * que « Léopoldine » et « Léopoldine Vauquelin » sont la même personne, et compterait zéro. Dans la question et dans la conversation, un nom
 * seul écrit avec une majuscule reçoit donc l'étiquette de la seule personne connue qu'il désigne ; sinon, la personne est prévenue.
 * « Seul » se vérifie : « Paul Vauquelin » n'est pas Léopoldine. Fonctions pures.
 */
import { pushTo } from '../domain/grouping';
import { normalizeLabel } from '../domain/text';
import { givenNamesOf, lettersCount, NAME_PARTICLES, surnamesOf } from './anonymize-names';

/**
 * `several` : plusieurs noms connus correspondent ; `lower` : écrit sans majuscule, peut-être un mot courant ; `short` : trop court pour
 * être masqué seul ; `other` : un mot voisin fait peut-être un autre nom ; `data` : relié, mais des données le portent dans un tel nom.
 */
export interface UnclearName {
  written: string;
  why: 'several' | 'lower' | 'short' | 'other' | 'data';
}

interface Found {
  start: number;
  end: number;
  kind: string;
  key: string;
}

export interface NameLinks {
  /** Personne désignée par cette donnée de la question ou de la conversation ; `null` : son étiquette ne change pas. `same` : le même mot, dans les données, la désigne toujours. */
  at(h: Found): { key: string; original: string; same: boolean } | null;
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

const partsOf = (name: string): string[] => normalizeLabel(name).split(/[\s'’-]+/u);

/** Mots qui ouvrent une phrase ou annoncent un nom : devant un nom de famille, ils n'en font pas partie. */
const BEFORE_NAME = new Set(
  ('m mm mme mlle mr dr pr me monsieur madame mademoiselle messieurs mesdames docteur maitre professeur a au aux avec avant apres alors aussi car chez combien comment ' +
    'dans de depuis des donc du elle en entre est et il ils la le les leur mais merci bonjour ni ou par pendant pour pourquoi quand que quel quelle quelles quels qui quoi ' +
    'sans selon si sur vers affiche cherche compte demande dis donne explique liste montre previens rappelle relance resume trouve verifie').split(' '),
);
const DATES = new Set('lundi mardi mercredi jeudi vendredi samedi dimanche janvier fevrier mars avril mai juin juillet aout septembre octobre novembre decembre'.split(' '));
const WORD_BEFORE = /([\p{L}\p{N}][\p{L}\p{N}.'’-]*?)(?:-|[^\S\n]+\(?)$/u;
const WORD_AFTER = /^(?:-|[^\S\n]+\(?)([\p{L}\p{N}][\p{L}\p{N}'’-]*)/u;

/** Mot à majuscule, collé au nom, que cette personne ne porte pas : « Paul », « P. », « Durand ». */
function stranger(word: string | undefined, own: ReadonlySet<string>, usual: ReadonlySet<string>): boolean {
  if (!word || !/^\p{Lu}/u.test(word)) return false;
  const parts = partsOf(word.replace(/\./g, ' ')).filter(Boolean);
  if (parts.length === 0 || usual.has(parts[0]!)) return false;
  // Une initiale vaut le mot qu'elle commence.
  return !parts.every((x) => own.has(x) || (x.length === 1 && [...own].some((o) => o.startsWith(x))));
}

const sorted = (name: string) => normalizeLabel(name).split(' ').sort().join(' ');

/** `from` : début de la question ; `recalled` : portée des échanges rappelés, où un nom se relie aussi, sans rien redire. */
export function nameLinks(text: string, from: number, recalled: readonly [number, number] | null, hits: readonly Found[], people: readonly (readonly string[])[], listed: number, whole: readonly string[]): NameLinks {
  const inTalk = (h: Found) => h.start >= from || (!!recalled && h.start >= recalled[0] && h.end <= recalled[1]);
  const known: Known[] = [
    ...people.map((names, i) => ({ key: `p:${i}`, original: (names[0] ?? '').trim(), listed: i < listed, names })),
    ...whole.map((name, i) => ({ key: `p:${people.length + i}`, original: name.trim(), listed: false, names: [name] })),
  ];
  /** Mot seul → noms connus de plusieurs mots qui le portent. */
  const byForm = new Map<string, Known[]>();
  for (const k of known) for (const form of new Set(k.names.flatMap(shortForms))) pushTo(byForm, form, k);
  /** Ce que les données envoyées avant la question portent déjà. */
  const sentHits = hits.filter((h) => h.kind === 'person' && !inTalk(h));
  const inData = new Set(sentHits.map((h) => h.key));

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

  /** Le nom avec le mot voisin qui le rattache peut-être à quelqu'un d'autre ; `null` : il est bien seul. */
  const otherName = (h: Found, person: Known): string | null => {
    const own = new Set(person.names.flatMap(partsOf).filter(Boolean));
    const before = WORD_BEFORE.exec(text.slice(Math.max(0, h.start - 60), h.start))?.[1];
    const after = WORD_AFTER.exec(text.slice(h.end, h.end + 60))?.[1];
    const written = text.slice(h.start, h.end);
    if (stranger(after, own, DATES)) return `${written} ${after}`;
    // Devant un prénom, un mot à majuscule ouvre la phrase (« Appeler Léopoldine »), sauf un nom tout en capitales (« DURAND Léopoldine »).
    const given = person.names.flatMap(givenNamesOf).some((n) => normalizeLabel(n) === normalizeLabel(written)) && !person.names.flatMap(surnamesOf).some((n) => normalizeLabel(n) === normalizeLabel(written));
    if (given && !/^\p{Lu}{2,}$/u.test(before ?? '')) return null;
    return stranger(before, own, BEFORE_NAME) ? `${before} ${written}` : null;
  };
  /** Mot seul et personne → vrai si toutes ses apparitions dans les données peuvent la désigner. */
  const sameInData = new Map<string, boolean>();
  const same = (h: Found, person: Known): boolean => {
    const id = `${h.key}|${person.key}`;
    const known = sameInData.get(id) ?? sentHits.every((x) => x.key !== h.key || otherName(x, person) === null);
    sameInData.set(id, known);
    return known;
  };

  const unclear = new Map<string, UnclearName>();
  const say = (written: string, why: UnclearName['why']) => void unclear.set(written, unclear.get(written) ?? { written, why });
  return {
    at(h) {
      if (h.kind !== 'person' || !inTalk(h)) return null;
      const written = text.slice(h.start, h.end);
      // Ce qui a déjà été dit avec un échange passé ne se redit pas.
      const doubt = (name: string, why: UnclearName['why']) => void (h.start >= from && say(name, why));
      const person = personOf(normalizeLabel(written));
      if (person === undefined || person?.key === h.key) return null;
      if (!/\p{Lu}/u.test(written)) return doubt(written, 'lower'), null;
      if (!person) return doubt(written, 'several'), null;
      const other = otherName(h, person);
      if (other) return doubt(other, 'other'), null;
      // Les données ne nomment cette personne que par ce mot : son étiquette est déjà la bonne.
      if (!inData.has(person.key) && inData.has(h.key)) return null;
      if (!same(h, person)) doubt(written, 'data');
      return { key: person.key, original: person.original, same: same(h, person) };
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
  other: (name) => `« ${name} » ne correspond à aucune personne connue : l’IA ne sait pas de qui il s’agit. Vérifiez le nom.`,
  data: (name) => `Des éléments citent « ${name} » avec un autre mot, peut-être pour quelqu’un d’autre : l’IA ne les compte pas. Vérifiez-les.`,
  short: (name) => `L’IA ne peut pas savoir qui est « ${name} » : un nom si court n’est pas reconnu seul. Écrivez le prénom et le nom.`,
};

/** Ce que la personne doit savoir avant l'envoi, et avec la réponse, car l'aperçu ne revient pas à chaque question. */
export const unclearNotices = (names: readonly UnclearName[]): string[] => names.map((n) => UNCLEAR[n.why](n.written));
/** Le même avis pour l'historique des envois, sans le nom. */
export const UNCLEAR_KEPT = 'Un nom seul de la question n’a pas été relié à une personne.';
