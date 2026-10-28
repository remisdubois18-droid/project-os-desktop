/**
 * Carte du tableau Kanban (D2a, extraite de `KanbanView.tsx` sans changement de comportement) : la même action que celle de
 * la Liste, du Planning et du Calendrier. Balisage et accroches identiques à ceux de D1A et D1B (`.kanban-card`,
 * `data-item-ref`, `data-item-id`, `data-drop`, `.kanban-card-open`, `.kanban-card-step`, `.kanban-derogate`,
 * `.kanban-card-meta`). Les gestes (glisser, clavier, ouverture) viennent du tableau : la carte ne décide de rien.
 */
import type { DragEvent, KeyboardEvent } from 'react';
import type { Item, ModuleCell } from '../../../../core/contracts/entities';
import type { LabelRecord } from '../../../../core/domain/labels';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { displayValue } from '../../../../core/domain/fields';
import { findType } from '../../../../core/domain/method-model';
import { Button } from '../../../components/ui';
import { OverdueTag } from '../../../components/overdue';
import { dateOf, roleOf } from './common';
import { KanbanCardBadges } from './KanbanCardBadges';
import { KanbanLabelChips, KanbanLabelsButton } from './KanbanLabelChips';
import { DEROGATE_BUTTON } from './kanban-messages';
import { ModuleCellView } from './module-columns';
import { stepMention, type ViewColumn } from './use-board-state';
import type { CardCount } from './use-card-counts';

export interface KanbanCardProps {
  item: Item;
  def: MethodDefinition;
  column: Pick<ViewColumn, 'stateKeys'>;
  stateLabels: Readonly<Record<string, string>>;
  dragging: boolean;
  overdue: boolean;
  /** Trait d'insertion porté par cette carte : avant elle, ou après la dernière. */
  dropSpot: 'before' | 'after' | undefined;
  readOnly: boolean;
  /** Le passage de cette carte vient d'être refusé par une condition dérogeable : elle porte un bouton « Déroger… ». */
  derogable: boolean;
  /** Colonnes calculées par un module pour les types de la vue, et leurs valeurs par carte. */
  computedKeys: readonly string[];
  computed: Record<string, Record<string, ModuleCell>> | undefined;
  onOpen: () => void;
  onDragStart: (e: DragEvent<HTMLElement>) => void;
  onDragEnd: () => void;
  onKeyDown: (e: KeyboardEvent<HTMLElement>) => void;
  onDerogate: () => void;
  /** Étiquettes de la carte (D2a) et ouverture de la fenêtre « Étiquettes » : absent sans le droit ou en lecture seule. */
  labels?: readonly LabelRecord[];
  onLabels?: (() => void) | undefined;
  /** Compteurs de la carte (D2B) : commentaires ; absent ou à zéro, rien n'est affiché. */
  counts?: CardCount | undefined;
}

export function KanbanCard({ item: i, def, column, stateLabels, dragging, overdue, dropSpot, readOnly, derogable, computedKeys, computed, onOpen, onDragStart, onDragEnd, onKeyDown, onDerogate, labels = [], onLabels, counts }: KanbanCardProps) {
  const type = findType(def, i.typeKey);
  const assignee = roleOf(def, i, 'assignee');
  const due = dateOf(def, i, 'due', 'date');
  const priorityField = type?.roles?.priority ? type.fields.find((f) => f.key === type.roles?.priority) : undefined;
  const priority = priorityField ? i.fields[priorityField.key] : undefined;
  const step = stepMention(column, i, stateLabels);
  return (
    <li
      className={`kanban-card ${dragging ? 'dragging' : ''}${overdue ? ' is-overdue' : ''}${dropSpot ? ` drop-${dropSpot}` : ''}`}
      data-drop={dropSpot}
      draggable={!readOnly}
      data-item-ref={i.ref}
      data-item-id={i.id}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onKeyDown={onKeyDown}
    >
      <button type="button" className="kanban-card-open" onClick={onOpen}>
        <span className="ref">{i.ref}</span>
        <span className="kanban-card-title">{i.title}</span>
      </button>
      {step && (
        <span className="kanban-card-step small muted" data-testid="kanban-card-step">
          {step}
        </span>
      )}
      {derogable && (
        <Button size="sm" variant="ghost" className="kanban-derogate" onClick={onDerogate}>
          {DEROGATE_BUTTON}
        </Button>
      )}
      <div className="kanban-card-meta small muted">
        {assignee ? <span>{String(assignee)}</span> : null}
        {due ? <span>Échéance {displayValue({ key: 'd', label: 'd', type: 'date' }, due)}</span> : null}
        {overdue ? <OverdueTag compact /> : null}
        {priority ? <span className={`prio prio-${String(priority)}`}>{displayValue(priorityField, priority)}</span> : null}
        {computedKeys.map((key) => (
          <ModuleCellView key={key} cell={computed?.[key]?.[i.id]} column={key} />
        ))}
        <KanbanCardBadges itemRef={i.ref} counts={counts} />
      </div>
      {(labels.length > 0 || onLabels) && (
        <div className="kanban-card-labels">
          <KanbanLabelChips labels={labels} />
          {onLabels && <KanbanLabelsButton itemRef={i.ref} hasLabels={labels.length > 0} onClick={onLabels} />}
        </div>
      )}
    </li>
  );
}
