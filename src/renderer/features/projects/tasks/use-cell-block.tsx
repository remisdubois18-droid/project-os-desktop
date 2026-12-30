/**
 * Bloc de cases d'une liste (D-1000 à D-1002, UC-16) : le choisir à la souris ou au clavier, le copier, y coller un tableau d'un tableur,
 * recopier sa première ligne vers le bas. Les règles sont dans `cell-block.ts` et `block-edit.ts`.
 */
import { useEffect, useMemo, useRef, useState, type ClipboardEvent, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { BLOCK_ROWS_MAX, BLOCK_TEXT_MAX, isTable, readTable, spread, writeTable } from '../../../../core/domain/cell-block';
import { call, toApiError } from '../../../api/client';
import { usePeople } from '../../../components/people-context';
import { plural } from '../../../components/text';
import { useToast } from '../../../components/toast';
import { Button, Modal } from '../../../components/ui';
import { fillsColumn, planBlock, type BlockCell, type BlockPlan, type BlockProblem } from './block-edit';
import type { TaskGestures } from './use-task-gestures';

export interface BlockListRow {
  /** Clé de la ligne à l'écran : un élément peut être dans deux groupes. */
  key: string;
  item: Item;
}

export interface CellBlockOptions {
  def: MethodDefinition;
  /** Lignes des groupes ouverts, dans l'ordre ; les `drawn` premières sont dessinées. */
  rows: readonly BlockListRow[];
  drawn: number;
  columns: readonly string[];
  labelOf(column: string): string;
  textOf(item: Item, column: string): string;
  /** Tous les éléments du projet. */
  items: readonly Item[];
  canWrite(item: Item): boolean;
  gestures: TaskGestures;
  /** Ferme la case ouverte : un tableau collé remplace sa valeur. */
  closeEditor(): void;
}

/** Part d'une ligne qui est dans le bloc : colonnes de `from` à `to`, premier et dernier rang. */
export interface RowBlock {
  from: number;
  to: number;
  first: boolean;
  last: boolean;
}

interface Place {
  row: number;
  col: number;
}
/** Bloc gardé par ses lignes et ses colonnes : une liste retriée ne le fait pas glisser sur d'autres. */
interface Chosen {
  rows: readonly string[];
  cols: readonly string[];
  /** Coin de départ et coin qui bouge, dans le bloc. */
  anchor: Place;
  head: Place;
}

const ARROWS: Readonly<Record<string, readonly [number, number]>> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
const clamp = (n: number, max: number) => Math.max(0, Math.min(max, n));
/** Suite sans trou de `keys` dans `all` : rang de la première, ou -1. */
const runAt = (all: ReadonlyMap<string, number>, keys: readonly string[]): number => {
  const at = all.get(keys[0]!) ?? -1;
  return at >= 0 && keys.every((k, i) => all.get(k) === at + i) ? at : -1;
};
const rank = (keys: readonly string[]): Map<string, number> => new Map(keys.map((k, i) => [k, i]));
/** Champ de saisie, bouton ou case à cocher qui garde ses propres gestes. */
const typing = (el: HTMLElement) => el.closest('input, select, textarea, [contenteditable="true"]') !== null;

export function useCellBlock(o: CellBlockOptions) {
  const toast = useToast();
  const people = usePeople();
  const frame = useRef<HTMLDivElement>(null);
  const [chosen, setChosen] = useState<Chosen | null>(null);
  const [dragging, setDragging] = useState(false);
  const [asked, setAsked] = useState<{ plan: BlockPlan; lost: string } | null>(null);
  /** Case où la souris s'est enfoncée. */
  const start = useRef<Place | null>(null);
  const quiet = useRef(false);
  /** Vrai dès que la souris a quitté sa case, avant même que l'écran soit redessiné. */
  const moved = useRef(false);

  const rowRank = useMemo(() => rank(o.rows.map((r) => r.key)), [o.rows]);
  const colRank = useMemo(() => rank(o.columns), [o.columns]);
  const top = chosen ? runAt(rowRank, chosen.rows) : -1;
  const left = chosen ? runAt(colRank, chosen.cols) : -1;
  const block = chosen && top >= 0 && left >= 0 ? { ...chosen, top, left, bottom: top + chosen.rows.length - 1, right: left + chosen.cols.length - 1 } : null;
  const size = block ? chosen!.rows.length * chosen!.cols.length : 0;

  // Tri, filtre ou groupe ont séparé ses lignes : le bloc est abandonné, il ne revient pas avec elles.
  const lostBlock = chosen !== null && block === null;
  useEffect(() => {
    if (lostBlock) setChosen(null);
  }, [lostBlock]);

  const extend = (anchor: Place, head: Place) => {
    const [t, b] = [Math.min(anchor.row, head.row), Math.max(anchor.row, head.row)];
    const [l, r] = [Math.min(anchor.col, head.col), Math.max(anchor.col, head.col)];
    setChosen({
      rows: o.rows.slice(t, b + 1).map((x) => x.key),
      cols: o.columns.slice(l, r + 1),
      anchor: { row: anchor.row - t, col: anchor.col - l },
      head: { row: head.row - t, col: head.col - l },
    });
  };
  const cornerOf = (which: 'anchor' | 'head'): Place => ({ row: block!.top + block![which].row, col: block!.left + block![which].col });
  const placeOf = (el: Element | null): Place | null => {
    const td = el?.closest<HTMLTableCellElement>('td');
    const row = rowRank.get(td?.closest('tr')?.dataset.row ?? '');
    return td && row !== undefined && td.cellIndex < o.columns.length ? { row, col: td.cellIndex } : null;
  };
  const tdAt = (p: Place): HTMLTableCellElement | null => {
    const key = o.rows[p.row]?.key;
    return [...(frame.current?.querySelectorAll<HTMLTableRowElement>('tr[data-row]') ?? [])].find((tr) => tr.dataset.row === key)?.cells[p.col] ?? null;
  };
  /** Le clavier part du coin de départ ; une case sans bouton le laisse au cadre de la liste. */
  const focusOn = (p: Place) => (tdAt(p)?.querySelector<HTMLElement>('button.list-cell, button.link-button') ?? frame.current)?.focus({ preventScroll: true });

  /** Le bloc vaut-il pour ce geste ? Pas quand le clavier est sur une case ailleurs dans la liste. */
  const holds = (el: Element | null): boolean => {
    const at = placeOf(el);
    return block !== null && (!at || (at.row >= block.top && at.row <= block.bottom && at.col >= block.left && at.col <= block.right));
  };

  // Le bouton peut être relâché hors de la liste.
  const release = useRef<() => void>(() => undefined);
  release.current = () => {
    const from = start.current;
    start.current = null;
    // Le clic qui suit n'ouvre pas la case ; relâché ailleurs, il n'y en a pas, et le suivant compte.
    if (moved.current) quiet.current = true;
    if (quiet.current) setTimeout(() => (quiet.current = false), 0);
    if (!moved.current) return;
    moved.current = false;
    setDragging(false);
    if (from) focusOn(from);
  };
  useEffect(() => {
    const up = () => release.current();
    window.addEventListener('mouseup', up);
    return () => window.removeEventListener('mouseup', up);
  }, []);

  const onMouseDown = (e: MouseEvent) => {
    const el = e.target as HTMLElement;
    const place = placeOf(el);
    if (e.button !== 0 || !place) return;
    if (typing(el) || el.closest('.list-cell-editor, [role="checkbox"]')) return setChosen(null);
    if (e.shiftKey) {
      e.preventDefault();
      const from = holds(document.activeElement) ? cornerOf('anchor') : (placeOf(document.activeElement) ?? place);
      extend(from, place);
      quiet.current = true;
      focusOn(from);
      return;
    }
    start.current = place;
    setChosen(null);
  };
  const onMouseOver = (e: MouseEvent) => {
    const from = start.current;
    if (!from || e.buttons !== 1) return;
    const place = placeOf(e.target as Element);
    if (!place || (!moved.current && place.row === from.row && place.col === from.col)) return;
    document.getSelection()?.removeAllRanges();
    moved.current = true;
    setDragging(true);
    extend(from, place);
  };
  const onClickCapture = (e: MouseEvent) => {
    if (!quiet.current) return;
    quiet.current = false;
    e.preventDefault();
    e.stopPropagation();
  };

  const cellsOf = (rows: number, cols: number, from: Place, text: (r: number, c: number) => string | undefined): BlockCell[] =>
    o.rows.slice(from.row, from.row + rows).flatMap(({ item }, r) =>
      o.columns.slice(from.col, from.col + cols).flatMap((column, c) => {
        const value = text(r, c);
        return value === undefined ? [] : [{ item, column, text: value }];
      }),
    );
  const plan = (cells: readonly BlockCell[]) => planBlock({ def: o.def, items: o.items, people, textOf: o.textOf, canWrite: o.canWrite }, cells);
  const write = (p: BlockPlan) => void o.gestures.cells(p.rows, p.cells);
  /** Tout se lit : écrit tout de suite, « Annuler » suffit. Sinon la personne voit d'abord ce qui ne sera pas pris. */
  const propose = (p: BlockPlan, lost = '') => {
    if (p.problems.length > 0 || lost) setAsked({ plan: p, lost });
    else if (p.cells === 0) toast.info('Ces cases ont déjà ces valeurs.');
    else write(p);
  };

  const copy = () => {
    if (!block) return;
    const cells = o.rows.slice(block.top, block.bottom + 1).map(({ item }) => o.columns.slice(block.left, block.right + 1).map((c) => o.textOf(item, c)));
    if (size === 1 && cells[0]?.[0] === '') return void toast.info('Cette case est vide.');
    const text = writeTable(cells);
    if (text.length > BLOCK_TEXT_MAX) return void toast.error('Rien n’a été copié', ['Ce bloc est trop grand. Choisissez moins de lignes.']);
    call('shell.copyText', { text }).then(
      () => toast.success(`${plural(size, 'case copiée', 'cases copiées')}.`),
      (e: unknown) => toast.error('Rien n’a été copié', [toApiError(e).message]),
    );
  };
  const paste = (text: string, from: Place, area: { rows: number; cols: number }) => {
    if (text.length > BLOCK_TEXT_MAX) return void toast.error('Rien n’a été collé', ['Ce tableau est trop grand. Collez-le en plusieurs fois.']);
    const s = spread(readTable(text), area, { rows: o.rows.length - from.row, cols: o.columns.length - from.col });
    if (s.rows > BLOCK_ROWS_MAX) return void toast.error('Rien n’a été collé', [`${BLOCK_ROWS_MAX} lignes au plus à la fois. Collez ce tableau en plusieurs fois.`]);
    extend(from, { row: from.row + s.rows - 1, col: from.col + s.cols - 1 });
    const lost = [s.lostRows > 0 ? plural(s.lostRows, 'ligne collée', 'lignes collées') : '', s.lostCols > 0 ? plural(s.lostCols, 'colonne collée', 'colonnes collées') : ''].filter(Boolean).join(' et ');
    propose(plan(cellsOf(s.rows, s.cols, from, s.at)), lost);
  };
  const fillDown = () => {
    if (!block || block.bottom === block.top) return;
    if (block.bottom - block.top > BLOCK_ROWS_MAX) return void toast.error('Rien n’a été recopié', [`${BLOCK_ROWS_MAX} lignes au plus à la fois.`]);
    const source = o.rows[block.top]!.item;
    const cells = cellsOf(block.bottom - block.top, block.right - block.left + 1, { row: block.top + 1, col: block.left }, () => '');
    const useful = cells.filter((c) => fillsColumn(o.def, c.column));
    if (useful.length === 0) return void toast.info('Ces colonnes ne se changent pas depuis la liste.');
    propose(plan(useful.map((c) => ({ ...c, text: o.textOf(source, c.column), source }))));
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const el = e.target as HTMLElement;
    if (typing(el) || e.altKey) return;
    const step = ARROWS[e.key];
    const command = e.ctrlKey || e.metaKey;
    const mine = holds(el);
    if (step && e.shiftKey && !command) {
      const from = mine ? cornerOf('anchor') : placeOf(el);
      if (!from) return;
      e.preventDefault();
      const head = mine ? cornerOf('head') : from;
      const next = { row: clamp(head.row + step[0], o.drawn - 1), col: clamp(head.col + step[1], o.columns.length - 1) };
      extend(from, next);
      tdAt(next)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    } else if (block && e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setChosen(null);
    } else if (mine && command && !e.shiftKey && e.key.toLowerCase() === 'c') {
      e.preventDefault();
      copy();
    } else if (mine && command && !e.shiftKey && e.key.toLowerCase() === 'd') {
      e.preventDefault();
      fillDown();
    } else if (block && (step || e.key === 'Enter' || e.key === ' ') && el.closest('table')) setChosen(null);
  };
  const onPaste = (e: ClipboardEvent) => {
    const el = e.target as HTMLElement;
    const editor = el.closest('.list-cell-editor');
    // Une ligne qu'on ajoute, ou un nom qu'on saisit : le texte va dans son champ.
    if (typing(el) && !editor) return;
    const text = e.clipboardData.getData('text/plain');
    if (text === '') return;
    // Une valeur seule se colle dans la case ouverte ; une liste ou une date, qui ne prennent pas de texte, la reçoivent comme une case choisie.
    const takesText = el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && ['text', 'url', 'number', 'search'].includes(el.type));
    if (editor && takesText && !isTable(text)) return;
    const area = !editor && holds(el) ? block : null;
    const from = area ? { row: area.top, col: area.left } : placeOf(el);
    if (!from) return;
    e.preventDefault();
    if (editor) o.closeEditor();
    paste(text, from, area ? { rows: area.bottom - area.top + 1, cols: area.right - area.left + 1 } : { rows: 1, cols: 1 });
  };

  const rowBlock = (key: string): RowBlock | null => {
    const at = block ? (rowRank.get(key) ?? -1) : -1;
    return block && at >= block.top && at <= block.bottom ? { from: block.left, to: block.right, first: at === block.top, last: at === block.bottom } : null;
  };
  const writable = block !== null && o.rows.slice(block.top, block.bottom + 1).some((r) => o.canWrite(r.item));
  const close = () => setAsked(null);
  const bar: ReactNode = (
    <>
      {/* Toujours là : une zone qui apparaît déjà remplie n'est pas lue. */}
      <span className="sr-only" role="status">
        {block && !dragging && size > 1 ? `${plural(size, 'case choisie', 'cases choisies')}, de ${o.rows[block.top]!.item.ref} à ${o.rows[block.bottom]!.item.ref}` : ''}
      </span>
      {block && !dragging && size > 1 && (
        <div className="list-block-bar" role="region" aria-label="Cases choisies" data-testid="list-block">
          <strong>{plural(size, 'case choisie', 'cases choisies')}</strong>
          <Button size="sm" onClick={copy}>
            Copier
          </Button>
          {block.bottom > block.top && writable && (
            <Button size="sm" onClick={fillDown} title="La première ligne remplit les autres (Ctrl + D)">
              Recopier vers le bas
            </Button>
          )}
          {writable && <span className="muted small">Ctrl + V colle un tableau copié d’Excel.</span>}
          <Button size="sm" variant="ghost" onClick={() => setChosen(null)}>
            Ne plus choisir
          </Button>
        </div>
      )}
    </>
  );
  return {
    rowBlock,
    dragging,
    bar,
    /** À poser hors du cadre : ses touches ne sont pas celles de la liste. */
    dialog: asked && <AskPaste {...asked} labelOf={o.labelOf} onClose={close} onWrite={() => (close(), write(asked.plan))} />,
    /** À poser sur le cadre qui contient le tableau et la barre. */
    frame: { ref: frame, tabIndex: -1, onMouseDown, onMouseOver, onClickCapture, onKeyDown, onPaste },
  };
}

