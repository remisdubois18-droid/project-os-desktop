/**
 * Numéro écrit dans le titre d'une réunion qui se répète (D-1407) : « Réunion de chantier n°1 », puis « n°2 ». Règle pure.
 * Seul un numéro annoncé compte (« n° 1 », « numéro 1 », « #1 »), le dernier du titre. Un nombre seul (« Bilan 2027 ») et une référence
 * (« n°2027-014 ») ne sont jamais changés.
 */
const NUMBER = /(?<![\p{L}\p{N}])((?:n\s*[°º]|numéro|#)\s*)(\d{1,4})(?![\p{L}\p{N}]|[-/.]\p{N})/giu;

const lastNumber = (title: string): RegExpMatchArray | undefined => [...title.matchAll(NUMBER)].at(-1);

/** Numéro annoncé dans le titre ; `null` sans numéro. */
export function numberInTitle(title: string): number | null {
  const m = lastNumber(title);
  return m ? Number(m[2]) : null;
}

/** Ce qui porte son propre numéro : « Lot n°2 – réunion de chantier ». « Point d'étape n°3 » et « Comité de site n°3 » nomment la réunion. */
const NUMBERED_THING = /(?<!\p{L}|(?<!\p{L})(?:de\s+|d['’]\s*))(?:lots?|b[âa]t(?:iments?|\.)?|phase|tranche|étape|étage|salle|porte|zone|secteur|site|marché|école)\s*$/iu;
/**
 * Le numéro du titre est-il celui de la réunion, selon toute apparence (D-1504) ? Non s'il y en a plusieurs (« chantier n°1 – lot n°2 »), s'il est
 * celui d'autre chose (« lot n°2 »), ou si d'autres mots le suivent sans signe entre eux (« n° 12 rue des Lilas ») ; « n° 3 du comité » en est un.
 */
export function isMeetingNumber(title: string): boolean {
  const all = [...title.matchAll(NUMBER)];
  const [only] = all;
  return all.length === 1 && !NUMBERED_THING.test(title.slice(0, only!.index)) && !/^\s*(?!(?:du|de|des|d(?=['’])|en|avec|pour|sur|à|au|aux)(?![\p{L}\p{N}]))[\p{L}\p{N}]/iu.test(title.slice(only!.index! + only![0].length));
}

/** Même titre, avec ce numéro (les zéros de tête sont gardés : « n°01 », « n°02 ») ; inchangé sans numéro. */
export function titleWithNumber(title: string, number: number): string {
  const m = lastNumber(title);
  if (!m) return title;
  const at = m.index! + m[1]!.length;
  return `${title.slice(0, at)}${String(number).padStart(m[2]!.length, '0')}${title.slice(at + m[2]!.length)}`;
}

/** Titre de la réunion placée `step` rangs plus loin dans la série. */
export function numberedTitle(title: string, step: number): string {
  const n = numberInTitle(title);
  return n === null ? title : titleWithNumber(title, n + step);
}
