/** Mots d'un nom connu : nom de famille, prénom, particules (D-344). Pur. */

export const lettersCount = (s: string) => (s.match(/\p{L}/gu) ?? []).length;

/**
 * Nom de famille d'une écriture connue de plusieurs mots (décision de l'orchestrateur, relance 3) : la partie avant la
 * virgule (« Martin, Jean ») ; sinon les mots tout en capitales (« MARTIN Jean ») ; sinon — aucune autre supposition —
 * ce qui suit le premier mot (« de La Tour ») et le dernier mot (« Tour »). « Martin Jean » écrit sans marque fait donc
 * prendre « Jean » pour le nom de famille (limite écrite au guide). Une écriture d'un seul mot n'a pas de nom de
 * famille distinct.
 */
export function surnamesOf(name: string): string[] {
  const trimmed = name.trim();
  const comma = trimmed.indexOf(',');
  if (comma > 0 && trimmed.slice(comma + 1).trim()) return [trimmed.slice(0, comma)];
  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length < 2) return [];
  const upper = words.filter((w) => lettersCount(w) >= 2 && w === w.toUpperCase() && w !== w.toLowerCase());
  if (upper.length > 0 && upper.length < words.length) return [upper.join(' ')];
  return [words.slice(1).join(' '), words[words.length - 1]!];
}

/** Particules d'un nom, jamais masquées seules (« de », « van », « della »…). */
export const NAME_PARTICLES = new Set(['de', 'du', 'des', 'd', 'l', 'la', 'le', 'les', 'van', 'von', 'der', 'den', 'ten', 'ter', 'da', 'di', 'do', 'dos', 'das', 'del', 'della', 'dello', 'degli', 'el', 'al', 'ben', 'bin', 'bint', 'ibn', 'mac', 'mc', 'o', 'y', 'e', 'et']);

/**
 * Prénom d'une écriture connue de plusieurs mots (D-344, constat SEC-08 de l'audit) : ce qui n'est pas le nom de
 * famille de `surnamesOf`. Écriture marquée (virgule, capitales) : les autres mots ; sinon le **premier mot** (« Jean »
 * de « Jean Martin », « Marie-Claire » de « Marie-Claire de La Tour », et « Martin » de « Martin Jean » écrit nom avant
 * prénom sans marque : ainsi les deux mots d'un nom connu sont masqués seuls, quel que soit l'ordre). Chaque partie
 * d'un prénom composé compte aussi (« Claire » de « Marie-Claire »).
 */
export function givenNamesOf(name: string): string[] {
  const trimmed = name.trim();
  const comma = trimmed.indexOf(',');
  let given: string[];
  if (comma > 0 && trimmed.slice(comma + 1).trim()) given = trimmed.slice(comma + 1).trim().split(/\s+/);
  else {
    const words = trimmed.split(/\s+/).filter(Boolean);
    if (words.length < 2) return [];
    const upper = words.filter((w) => lettersCount(w) >= 2 && w === w.toUpperCase() && w !== w.toLowerCase());
    given = upper.length > 0 && upper.length < words.length ? words.filter((w) => !upper.includes(w)) : [words[0]!];
  }
  const parts = given.flatMap((w) => [w, ...w.split(/[-'’]/)]);
  return [...new Set([given.join(' '), ...parts])];
}
