/**
 * Texte d'un rendu HTML d'essai : balises retirées jusqu'à ce qu'il n'en reste plus (un retrait en une passe peut laisser une
 * balise reformée, ce que CodeQL signale). Sert seulement à comparer du texte dans les essais, jamais à nettoyer une page.
 */
export function withoutTags(html: string): string {
  let out = html;
  for (let before = ''; before !== out; ) {
    before = out;
    out = out.replace(/<[^>]+>/g, '');
  }
  return out;
}
