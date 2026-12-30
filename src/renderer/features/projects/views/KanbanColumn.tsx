/**
 * Une colonne dépliée du tableau Kanban (RCI-10, extraite de `KanbanView.tsx`) : en-tête, ajout en tête, cartes, ajout en bas. Elle ne
 * décide de rien : les règles, les menus et les gestes lui viennent du tableau. Les cartes s'affichent par tranches (RCI-11), et une
 * carte n'est redessinée que si ce qu'elle montre a changé.
 */
import { memo, type DragEvent, type HTMLAttributes, type KeyboardEvent } from 'react';
import type { Item, ModuleCell } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import type { CardDetail } from '../../../../core/domain/board-display';
import type { ColumnMenuKey } from '../../../../core/domain/board-menu';
import type { LabelColorKey, LabelRecord } from '../../../../core/domain/labels';
import { MoreButton } from '../../../components/slices';
import { sameProps } from '../../../components/stable-callbacks';
import { INTAKE_ALREADY } from './kanban-archive-messages';
import { headerName } from './kanban-arrange-messages';
import { columnPosition } from './kanban-columns-messages';
import type { ShownColumn } from './kanban-scope';
import { KanbanCard } from './KanbanCard';
import type { CardCover } from './KanbanCardCover';
import type { CardMenuKey } from './KanbanCardMenu';
import { KanbanColumnHeader } from './KanbanColumnHeader';
import { KanbanColumnMenu } from './KanbanColumnMenu';
import { KanbanColumnNote, type ColumnLookNote } from './KanbanColumnNote';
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
  menu: (item: Item, key: CardMenuKey) => void;
  /** Ctrl + clic : choisir la carte. */
  pick: (item: Item) => void;
};

/** Gestes d'une carte : dans un projet partagé, ils dépendent aussi de son type (D-535). */
export type CardRights = Pick<CardCommon, 'readOnly' | 'canLabel' | 'canArchive' | 'menu'>;

/** Ce qu'une carte montre, hors de l'élément lui-même. */
export interface CardFacts extends Partial<CardRights> {
  overdue: boolean;
  blocked: { label: string; days: number | null } | undefined;
  datePassed: boolean;
  labels: readonly LabelRecord[];
  counts: CardCount;
  /** Case « Terminé » : absente pour un type à étapes ; `box: null`, lecture seule. */
  done: { isDone: boolean; doneAt: string | null; box: { busy: boolean; error: string | null } | null } | undefined;
  /** Écriture d'archivage en cours. */
  archiving: boolean;
  /** Couverture (D-552) : une couleur, ou une image jointe à la carte. */
  cover: CardCover | undefined;
  /** Jours passés dans le statut d'aujourd'hui, si la carte doit le dire. */
  since: number | undefined;
  /** Couleur donnée par une condition (D-1092). */
  color: LabelColorKey | undefined;
  /** Durée conseillée dépassée dans ce statut (D-632). */
  advised: number | undefined;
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
  /** Informations que les cartes ne montrent pas, champs de la méthode ajoutés, cartes serrées (D-551). */
  hidden: readonly CardDetail[];
  extraFields: readonly string[];
  compact: boolean;
  /** Entrées du menu « … » de la carte ; vide : pas de menu. */
  menu: readonly CardMenuKey[];
}

interface CardSlotProps extends Omit<CardFacts, keyof CardRights>, CardCommon {
  item: Item;
  columnKey: string;
  dragging: boolean;
  dropSpot: 'before' | 'after' | undefined;
  /** Valeurs calculées par un module pour cette carte. */
  cells: Readonly<Record<string, ModuleCell | undefined>>;
  on: CardGestures;
}

