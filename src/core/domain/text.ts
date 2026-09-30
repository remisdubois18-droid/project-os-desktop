/**
 * Normalisation de texte commune (TECH.normalisation-texte, CH-12) : une seule règle « sans accents » pour tout le
 * noyau. `stripAccents` retire les diacritiques combinants U+0300 à U+036F après décomposition NFD ; `foldText`
 * ajoute la casse. Les règles plus larges (`slugify`, `normalizeLabel`) sont construites dessus, sans changer de sens
 * (tests d'équivalence : `tests/unit/text-normalisation.test.ts`).
 */

/** Texte sans accents (`Élément` → `Element`) ; casse, ponctuation et espaces conservés. */
export function stripAccents(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/** Forme de comparaison minimale : sans accents ni casse (`Élément` → `element`) ; le reste est conservé. */
export function foldText(value: string): string {
  return stripAccents(value).toLowerCase();
}

/** Transforme un libellé en clé technique (`Ma méthode` → `ma_methode`). */
export function slugify(label: string, maxLength = 40): string {
  let s = foldText(label)
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!/^[a-z]/.test(s)) s = `m_${s}`;
  return s.slice(0, maxLength).replace(/_+$/g, '') || 'm';
}

/** Forme de comparaison d'un libellé : sans accents, sans casse, ponctuation et espaces réduits. */
export function normalizeLabel(value: string): string {
  return stripAccents(value)
    .replace(/œ/gi, 'oe')
    .replace(/æ/gi, 'ae')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}
