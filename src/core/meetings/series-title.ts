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
