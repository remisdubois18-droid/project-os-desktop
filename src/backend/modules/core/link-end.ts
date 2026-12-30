/** Extrémité d'un lien vers un élément absent d'ici (`link_ends`). */
import type { LinkEnd } from '../../../core/contracts/entities';
import type { StateCategory } from '../../../core/contracts/method';

export interface LinkEndRow {
  item_id: string;
  project_id: string;
  ref: string | null;
  title: string | null;
  state_label: string | null;
  category: string | null;
  deleted: number | null;
  computed_at: string | null;
}

/** La charge est rendue telle que gardée ; une valeur absente se replie plutôt que de mentir. */
export const toLinkEnd = (r: LinkEndRow): LinkEnd => ({
  itemId: r.item_id,
  projectId: r.project_id,
  ref: r.ref ?? '',
  title: r.title ?? '',
  stateLabel: r.state_label,
  category: (r.category ?? null) as StateCategory | null,
  deleted: r.deleted === 1,
  computedAt: r.computed_at ?? '',
});
