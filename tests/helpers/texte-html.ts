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

/**
 * Entités du rendu HTML d'essai rendues en signes. `&amp;` est décodée en dernier : décodée d'abord, « &amp;lt; » deviendrait
 * « < » (double décodage, signalé par CodeQL).
 */
export function decodeEntities(html: string): string {
  return html.replace(/&#x27;/g, '’').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
}

/** Texte employé tel quel dans une expression régulière : tous les signes spéciaux sont échappés, barre oblique inverse comprise. */
export function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

