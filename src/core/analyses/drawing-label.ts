/**
 * Texte d'un dessin d'analyse (ANALYSES-DESSIN, B-AD2) — aide pure. **Même règle** que `cleanLabel` de l'écran des schémas
 * (`features/diagrams/model-ops.ts`), que le noyau ne peut pas importer : caractères de contrôle, sauts de ligne et séparateurs
 * Unicode en espaces ; espaces réunies ; texte rogné ; au plus `DIAGRAM_LIMITS.labelChars` unités, coupé **entre deux signes**.
 * **Seul écart, nommé** : quand le texte est raccourci, il finit par « … » (qui prend la place du dernier signe, pour rester dans
 * la borne du modèle) ; l'écran dit alors « texte complet dans le tableau ». Jamais en silence ; les données ne changent pas.
 * L'égalité avec `cleanLabel` est gardée par `tests/unit-web/analyses-dessin-2-parite.test.ts`.
 */
import { DIAGRAM_LIMITS } from '../diagrams/model';

const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g;
export const DRAWING_ELLIPSIS = '…';

/** Coupe `flat` à `limit` unités au plus, entre deux signes (un caractère hors du plan de base n'est jamais coupé). */
function cutAt(flat: string, limit: number): string {
  let cut = Math.min(flat.length, limit);
  if (cut < flat.length && /[\uD800-\uDBFF]/.test(flat.charAt(cut - 1))) cut -= 1;
  return flat.slice(0, cut).trim();
}

/** Vrai si le texte sera raccourci dans le dessin. */
export function drawingLabelShortened(text: string): boolean {
  return flatten(text).length > DIAGRAM_LIMITS.labelChars;
}

function flatten(text: string): string {
  return text.replace(CONTROL, ' ').replace(/ {2,}/g, ' ').trim();
}

/** Texte prêt pour un nœud du dessin (libellé admis par `checkDiagram`). */
export function drawingLabel(text: string): string {
  const flat = flatten(text);
  if (flat.length <= DIAGRAM_LIMITS.labelChars) return flat;
  return cutAt(flat, DIAGRAM_LIMITS.labelChars - DRAWING_ELLIPSIS.length) + DRAWING_ELLIPSIS;
}
