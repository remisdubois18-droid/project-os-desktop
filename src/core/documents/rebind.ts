/**
 * Correspondances d'un modèle copié vers une autre méthode ou un autre type (D-672). Fonction pure : ce que la nouvelle méthode comprend
 * est repris, le reste est laissé à relier ; rien n'est deviné d'après un nom.
 */
import type { Binding, TemplateSlot } from '../contracts/api/documents';
import { keptBindings } from './auto-bindings';
import { validateBindings, type ValidationTarget } from './sources';

/** La correspondance tient-elle, seule, dans cette méthode ? Les colonnes du modèle qu'elle ne relie pas ne comptent pas ici. */
function holds(b: Binding, slot: TemplateSlot, target: ValidationTarget): boolean {
  const own = b.kind === 'list' ? { ...slot, columns: b.columns.map((c) => c.column) } : slot;
  return !validateBindings([b], [own], target).some((i) => i.severity === 'error');
}

export function reboundBindings(previous: readonly Binding[], slots: readonly TemplateSlot[], target: ValidationTarget): Binding[] {
  const out: Binding[] = [];
  for (const b of keptBindings(previous, slots)) {
    const slot = slots.find((s) => s.slot === b.slot)!;
    if (holds(b, slot, target)) out.push(b);
    else if (b.kind === 'list') {
      // Une colonne inconnue n'emporte pas les autres ; une liste dont le type d'élément n'existe pas n'est pas reprise.
      const columns = b.columns.filter((c) => holds({ ...b, columns: [c] }, slot, target));
      if (columns.length > 0) out.push({ ...b, columns });
    }
  }
  return out;
}
