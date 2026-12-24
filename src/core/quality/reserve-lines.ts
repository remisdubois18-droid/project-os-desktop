/**
 * Texte de réserves découpé en lignes : seule règle, pour les réserves d'une décision de jalon (`reserve-follow.ts`) et celles d'un livrable
 * (`deliverables/follow-up.ts`). Module à part et sans import : la recette lit déjà les livrables, l'inverse fermerait une boucle. Fonctions pures.
 */

/**
 * Puce ou numéro de tête (`-`, `–`, `—`, `•`, `*`, `·`, `1.`, `1)`, `(1)`, `a)`), retiré seulement s'il est suivi d'une espace : « -5 % »
 * et « –5 % » restent entiers.
 */
const BULLET = /^\s*(?:[-–—•*·]+|\d{1,3}[.)]|\(\d{1,3}\)|\(?[a-zA-Z]\))(?:\s+|$)/;
/** Forme de comparaison des lignes (casse et espaces ignorés) : seule règle, employée aussi par la fenêtre. */
export const norm = (s: string): string => s.toLocaleLowerCase('fr').replace(/\s+/g, ' ').trim();

/** Ligne nettoyée : puce ou numéro de tête, espaces et « ; » final retirés. */
function cleanLine(raw: string): string {
  return raw
    .replace(BULLET, '')
    .trim()
    .replace(/\s*;+\s*$/, '')
    .trim();
}

/**
 * Toutes les lignes d'un texte de réserves, sans limite de nombre : découpé sur les sauts de ligne ; une seule ligne non vide qui contient
 * « ; » est découpée sur « ; ». Jamais sur la virgule ni le point. Lignes vides et doublons (sans tenir compte de la casse ni des espaces)
 * écartés. Le texte de chaque ligne est entier (le titre est borné au brouillon).
 */
export function allReserveLines(text: string): string[] {
  let parts = text.replace(/\r\n?/g, '\n').split('\n');
  const filled = parts.filter((p) => p.trim() !== '');
  if (filled.length === 1 && filled[0]!.includes(';')) parts = filled[0]!.split(';');
  const seen = new Set<string>();
  const lines: string[] = [];
  for (const p of parts) {
    const line = cleanLine(p);
    if (!line) continue;
    const k = norm(line);
    if (seen.has(k)) continue;
    seen.add(k);
    lines.push(line);
  }
  return lines;
}
