/** Statuts possibles des lignes d'un tableau : les demandes d'un même affichage partent en une seule lecture (VIT-07, audit du 29/12/2026). */
import { TRANSITIONS_MAX, type TransitionOption } from '../../core/contracts/entities';
import { call } from './client';

type Asked = { id: string; ok: (options: TransitionOption[]) => void; no: (e: unknown) => void };
let asked: Asked[] = [];

const alone = ({ id, ok, no }: Asked) => void call('items.availableTransitions', { id }).then(ok, no);

function send(): void {
  const all = asked;
  asked = [];
  for (let i = 0; i < all.length; i += TRANSITIONS_MAX) {
    const group = all.slice(i, i + TRANSITIONS_MAX);
    if (group.length === 1) {
      alone(group[0]!);
      continue;
    }
    void call('items.listTransitions', { ids: group.map((a) => a.id) }).then(
      (rows) => {
        const found = new Map(rows.map((r) => [r.id, r.options]));
        for (const a of group) {
          const options = found.get(a.id);
          if (options) a.ok(options);
          else alone(a);
        }
      },
      (e: unknown) => group.forEach((a) => a.no(e)),
    );
  }
}

export function transitionsOf(id: string): Promise<TransitionOption[]> {
  return new Promise((ok, no) => {
    if (asked.length === 0) queueMicrotask(send);
    asked.push({ id, ok, no });
  });
}