const CardSlot = memo(function CardSlot({ item, columnKey, cells, on, done, canLabel, canArchive, archiving, chosen, menu, ...facts }: CardSlotProps) {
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
      onPick={facts.readOnly ? undefined : () => on.pick(item)}
      onDragStart={(e) => on.dragStart(e, item)}
      onDragEnd={on.dragEnd}
      onKeyDown={(e) => on.key(e, item)}
      onLabels={canLabel ? () => on.labels(item) : undefined}
      onAssign={facts.readOnly ? undefined : (name) => on.assign(item, name)}
      done={done && { ...done, box: box ?? null }}
      archive={canArchive ? { busy: archiving, onArchive: () => on.archive(item, columnKey) } : undefined}
      menu={menu.length > 0 ? { keys: menu, onSelect: (key) => on.menu(item, key) } : undefined}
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
  /** Couleur, consigne, minimum et total de la colonne (D-551). */
  look: ColumnLookNote;
  /** Ajout en bas : `false` dans une colonne où rien ne se crée. */
  canAdd: boolean;
}

export interface KanbanCardListProps {
  /** Colonne du tableau, pour les gestes qui en ont besoin. */
  columnKey: string;
  shown: readonly Item[];
  limit: number;
  pinned: string | null;
  onMore: () => void;
  common: CardCommon;
  factsOf: (item: Item) => CardFacts;
  cellsOf: (item: Item) => CardSlotProps['cells'];
  on: CardGestures;
  dragging: string | null;
  lineAt: number | null;
}

/** Les cartes d'une colonne, ou d'une case du tableau regroupé. */
export function KanbanCardList({ columnKey, shown, limit, pinned, onMore, common, factsOf, cellsOf, on, dragging, lineAt }: KanbanCardListProps) {
  // Rang de chaque carte parmi les autres (carte glissée exclue) : celui du trait d'insertion.
  const others = new Map(shown.filter((c) => c.id !== dragging).map((c, rank) => [c.id, rank]));
  const lastDrawn = shown.slice(0, limit).findLast((c) => c.id !== dragging)?.id;
  const spotOf = (id: string): 'before' | 'after' | undefined => {
    const rank = others.get(id);
    if (lineAt === null || rank === undefined) return undefined;
    // Le trait est porté par la carte voisine, sans rien ajouter à la mise en page : avant elle, ou après la dernière dessinée.
    if (rank === lineAt) return 'before';
    return rank === lineAt - 1 && (rank === others.size - 1 || id === lastDrawn) ? 'after' : undefined;
  };
  const slot = (i: Item) => (
    <CardSlot key={i.id} item={i} columnKey={columnKey} {...common} {...factsOf(i)} cells={cellsOf(i)} on={on} dragging={dragging === i.id} dropSpot={spotOf(i.id)} />
  );
  const far = pinned === null ? undefined : shown.slice(limit).find((c) => c.id === pinned);
  return (
    <ul className="kanban-cards">
      {/* Une seule liste : la carte lointaine garde sa place dans la page, et le focus, quand une tranche la rattrape. */}
      {[
        ...shown.slice(0, limit).map(slot),
        shown.length > limit && (
          <li key="suite" className="kanban-cards-more">
            <MoreButton what="cartes" rest={shown.length - limit} onMore={onMore} />
          </li>
        ),
        far && slot(far),
      ]}
    </ul>
  );
}

export function KanbanColumn({ projectId, col, index, columnCount, limit, pinned, onMore, common, factsOf, cellsOf, on, dragging, over, lineAt, moving, dropZone, grip, done, canArrange, menuKeys, isIntake, blocking, onEntry, menus, quickAdd, rankAtTop, look, canAdd }: KanbanColumnProps) {
  return (
    <section
      className={`kanban-col ${over ? 'drop-target' : ''}${col.category ? ` cat-${col.category}` : ''}${blocking ? ' is-blocking' : ''}${moving.dragging ? ' col-dragging' : ''}${moving.spot ? ` col-drop-${moving.spot}` : ''}`}
      aria-label={`Colonne ${col.label}`}
      aria-describedby={`kanban-position-${col.key}`}
      data-column-id={col.key}
      {...(look.color ? { 'data-column-color': look.color } : {})}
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
      <KanbanColumnNote look={look} />
      {menus.topFor === col.key && <KanbanQuickAdd {...quickAdd} at="top" open onClose={() => menus.closeTop(col.key)} rankAtTop={rankAtTop} readOnly={common.readOnly} />}
      <KanbanCardList columnKey={col.key} shown={col.shown} limit={limit} pinned={pinned} onMore={onMore} common={common} factsOf={factsOf} cellsOf={cellsOf} on={on} dragging={dragging} lineAt={lineAt} />
      <KanbanQuickAdd {...quickAdd} readOnly={!canAdd} />
    </section>
  );
}
