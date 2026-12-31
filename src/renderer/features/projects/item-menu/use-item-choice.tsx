/**
 * Cases d'un registre (D-1542) : choisir des lignes, puis les changer ensemble par la barre des listes (D-561), mêmes gestes, mêmes refus, un seul
 * « Annuler ». Un lot s'écrit dans un projet : dès la première case, celles des autres projets attendent.
 */
import { useRef, useState, type ReactNode } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import { itemWritable } from '../../../../core/domain/project-writable';
import { selectionAfter } from '../tasks/list-edit';
import { ListBulkBar } from '../tasks/ListBulkBar';
import { useTaskGestures } from '../tasks/use-task-gestures';
import type { ItemMenuOwner } from './ItemMenu';

const OTHER_PROJECT = 'Les lignes choisies ensemble sont d’un même projet.';

export interface ItemChoice {
  /** Barre des gestes, à poser avant le tableau. */
  bar: ReactNode;
  /** Pour le tableau. */
  table: { 'data-choice'?: ''; className?: string };
  /** Case de toutes ces lignes, pour le premier titre. */
  all: (ids: readonly string[]) => ReactNode;
  /** Case d'une ligne ; `ids` : lignes du même tableau, dans leur ordre, pour Maj et un clic. */
  one: (id: string, ids: readonly string[]) => ReactNode;
  chosen: (id: string) => boolean;
}

/** `shown` : lignes que les filtres gardent, même plus bas que les premières dessinées, comme dans les listes ; une ligne filtrée n'est pas changée. */
export function useItemChoice(owners: readonly ItemMenuOwner[], shown: readonly string[]): ItemChoice {
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const last = useRef<string | null>(null);
  /** Projets déjà touchés : leurs gestes restent annulables tant que l'écran est ouvert. */
  const [used, setUsed] = useState<readonly string[]>([]);

  const wanted = new Set(shown);
  const known = new Map<string, { item: Item; own: ItemMenuOwner }>();
  for (const own of owners) for (const item of own.items) if (wanted.has(item.id) && itemWritable(own.project, own.def, item.typeKey)) known.set(item.id, { item, own });
  const rows = shown.flatMap((id) => (picked.has(id) ? (known.get(id) ?? []) : []));
  const current = rows[0]?.own ?? null;
  const free = (id: string) => current === null || known.get(id)?.own === current;

  const choose = (next: ReadonlySet<string>) => {
    setPicked(next);
    const ids = [...new Set([...next].flatMap((id) => known.get(id)?.own.project.id ?? []))];
    setUsed((list) => (ids.every((id) => list.includes(id)) ? list : [...new Set([...list, ...ids])]));
  };
  const pick = (id: string, ids: readonly string[], on: boolean, range: boolean) => {
    const own = known.get(id)!.own;
    // Ce qui n'est plus montré ne revient pas choisi.
    choose(selectionAfter(new Set(rows.map((r) => r.item.id)), ids.filter((x) => known.get(x)?.own === own), id, on, last.current, range));
    last.current = id;
  };
  const clear = () => setPicked(new Set());

  return {
    bar: used.map((id) => {
      const own = owners.find((o) => o.project.id === id);
      return own && <OwnerBar key={id} own={own} items={own === current ? rows.map((r) => r.item) : []} onClear={clear} />;
    }),
    table: known.size === 0 ? {} : { 'data-choice': '', ...(rows.length > 0 ? { className: 'is-choosing' } : {}) },
    all: (ids) => {
      const mine = ids.filter((id) => known.has(id));
      const projects = new Set(mine.map((id) => known.get(id)!.own));
      if (mine.length === 0 || projects.size > 1 || !free(mine[0]!)) return null;
      const count = mine.filter((id) => picked.has(id)).length;
      return (
        <input
          type="checkbox"
          className="list-choose"
          aria-label="Choisir toutes les lignes"
          checked={count === mine.length}
          ref={(box) => {
            if (box) box.indeterminate = count > 0 && count < mine.length;
          }}
          onChange={(e) => {
            const next = new Set(rows.map((r) => r.item.id));
            for (const id of mine) if (e.target.checked) next.add(id); else next.delete(id);
            choose(next);
          }}
        />
      );
    },
    one: (id, ids) => {
      const row = known.get(id);
      if (!row) return null;
      const open = free(id);
      return <input type="checkbox" className="list-choose" aria-label={`Choisir ${row.item.ref}`} title={open ? undefined : OTHER_PROJECT} disabled={!open} checked={picked.has(id)} onChange={(e) => pick(id, ids, e.target.checked, (e.nativeEvent as unknown as MouseEvent).shiftKey === true)} />;
    },
    chosen: (id) => picked.has(id) && known.has(id),
  };
}

function OwnerBar({ own: { project, def, items: all }, items, onClear }: { own: ItemMenuOwner; items: readonly Item[]; onClear: () => void }) {
  const gestures = useTaskGestures(project.id, def);
  return (
    <>
      {items.length > 0 && <ListBulkBar def={def} items={items} all={all} labels={[]} gestures={gestures} canDelete={items.every((i) => itemWritable(project, def, i.typeKey, 'delete'))} onClear={onClear} />}
      {gestures.dialog}
    </>
  );
}
