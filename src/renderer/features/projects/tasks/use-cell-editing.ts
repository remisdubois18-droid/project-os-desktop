/** Case ouverte dans une liste (D-561) et déplacement au clavier : communs à la liste d'un projet et à « Toutes les tâches ». */
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { afterLeaveGuards } from '../../../components/leave-guard';

/** Flèches entre les cases d'une ligne et entre les lignes ; un champ de saisie garde les siennes. */
export function moveInTable(e: KeyboardEvent<HTMLTableElement>): void {
  const from = e.target as HTMLElement;
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key) || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  const cell = from.closest('td');
  const row = cell?.closest('tr');
  if (from.tagName !== 'BUTTON' || !cell || !row) return;
  const target = (c: Element | undefined) => c?.querySelector<HTMLElement>('button.link-button, button.list-cell') ?? null;
  const cells = [...row.cells];
  const at = cells.indexOf(cell);
  let next: HTMLElement | null = null;
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    const step = e.key === 'ArrowRight' ? 1 : -1;
    for (let c = at + step; c >= 0 && c < cells.length && !next; c += step) next = target(cells[c]);
  } else {
    const rows = [...e.currentTarget.querySelectorAll<HTMLTableRowElement>('tr[data-item-ref]')];
    next = target(rows[rows.indexOf(row) + (e.key === 'ArrowDown' ? 1 : -1)]?.cells[at]);
  }
  if (!next) return;
  e.preventDefault();
  next.focus();
}

/** `rows` : ce que la liste montre ; après une relecture, le curseur revient à la case qui vient d'être changée. */
export function useCellEditing(rows: unknown): { editing: { row: string; column: string } | null; edit: (row: string, column: string) => void; done: (row: string, column: string, refocus: boolean) => void } {
  const [editing, setEditing] = useState<{ row: string; column: string } | null>(null);
  const backTo = useRef<{ cell: string; until: number } | null>(null);
  useEffect(() => {
    if (editing || !backTo.current) return;
    // La personne est peut-être déjà ailleurs quand l'écriture finit : le curseur ne lui est pas repris.
    const free = document.activeElement === null || document.activeElement === document.body;
    const { cell, until } = backTo.current;
    // Le nouveau statut a pu changer la ligne de groupe : même élément, même colonne, à sa nouvelle place, après la relecture.
    const cells = [...document.querySelectorAll<HTMLElement>('.view-list [data-cell]')];
    const place = cell.split(' ').slice(-2).join(' ');
    if (free) (cells.find((c) => c.dataset.cell === cell) ?? cells.find((c) => c.dataset.cell?.endsWith(` ${place}`)))?.focus();
    if (Date.now() > until) backTo.current = null;
  }, [editing, rows]);
  return {
    editing,
    // Une case dont la valeur a été refusée garde son texte : en ouvrir une autre demande d'abord.
    edit: (row, column) => (editing ? afterLeaveGuards(() => setEditing({ row, column })) : setEditing({ row, column })),
    done: (row, column, refocus) => {
      // Une autre case est peut-être déjà ouverte : seule celle qui finit se ferme.
      if (editing?.row !== row || editing.column !== column) return;
      backTo.current = refocus ? { cell: `${row} ${column}`, until: Date.now() + 2000 } : null;
      setEditing(null);
    },
  };
}
