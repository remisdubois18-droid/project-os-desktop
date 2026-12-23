/**
 * Une colonne dépliée du tableau Kanban (RCI-10, extraite de `KanbanView.tsx`) : en-tête, ajout en tête, cartes, ajout en bas. Elle ne
 * décide de rien : les règles, les menus et les gestes lui viennent du tableau. Les cartes s'affichent par tranches (RCI-11), et une
 * carte n'est redessinée que si ce qu'elle montre a changé.
 */
import { memo, type DragEvent, type HTMLAttributes, type KeyboardEvent } from 'react';
import type { Item, ModuleCell } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import type { ColumnMenuKey } from '../../../../core/domain/board-menu';
import type { LabelRecord } from '../../../../core/domain/labels';
import { MoreButton } from '../../../components/slices';
import { sameProps } from '../../../components/stable-callbacks';
import { INTAKE_ALREADY } from './kanban-archive-messages';
import { headerName } from './kanban-arrange-messages';
import { columnPosition } from './kanban-columns-messages';
import type { ShownColumn } from './kanban-scope';
import { KanbanCard } from './KanbanCard';
import { KanbanColumnHeader } from './KanbanColumnHeader';
import { KanbanColumnMenu } from './KanbanColumnMenu';
import { KanbanColumnTitle } from './KanbanColumnTitle';
import { KanbanQuickAdd, type KanbanQuickAddProps } from './KanbanQuickAdd';
import type { BoardMenus } from './use-board-menus';
import type { CardCount } from './use-card-counts';

/** Gestes d'une carte, les mêmes pour toutes : l'objet ne change pas d'un rendu à l'autre (`useStableCallbacks`). */
export type CardGestures = {
  open: (item: Item) => void;
  dragStart: (e: DragEvent<HTMLElement>, item: Item) => void;
  dragEnd: () => void;
  key: (e: KeyboardEvent<HTMLElement>, item: Item) => void;
  labels: (item: Item) => void;
  archive: (item: Item, columnKey: string) => void;
  assign: (item: Item, name: string | null) => void;
  choose: (item: Item) => void;
  done: (item: Item, next: boolean) => void;
  doneFocus: (item: Item) => void;
  doneBlur: (item: Item, toOther: boolean) => void;
};

/** Ce qu'une carte montre, hors de l'élément lui-même. */
export interface CardFacts {
  overdue: boolean;
  blocked: { label: string; days: number | null } | undefined;
  datePassed: boolean;
  labels: readonly LabelRecord[];
  counts: CardCount;
  /** Case « Terminé » : absente pour un type à étapes ; `box: null`, lecture seule. */
  done: { isDone: boolean; doneAt: string | null; box: { busy: boolean; error: string | null } | null } | undefined;
  /** Écriture d'archivage en cours. */
  archiving: boolean;
  /** Choisie dans le mode « Choisir des cartes » ; `undefined` hors du mode. */
  chosen: boolean | undefined;
}

/** Ce que toutes les cartes du tableau partagent. */
export interface CardCommon {
  def: MethodDefinition;
  stateLabels: Readonly<Record<string, string>>;
  readOnly: boolean;
  canLabel: boolean;
  canArchive: boolean;
  today: string;
}

interface CardSlotProps extends CardFacts, CardCommon {
  item: Item;
  columnKey: string;
  dragging: boolean;
  dropSpot: 'before' | 'after' | undefined;
  /** Valeurs calculées par un module pour cette carte. */
  cells: Readonly<Record<string, ModuleCell | undefined>>;
  on: CardGestures;
}

const CardSlot = memo(function CardSlot({ item, columnKey, cells, on, done, canLabel, canArchive, archiving, chosen, ...facts }: CardSlotProps) {
  const computed = Object.fromEntries(Object.entries(cells).map(([key, cell]) => [key, cell ? { [item.id]: cell } : {}]));
  const box = done?.box && {
    ...done.box,
    onChange: (next: boolean) => on.done(item, next),
    onFocus: () => on.doneFocus(item),
    onBlur: (toOther: boolean) => on.doneBlur(item, toOther),
  };
  return (
    <KanbanCard
      {...facts}
      item={item}
      computedKeys={Object.keys(cells)}
      computed={computed}
      onOpen={() => on.open(item)}
      onDragStart={(e) => on.dragStart(e, item)}
      onDragEnd={on.dragEnd}
      onKeyDown={(e) => on.key(e, item)}
      onLabels={canLabel ? () => on.labels(item) : undefined}
      onAssign={facts.readOnly ? undefined : (name) => on.assign(item, name)}
      done={done && { ...done, box: box ?? null }}
      archive={canArchive ? { busy: archiving, onArchive: () => on.archive(item, columnKey) } : undefined}
      choice={chosen === undefined ? undefined : { checked: chosen, onChange: () => on.choose(item) }}
    />
  );
}, sameProps<CardSlotProps>);

