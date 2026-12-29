/** Couleurs de l'écran, telles qu'un export les reçoit (D-1168). */
import { COLOR_WORDS_MAX, type ExportColors } from '../../../core/contracts/api/export-looks';
import type { ReadyColor } from '../../../core/domain/color-rules';
import type { LabelColorKey } from '../../../core/domain/labels';

/** `shown` : éléments du fichier ; absent : tous. `undefined` : aucun d'eux n'a de couleur. */
export function exportColors(colors: { legend: readonly ReadyColor[]; byId: ReadonlyMap<string, LabelColorKey> } | undefined, shown?: readonly string[]): ExportColors | undefined {
  if (!colors || colors.legend.length === 0) return undefined;
  const kept = shown && new Set(shown);
  const ids = new Map<LabelColorKey, string[]>();
  for (const [id, color] of colors.byId) {
    if (kept && !kept.has(id)) continue;
    const at = ids.get(color);
    if (at) at.push(id);
    else ids.set(color, [id]);
  }
  if (ids.size === 0) return undefined;
  const words = (text: string) => (text.length > COLOR_WORDS_MAX ? `${text.slice(0, COLOR_WORDS_MAX - 1)}…` : text);
  return { legend: colors.legend.map((l) => ({ color: l.color, words: words(l.words) })), ids: [...ids].map(([color, list]) => ({ color, ids: list })) };
}
