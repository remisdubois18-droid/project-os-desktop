/**
 * Comparaison du contrôle de place (D229-COPIES-SANS-LIEN, D229-DOSSIER-RESERVE ; D-231) : le chemin réel relevé d'un dossier
 * est-il celui attendu (chemin réel de son parent suivi de son nom) ?
 * - identiques : oui, sur toute plate-forme ;
 * - Windows (NTFS, insensible à la casse) : à la casse près ;
 * - macOS (APFS et HFS+, insensibles à la casse et à la forme Unicode ; HFS+ rend les noms en forme décomposée, NFD) : à la
 *   casse et à la forme près (comparaison en forme composée, NFC), jamais un faux refus d'un dossier accentué ;
 * - ailleurs (Linux) : une autre casse ou une autre forme est un autre nom, donc un autre dossier.
 */
export function samePlace(actual: string, expected: string, platform: NodeJS.Platform): boolean {
  if (actual === expected) return true;
  if (platform === 'win32') return actual.toLowerCase() === expected.toLowerCase();
  if (platform === 'darwin') return actual.normalize('NFC').toLowerCase() === expected.normalize('NFC').toLowerCase();
  return false;
}
