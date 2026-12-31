/** Reprendre dans le projet les changements choisis d'une variante (D-1050, UC-16) : tous ou aucun, dans un seul lot, et annulables d'un geste. */
import type { Item } from '../../../../core/contracts/entities';
import { halvesOf, sameHalves } from '../../../../core/domain/day-halves';
import type { VariantChange } from '../../../../core/whatif/variant';
import { createLink, deleteLink, revertGesture, updateLink, writeDates, type Atomic, type GanttCall, type GanttUndo, type Outcome } from '../gantt/gantt-write';

export type Adopted = { ok: true; undos: GanttUndo[] } | { ok: false; why: string };

class Stopped extends Error {}
const text = (e: unknown): string => (e instanceof Error || typeof (e as { message?: unknown } | null)?.message === 'string' ? (e as { message: string }).message : 'échec inattendu.');
const or = <T>(ref: string, r: Outcome<T>): T => {
  if (r.ok) return r.value;
  throw new Stopped(`${ref} : ${r.why}`);
};

export async function adoptChanges(atomic: Atomic<GanttCall>, projectId: string, changes: readonly VariantChange[], refOf: (id: string) => string): Promise<Adopted> {
  try {
    const undos = await atomic(async (call) => {
      const done: GanttUndo[] = [];
      // Les dépendances d'abord retirées ou changées, puis ajoutées : une boucle qui n'existe ni avant ni après ne bloque pas.
      const order: Record<VariantChange['kind'], number> = { 'link-removed': 0, 'link-changed': 1, 'link-added': 2, dates: 3 };
      for (const c of [...changes].sort((a, b) => order[a.kind] - order[b.kind])) {
        if (c.kind === 'dates') {
          const item: Item = await call('items.get', { id: c.itemId });
          const ref = refOf(c.itemId);
          const other = (c.halves && !sameHalves(halvesOf(item), c.halves.before)) || Object.entries(c.now).some(([k, v]) => (typeof item.fields[k] === 'string' ? item.fields[k] : null) !== v);
          if (other) throw new Stopped(`${ref} : ses dates viennent d’être changées dans le projet. Relisez la comparaison.`);
          done.push(or(ref, await writeDates(call, item, c.fields, c.now, undefined, c.halves)));
          continue;
        }
        const pair = `${refOf(c.pred)} → ${refOf(c.succ)}`;
        if (c.kind === 'link-removed') done.push({ ...or(pair, await deleteLink(call, { projectId, linkId: c.linkId, pred: c.pred, succ: c.succ, timing: c.from })), linkId: c.linkId });
        else if (c.kind === 'link-changed') done.push(or(pair, await updateLink(call, { projectId, linkId: c.linkId, before: c.from, after: c.to })));
        else done.push(or(pair, await createLink(call, { projectId, pred: c.pred, succ: c.succ, existing: [], timing: c.to })));
      }
      return done;
    });
    return { ok: true, undos };
  } catch (e) {
    return { ok: false, why: text(e) };
  }
}

/** Remet le projet comme avant la reprise, en entier ou pas du tout. `relinked` : un lien remis a un nouvel identifiant. */
export async function undoAdopted(atomic: Atomic<GanttCall>, undos: readonly GanttUndo[], refOf: (id: string) => string): Promise<{ ok: true; relinked: Map<string, string> } | { ok: false; why: string }> {
  const relinked = new Map<string, string>();
  try {
    await atomic(async (call) => {
      for (const u of [...undos].reverse()) {
        const r = await revertGesture(call, u);
        if (r.ok && r.relinked) relinked.set(r.relinked.from, r.relinked.to);
        if (!r.ok) throw new Stopped(`${'itemId' in u ? `${refOf(u.itemId)} : ` : ''}${r.why}`);
      }
    });
    return { ok: true, relinked };
  } catch (e) {
    return { ok: false, why: text(e) };
  }
}
