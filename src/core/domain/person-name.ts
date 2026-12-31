/**
 * Nom d'une personne comparé ou cherché mot par mot (D-1500) : « Dupont Jean », « DUPONT J » et « M. Jean Dupont » désignent « Jean Dupont ». Accents,
 * majuscules, tirets et apostrophes ne comptent pas. Fonctions pures ; la page d'accueil du téléphone a sa propre écriture de `findsName`.
 */
import { foldText } from './text';

/** Civilités, sans accent ni point. */
export const CIVILITIES: ReadonlySet<string> = new Set(['m', 'mm', 'mr', 'mme', 'mmes', 'mlle', 'mlles', 'dr', 'pr', 'me', 'monsieur', 'madame', 'mademoiselle', 'messieurs', 'mesdames', 'docteur', 'professeur', 'maitre']);

const wordsOf = (text: string): string[] =>
  foldText(text)
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .split(/[^\p{L}\p{N}\p{M}]+/u)
    .filter(Boolean);

/** Petits mots d'un nom de famille (« Le Gall », « Da Silva ») : ils ne font pas un prénom. */
const PARTICLES = new Set(['le', 'la', 'les', 'l', 'de', 'du', 'des', 'd', 'da', 'das', 'di', 'do', 'dos', 'del', 'della', 'van', 'von', 'der', 'den', 'ten', 'el', 'al', 'ben', 'mac', 'mc', 'st', 'saint', 'sainte', 'et']);
/** Le nom a un prénom : deux parties séparées par une espace, sans compter les petits mots ni les civilités. « Roux-Martin » n'en fait qu'une. */
export const isFullName = (text: string): boolean => text.split(/\s+/).filter((part) => wordsOf(part).some((w) => !PARTICLES.has(w) && !CIVILITIES.has(w))).length >= 2;

/**
 * Deux écritures du même nom ont la même clé. « M. Le Gall » et « Mme Le Gall » restent deux personnes : la civilité ne part que devant un prénom et
 * un nom.
 */
export function nameKey(name: string): string {
  let said = foldText(name).trim();
  // « Pr Dr Jean Dupont » : deux civilités, rarement plus.
  for (let i = 0; i < 3; i++) {
    const [first] = /^[\p{L}]+(?:\.\s*|\s+)/u.exec(said) ?? [''];
    const rest = said.slice(first.length);
    if (first === '' || !CIVILITIES.has(first.replace(/[.\s]+$/, '')) || !isFullName(rest)) break;
    said = rest;
  }
  return wordsOf(said).sort().join(' ') || said;
}

/**
 * Chaque mot cherché commence un mot du texte, dans n'importe quel ordre ; ou tout ce qui est cherché se lit d'un seul tenant, dans un mot (« pont »)
 * ou à partir du début d'un mot (« oconnor »).
 */
export function findsName(text: string, wanted: string): boolean {
  const sought = wordsOf(wanted);
  while (sought.length > 1 && CIVILITIES.has(sought[0]!)) sought.shift();
  if (sought.length === 0) return foldText(text).includes(foldText(wanted.trim()));
  const words = wordsOf(text);
  const whole = sought.join('');
  return sought.every((w) => words.some((x) => x.startsWith(w))) || words.some((x, i) => x.includes(whole) || words.slice(i).join('').startsWith(whole));
}