export interface KanbanColumnProps {
  projectId: string;
  col: ShownColumn;
  index: number;
  columnCount: number;
  /** Cartes affichées ; `pinned` : une carte plus loin dans la colonne, montrée quand même parce qu'elle reçoit le focus. */
  limit: number;
  pinned: string | null;
  onMore: () => void;
  common: CardCommon;
  factsOf: (item: Item) => CardFacts;
  cellsOf: (item: Item) => CardSlotProps['cells'];
  on: CardGestures;
  dragging: string | null;
  /** La colonne est survolée par une carte ; `lineAt` : place du trait d'insertion parmi les autres cartes de la colonne. */
  over: boolean;
  lineAt: number | null;
  /** Glisser de la colonne elle-même. */
  moving: { dragging: boolean; spot: 'before' | 'after' | undefined };
  dropZone: Pick<HTMLAttributes<HTMLElement>, 'onDragOver' | 'onDragLeave' | 'onDrop'>;
  /** Prise de glisser et clavier de l'en-tête ; absente quand la colonne ne se range pas. */
  grip: (HTMLAttributes<HTMLElement> & { draggable?: boolean }) | null;
  done: number;
  canArrange: boolean;
  menuKeys: ColumnMenuKey[];
  isIntake: boolean;
  /** Colonne d'un statut qui bloque : son nom en rouge. */
  blocking: boolean;
  onEntry: (key: ColumnMenuKey) => void;
  menus: BoardMenus;
  quickAdd: Omit<KanbanQuickAddProps, 'readOnly'>;
  rankAtTop: () => string | null;
  /** Ajout en bas : `false` dans une colonne où rien ne se crée. */
  canAdd: boolean;
}

export function KanbanColumn({ projectId, col, index, columnCount, limit, pinned, onMore, common, factsOf, cellsOf, on, dragging, over, lineAt, moving, dropZone, grip, done, canArrange, menuKeys, isIntake, blocking, onEntry, menus, quickAdd, rankAtTop, canAdd }: KanbanColumnProps) {
  // Rang de chaque carte parmi les autres (carte glissée exclue) : celui du trait d'insertion.
  const others = new Map(col.shown.filter((c) => c.id !== dragging).map((c, rank) => [c.id, rank]));
  const lastDrawn = col.shown.slice(0, limit).findLast((c) => c.id !== dragging)?.id;
  const spotOf = (id: string): 'before' | 'after' | undefined => {
    const rank = others.get(id);
    if (lineAt === null || rank === undefined) return undefined;
    // Le trait est porté par la carte voisine, sans rien ajouter à la mise en page : avant elle, ou après la dernière dessinée.
    if (rank === lineAt) return 'before';
    return rank === lineAt - 1 && (rank === others.size - 1 || id === lastDrawn) ? 'after' : undefined;
  };
  const slot = (i: Item) => (
    <CardSlot key={i.id} item={i} columnKey={col.key} {...common} {...factsOf(i)} cells={cellsOf(i)} on={on} dragging={dragging === i.id} dropSpot={spotOf(i.id)} />
  );
  const far = pinned === null ? undefined : col.shown.slice(limit).find((c) => c.id === pinned);
  return (
    <section
      className={`kanban-col ${over ? 'drop-target' : ''}${col.category ? ` cat-${col.category}` : ''}${blocking ? ' is-blocking' : ''}${moving.dragging ? ' col-dragging' : ''}${moving.spot ? ` col-drop-${moving.spot}` : ''}`}
      aria-label={`Colonne ${col.label}`}
      aria-describedby={`kanban-position-${col.key}`}
      data-column-id={col.key}
      {...dropZone}
    >
      <span id={`kanban-position-${col.key}`} className="sr-only">
        {columnPosition(index + 1, columnCount)}
      </span>
      <KanbanColumnHeader
        label={col.label}
        count={col.shown.length}
        total={col.cards.length}
        done={done}
        limit={col.limit ?? null}
        provisional={col.provisional === true && canArrange}
        {...(grip ? { grip: { ...grip, role: 'group', tabIndex: 0, 'aria-label': headerName(col.label, index + 1, columnCount), 'aria-describedby': 'kanban-col-hint' } } : {})}
        {...(menuKeys.includes('rename')
          ? { title: <KanbanColumnTitle projectId={projectId} columnId={col.key} label={col.label} editing={menus.renaming === col.key} onStart={() => menus.startRename(col.key)} onDone={() => menus.endRename(col.key)} /> }
          : {})}
        {...(menuKeys.length > 0 ? { menu: <KanbanColumnMenu label={col.label} keys={menuKeys} onSelect={onEntry} disabled={isIntake ? { intake: INTAKE_ALREADY } : {}} /> } : {})}
      />
      {menus.topFor === col.key && <KanbanQuickAdd {...quickAdd} at="top" open onClose={() => menus.closeTop(col.key)} rankAtTop={rankAtTop} readOnly={common.readOnly} />}
      <ul className="kanban-cards">
        {/* Une seule liste : la carte lointaine garde sa place dans la page, et le focus, quand une tranche la rattrape. */}
        {[
          ...col.shown.slice(0, limit).map(slot),
          col.shown.length > limit && (
            <li key="suite" className="kanban-cards-more">
              <MoreButton what="cartes" rest={col.shown.length - limit} onMore={onMore} />
            </li>
          ),
          far && slot(far),
        ]}
      </ul>
      <KanbanQuickAdd {...quickAdd} readOnly={!canAdd} />
    </section>
  );
}
