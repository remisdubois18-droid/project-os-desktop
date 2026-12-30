/**
 * Liste à gauche d'une partie du Studio (types, statuts, vues, étapes) : un clic ouvre la fiche, on glisse un nom pour le ranger (Alt et une
 * flèche au clavier), on double-clique pour le renommer (D-910, D-913).
 */
import type { ReactNode } from 'react';
import { focusWhenReady } from '../../components/focus-when-ready';
import { InlineNameInput, RENAME_HINT, useInlineName } from '../../components/inline-name';
import { useRowSort } from '../../components/sort/use-sort-drag';

export function SideList<T extends { key: string; label: string }>({
  items,
  selected,
  onSelect,
  onOrder,
  onRename,
  what,
  idOf,
  before,
  after,
  empty = '(sans libellé)',
  className = '',
}: {
  items: readonly T[];
  selected: number;
  onSelect: (index: number) => void;
  onOrder: (items: T[]) => void;
  onRename: (index: number, label: string) => void;
  /** « du type », « de la vue » : dit dans le champ de saisie. */
  what: string;
  idOf?: (index: number) => string;
  before?: (item: T, index: number) => ReactNode;
  after?: (item: T) => ReactNode;
  empty?: string;
  className?: string;
}) {
  const names = useInlineName();
  const sort = useRowSort({ items, keyOf: (x, i) => `${x.key} ${i}`, labelOf: (x) => x.label || empty, onOrder: (next) => onOrder(next) });
  return (
    <>
      <ol className={`studio-side-list ${className}`} {...sort.listProps}>
        {items.map((x, i) => {
          const handle = sort.handle(i);
          const open = names.openers(x.key);
          return (
            <li key={`${x.key}-${i}`} {...sort.rowProps(i)}>
              {names.editing === x.key ? (
                <InlineNameInput
                  value={x.label}
                  label={`Nouveau nom ${what} « ${x.label} »`}
                  onRename={(label) => onRename(i, label)}
                  onDone={(keyboard) => {
                    names.stop();
                    if (keyboard) focusWhenReady(() => document.querySelector<HTMLElement>(`[data-sort-grip="${CSS.escape(handle['data-sort-grip'])}"]`));
                  }}
                />
              ) : (
                <button
                  type="button"
                  {...(idOf ? { id: idOf(i) } : {})}
                  className={i === selected ? 'studio-side-item active' : 'studio-side-item'}
                  aria-current={i === selected ? 'true' : undefined}
                  title={`${RENAME_HINT} ; glisser pour ranger`}
                  {...handle}
                  onDoubleClick={open.onDoubleClick}
                  onKeyDown={(e) => {
                    open.onKeyDown(e);
                    handle.onKeyDown(e);
                  }}
                  onClick={sort.unlessDragged(() => onSelect(i))}
                >
                  {before?.(x, i)}
                  {x.label || empty}
                  {after?.(x)}
                </button>
              )}
            </li>
          );
        })}
      </ol>
      {sort.layer}
    </>
  );
}
