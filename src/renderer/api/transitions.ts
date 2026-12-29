/** Statuts possibles des lignes d'un tableau : les demandes d'un même affichage partent en une seule lecture (VIT-07, audit du 29/12/2026). */
import { TRANSITIONS_MAX, type TransitionOption } from '../../core/contracts/entities';
import { call } from './client';

interface Group {
  ids: string[];
  rows: Promise<ReadonlyMap<string, TransitionOption[]>>;
}
/** Lot qui se remplit encore ; il part dès que l'affichage en cours a fini de demander. */
let filling: Group | null = null;

function newGroup(): Group {
  const ids: string[] = [];
  const group: Group = { ids, rows: Promise.resolve().then(() => read(group)) };
  return group;
}

async function read(group: Group): Promise<ReadonlyMap<string, TransitionOption[]>> {
  if (filling === group) filling = null;
  if (group.ids.length === 1) return new Map();
  return new Map((await call('items.listTransitions', { ids: group.ids })).map((r) => [r.id, r.options]));
}

/** Une ligne seule, ou absente de la réponse, se lit par la lecture simple : elle dit alors son propre refus. */
export async function transitionsOf(id: string): Promise<TransitionOption[]> {
  if (filling === null || filling.ids.length >= TRANSITIONS_MAX) filling = newGroup();
  const group = filling;
  group.ids.push(id);
  return (await group.rows).get(id) ?? call('items.availableTransitions', { id });
}