const SHOWN = 8;

/** Ce qui ne sera pas pris, avant d'écrire le reste. */
function AskPaste({ plan, lost, labelOf, onClose, onWrite }: { plan: BlockPlan; lost: string; labelOf: (column: string) => string; onClose: () => void; onWrite: () => void }) {
  const { cells } = plan;
  const emptied = plan.problems.filter((p) => p.emptied);
  const kept = plan.problems.filter((p) => !p.emptied);
  return (
    <Modal
      title={cells === 0 ? 'Rien ne peut être changé' : kept.length > 0 || lost ? 'Une partie ne peut pas être prise' : 'Des cases perdront leur choix'}
      onClose={onClose}
      footer={
        cells > 0 ? (
          <>
            <Button onClick={onClose}>Annuler</Button>
            <Button variant="primary" onClick={onWrite}>
              Changer {plural(cells, 'case', 'cases')}
            </Button>
          </>
        ) : (
          <Button variant="primary" onClick={onClose}>
            Fermer
          </Button>
        )
      }
    >
      {lost && <p>Sans place dans la liste : {lost}. Aucune ligne n’est créée.</p>}
      <Cells list={kept} labelOf={labelOf} title={`${plural(kept.length, 'case restera comme elle est', 'cases resteront comme elles sont')} :`} />
      <Cells list={emptied} labelOf={labelOf} title={`${plural(emptied.length, 'case perdra son choix', 'cases perdront leur choix')} :`} />
    </Modal>
  );
}

function Cells({ list, title, labelOf }: { list: readonly BlockProblem[]; title: string; labelOf: (column: string) => string }) {
  if (list.length === 0) return null;
  return (
    <>
      <p>{title}</p>
      <ul>
        {list.slice(0, SHOWN).map((p, i) => (
          <li key={i}>
            {p.ref}, {labelOf(p.column)} : {p.why}.
          </li>
        ))}
        {list.length > SHOWN && <li>et {plural(list.length - SHOWN, 'autre', 'autres')}.</li>}
      </ul>
    </>
  );
}
