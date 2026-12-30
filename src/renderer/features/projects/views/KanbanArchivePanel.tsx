/**
 * Archive des cartes du tableau Kanban (T4a, UC-16, UC-37) : le panneau « Éléments archivés », le message « Carte archivée ·
 * Annuler », la mention des autres vues et la section de la fiche. Affichage pur pour le panneau, le message et la mention (essayés
 * sans écran) ; `ItemArchiveSection` lit et agit. Archiver range une carte hors du tableau et des autres vues ;
 * elle reste dans le projet et ne change ni son avancement ni ses rappels (D-66) : l'écran le dit en une phrase.
 */
import { useEffect, useRef, useState } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import type { BoardArchivedCardRecord, BoardArchivedColumnRecord } from '../../../../core/contracts/api/boards';
import { restoreTarget } from '../../../../core/domain/board-archive';
import { toApiError } from '../../../api/client';
import { Sign } from '../../../components/icons';
import { SectionFold } from '../../../components/SectionFold';
import { Button, Modal, formatDateTime } from '../../../components/ui';
import { useToast } from '../../../components/toast';
import { useProjectWrite } from '../CardComments';
import {
  ARCHIVE_BUTTON,
  ARCHIVE_HELP,
  ARCHIVE_SECTION_TITLE,
  CARD_ARCHIVED,
  CARD_ARCHIVED_BAR_CLOSE,
  CARD_ARCHIVED_BAR_UNDO,
  ITEM_ARCHIVED,
  ITEM_ARCHIVED_DETAIL,
  NO_COLUMN,
  PANEL_EMPTY,
  PANEL_LOADING,
  PANEL_READ_ONLY,
  UNKNOWN_COLUMN_LABEL,
  columnCards,
  columnRestoredAnnouncement,
  columnsHeading,
  restoreColumnFailed,
  restoreColumnName,
  PANEL_TITLE,
  PANEL_UNREADABLE,
  RESTORE_BUTTON,
  UNKNOWN_CARD,
  archiveButtonName,
  archiveItemName,
  archiveFailed,
  archivedBy,
  archivedMention,
  archivedMentionChoice,
  cardsArchivedBar,
  undoAllName,
  cardRestoredAnnouncement,
  itemRestoredAnnouncement,
  originColumn,
  panelHeading,
  restoreFailed,
  restoreItemName,
  restoreName,
  restoredFellBack,
  undoName,
} from './kanban-archive-messages';
import { useArchiveState } from './use-archive-state';
import './kanban-archive.css';
import { MoreHelp } from '../../../components/MoreHelp';

// ---------------------------------------------------------------------------------------------- Message « Carte archivée · Annuler »

/** Région d'état persistante (jamais retirée seule) : annoncée aux lecteurs d'écran, atteignable au clavier, fermée par « Fermer ce message » ou remplacée par le message suivant. */
export function ArchiveUndoBar({ itemRef, title, busy, onUndo, onClose, many }: { itemRef: string; title: string; busy: boolean; onUndo: () => void; onClose: () => void; many?: { count: number; column: string } }) {
  return (
    <div className="kanban-archive-bar" role="status" aria-live="polite" data-testid="kanban-archive-bar">
      <p>
        {many ? (
          cardsArchivedBar(many.count)
        ) : (
          <>
            {CARD_ARCHIVED} · <span className="ref">{itemRef}</span>
          </>
        )}
      </p>
      <Button size="sm" onClick={onUndo} aria-label={many ? undoAllName(many.count, many.column) : undoName(itemRef, title)} {...(busy ? { 'aria-busy': true } : {})} data-testid="kanban-archive-undo">
        {CARD_ARCHIVED_BAR_UNDO}
      </Button>
      <Button size="sm" onClick={onClose} aria-label={CARD_ARCHIVED_BAR_CLOSE} data-testid="kanban-archive-bar-close">
        <Sign kind="no" />
      </Button>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------- Bouton de la carte

/** Bouton « Archiver » de la carte : texte visible, nom accessible qui cite la référence et le titre entiers. */
export function KanbanArchiveButton({ itemRef, title, busy, onClick }: { itemRef: string; title: string; busy: boolean; onClick: () => void }) {
  return (
    <div className="kanban-card-archive">
      <Button size="sm" variant="ghost" title={ARCHIVE_BUTTON} onClick={onClick} aria-label={archiveButtonName(itemRef, title)} {...(busy ? { 'aria-busy': true } : {})} data-testid="kanban-card-archive">
        <Sign kind="archive" />
        <span className="sr-only">{ARCHIVE_BUTTON}</span>
      </Button>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------- Mention des autres vues

/** Texte simple avec contour : jamais un lien, jamais la couleur seule. Absent quand rien n'est masqué. */
export function ArchiveMention({ count, withExport, exportRule }: { count: number; withExport?: boolean; exportRule?: 'choice' }) {
  if (count <= 0) return null;
  return (
    <p className="kanban-archive-mention small" data-testid="view-archive-mention">
      {exportRule === 'choice' && withExport === true ? archivedMentionChoice(count) : archivedMention(count, withExport === true)}
    </p>
  );
}

// ---------------------------------------------------------------------------------------------- Panneau

export interface ArchivePanelColumn {
  id: string;
  label: string;
}

export interface ArchivePanelProps {
  cards: readonly BoardArchivedCardRecord[];
  /** T4b : colonnes archivées, avec les cartes qui y sont rangées. */
  archivedColumns?: readonly BoardArchivedColumnRecord[];
  /** Toutes les colonnes du tableau, archivées comprises : le nom d'une colonne archivée vient d'ici. */
  allColumns?: readonly ArchivePanelColumn[];
  onRestoreColumn?: (id: string) => Promise<void>;
  items: readonly Pick<Item, 'id' | 'ref' | 'title' | 'typeKey'>[];
  /** Pourquoi restaurer une carte de ce type, ou une colonne, est grisé dans un projet partagé (D-535). */
  restoreNote?: (typeKey: string) => string | null;
  columnNote?: string | null;
  columns: readonly ArchivePanelColumn[];
  ready: boolean;
  failed: boolean;
  /** Le tableau est en lecture seule (projet clos, archivé, copie) : la raison est dite. */
  readOnly: boolean;
  onRestore: (rows: { itemId: string; columnId: string | null }[]) => Promise<void>;
  /** Phrase de limite à ajouter après une restauration (la limite signale, elle ne bloque jamais). */
  limitNote?: (itemId: string, columnId: string | null) => string | null;
  onClose: () => void;
}

export function ArchivePanel({ cards, archivedColumns = [], allColumns, onRestoreColumn, items, columns, ready, failed, readOnly, restoreNote, columnNote = null, onRestore, limitNote, onClose }: ArchivePanelProps) {
  const toast = useToast();
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const focusAfter = useRef<string | null>(null);
  const focusAfterColumn = useRef<string | null>(null);
  const byId = new Map(items.map((i) => [i.id, i]));
  // Une carte sans rangement est dans la première colonne : son nom est dit (« Première colonne » seulement s'il n'y a aucune colonne).
  const named = allColumns ?? columns;
  const columnName = (id: string | null) => named.find((c) => c.id === id)?.label ?? columns[0]?.label ?? NO_COLUMN;

  // Après une restauration, le focus passe à la ligne suivante (sinon au titre du panneau) dès que la ligne restaurée a disparu.
  useEffect(() => {
    const id = focusAfter.current;
    if (id === null || cards.some((c) => c.itemId === id)) return;
    focusAfter.current = null;
    const next = document.querySelector<HTMLElement>('[data-testid="archive-restore"]');
    (next ?? headingRef.current)?.focus();
  });

  // Après la restauration d'une colonne, le focus passe à la ligne de colonne suivante, sinon au titre du panneau.
  useEffect(() => {
    const id = focusAfterColumn.current;
    if (id === null || archivedColumns.some((c) => c.columnId === id)) return;
    focusAfterColumn.current = null;
    const next = document.querySelector<HTMLElement>('[data-testid="archive-restore-column"]');
    (next ?? headingRef.current)?.focus();
  });

  const restoreColumn = async (column: BoardArchivedColumnRecord) => {
    const label = named.find((c) => c.id === column.columnId)?.label ?? UNKNOWN_COLUMN_LABEL;
    setBusy(column.columnId);
    try {
      await onRestoreColumn?.(column.columnId);
      focusAfterColumn.current = column.columnId;
      setStatus(columnRestoredAnnouncement(label));
    } catch (e) {
      const message = restoreColumnFailed(label, toApiError(e).message);
      setStatus(message);
      toast.error(message);
    } finally {
      setBusy(null);
    }
  };

  const restore = async (card: BoardArchivedCardRecord) => {
    const item = byId.get(card.itemId);
    const ref = item?.ref ?? '';
    const target = restoreTarget(card.columnId, columns);
    setBusy(card.itemId);
    try {
      await onRestore([{ itemId: card.itemId, columnId: target.columnId }]);
      focusAfter.current = card.itemId;
      setStatus([cardRestoredAnnouncement(ref), target.fellBack && target.label ? restoredFellBack(target.label) : null, limitNote?.(card.itemId, target.columnId ?? card.columnId)].filter(Boolean).join(' '));
    } catch (e) {
      const message = restoreFailed(ref, toApiError(e).message);
      setStatus(message);
      toast.error(message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <Modal title={PANEL_TITLE} onClose={onClose} wide>
      <div className="archive-panel" data-testid="archive-panel">
        {!ready ? (
          <p className="muted" role="status">
            {PANEL_LOADING}
          </p>
        ) : failed ? (
          <p role="alert">{PANEL_UNREADABLE}</p>
        ) : (
          <>
            {readOnly && <p className="small muted">{PANEL_READ_ONLY}</p>}
            {archivedColumns.length > 0 && (
              <>
                <h3 data-testid="archive-columns-heading">{columnsHeading(archivedColumns.length)}</h3>
                <ul className="archive-list" data-testid="archive-columns">
                  {archivedColumns.map((c) => {
                    const label = named.find((x) => x.id === c.columnId)?.label ?? UNKNOWN_COLUMN_LABEL;
                    return (
                      <li key={c.columnId} className="archive-row" data-column-id={c.columnId}>
                        <div className="archive-row-text">
                          <span className="archive-row-title">{label}</span>
                          <span className="small muted">{columnCards(c.cardIds.length)}</span>
                          <span className="small muted">{archivedBy(c.archivedBy, formatDateTime(c.archivedAt))}</span>
                        </div>
                        {!readOnly && onRestoreColumn && (
                          <Button size="sm" title={columnNote ?? undefined} disabled={!!columnNote} onClick={() => void restoreColumn(c)} aria-label={restoreColumnName(label)} {...(busy === c.columnId ? { 'aria-busy': true } : {})} data-testid="archive-restore-column">
                            {RESTORE_BUTTON}
                          </Button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
            <h3 tabIndex={-1} ref={headingRef} data-testid="archive-heading">
              {panelHeading(cards.length)}
            </h3>
            {cards.length === 0 && archivedColumns.length === 0 && <p className="muted">{PANEL_EMPTY}</p>}
            <ul className="archive-list">
              {cards.map((c) => {
                const item = byId.get(c.itemId);
                return (
                  <li key={c.itemId} className="archive-row" data-item-id={c.itemId} {...(item ? { 'data-item-ref': item.ref } : {})}>
                    <div className="archive-row-text">
                      <span className="archive-row-title">
                        {item ? (
                          <>
                            <span className="ref">{item.ref}</span> {item.title}
                          </>
                        ) : (
                          UNKNOWN_CARD
                        )}
                      </span>
                      <span className="small muted">{originColumn(columnName(c.columnId))}</span>
                      <span className="small muted">{archivedBy(c.archivedBy, formatDateTime(c.archivedAt))}</span>
                    </div>
                    {!readOnly && item && (
                      <Button size="sm" title={restoreNote?.(item.typeKey) ?? undefined} disabled={!!restoreNote?.(item.typeKey)} onClick={() => void restore(c)} aria-label={restoreName(item.ref, item.title)} {...(busy === c.itemId ? { 'aria-busy': true } : {})} data-testid="archive-restore">
                        {RESTORE_BUTTON}
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        )}
        <p className="sr-only" role="status" aria-live="polite" data-testid="archive-status">
          {status}
        </p>
        {status && (
          <p className="small" data-testid="archive-status-visible">
            {status}
          </p>
        )}
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------------------------------------- Fiche d'une carte

/**
 * Section « Archiver » de la fiche d'une carte : le bouton et la phrase d'aide pour une carte du tableau, ou la mention « archivée
 * du tableau » avec « Restaurer ». Absente quand l'archive n'est pas lue, en lecture seule, hors tableau ou pour une carte
 * supprimée.
 */
export function ItemArchiveSection({ item, kanbanViewKey, inKanban, projectId, copy, said = false, beforeArchive, onArchived }: { item: Item; kanbanViewKey: string | null; inKanban: boolean; projectId: string; copy: boolean; /** La fiche dit déjà, en tête, pourquoi rien ne s'y modifie. */ said?: boolean; beforeArchive: (go: () => void) => void; onArchived: () => void }) {
  const write = useProjectWrite(projectId, item.typeKey, 'delete');
  const archive = useArchiveState({ projectId, viewKey: kanbanViewKey ?? undefined, readOnly: !write.active || write.note !== null || !!item.deletedAt || !inKanban, copy, skip: kanbanViewKey === null });
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  if (!inKanban || kanbanViewKey === null || item.deletedAt || !archive.ready || archive.failed) return null;
  const isArchived = archive.archivedCards.has(item.id);
  if (!archive.canWrite && !isArchived) return !said && write.active && write.note ? <p className="small muted" data-testid="item-archive-refused">{write.note}</p> : null;
  const run = async (fn: () => Promise<void>, failed: (m: string) => string, done: (() => void) | null) => {
    setBusy(true);
    try {
      await fn();
      done?.();
    } catch (e) {
      setStatus(failed(toApiError(e).message));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="item-archive-section" data-testid="item-archive-section" {...(isArchived ? { 'data-archived': 'true' } : {})}>
      <SectionFold filled={isArchived} heading={<h3>{ARCHIVE_SECTION_TITLE}</h3>}>
      {isArchived ? (
        <>
          <p data-testid="item-archived-note">{ITEM_ARCHIVED}</p>
          <p className="small muted">{ITEM_ARCHIVED_DETAIL}</p>
          {archive.canWrite && (
            <div>
              <Button
                size="sm"
                onClick={() => void run(() => archive.restore([{ itemId: item.id, columnId: null }]), (m) => restoreFailed(item.ref, m), () => setStatus(itemRestoredAnnouncement(item.ref)))}
                aria-label={restoreItemName(item.ref, item.title)}
                {...(busy ? { 'aria-busy': true } : {})}
                data-testid="item-archive-restore"
              >
                {RESTORE_BUTTON}
              </Button>
            </div>
          )}
        </>
      ) : (
        <>
          <div>
            <Button size="sm" onClick={() => beforeArchive(() => void run(() => archive.archive([item.id]), (m) => archiveFailed(item.ref, m), onArchived))} aria-label={archiveItemName(item.ref, item.title)} {...(busy ? { 'aria-busy': true } : {})} data-testid="item-archive-button">
              {ARCHIVE_BUTTON}
            </Button>
          </div>
          {/* F1 (UX-R01) : l'explication est dépliée à la demande. */}
          <MoreHelp label="Que fait « Archiver » ?">
            <p>{ARCHIVE_HELP}</p>
          </MoreHelp>
        </>
      )}
      </SectionFold>
      <p className="sr-only" role="status" aria-live="polite" data-testid="item-archive-status">
        {status}
      </p>
      {status && <p className="small">{status}</p>}
    </section>
  );
}

/** Après l'archivage depuis la fiche : si le focus est perdu (la carte qui avait ouvert la fiche a disparu), il va au menu du tableau, sinon au bouton « Filtrer », sinon au cadre de la vue. */
export function focusBoardFallback(): void {
  window.setTimeout(() => {
    const active = document.activeElement;
    if (active && active !== document.body && active.isConnected) return;
    document.querySelector<HTMLElement>('[data-testid="kanban-board-menu"]')?.focus();
    if (document.activeElement && document.activeElement !== document.body) return;
    (document.querySelector<HTMLElement>('.kanban-filter-open') ?? document.querySelector<HTMLElement>('[data-filter-frame]'))?.focus();
  }, 250);
}
