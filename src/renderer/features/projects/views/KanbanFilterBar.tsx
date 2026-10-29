/**
 * Barre du filtre du tableau Kanban (D2a, UC-16) : le bouton « Filtrer », la fenêtre « Filtrer les cartes » et le bandeau qui
 * dit, tant qu'un critère est renseigné, combien de cartes le filtre masque. Le filtre n'existe qu'à l'écran : il ne change
 * aucune donnée et ne part nulle part. Le bandeau est un texte avec un contour : jamais la couleur seule. Il est distinct de la
 * ligne « N colonnes masquées · Afficher » de D1B (colonnes cachées par un réglage du projet) : autre mot, autre bouton.
 */
import { useState } from 'react';
import { boardDoneSentence } from '../../../../core/domain/board-done';
import type { LabelRecord } from '../../../../core/domain/labels';
import { Button, FormField, Modal } from '../../../components/ui';
import './kanban-filter.css';
import { KanbanLabelChip } from './KanbanLabelChips';
import {
  BANNER_CLEAR,
  FILTER_BUTTON,
  FILTER_CLEAR_ALL,
  FILTER_CLOSE,
  FILTER_DONE,
  FILTER_DUE,
  FILTER_HIDE_DONE,
  FILTER_LABELS,
  FILTER_NOTE,
  FILTER_NO_LABEL,
  FILTER_NO_PERSON,
  FILTER_OVERDUE,
  FILTER_PEOPLE,
  FILTER_TEXT,
  FILTER_TITLE,
  FILTER_WEEK,
  FILTER_WEEK_HELP,
  filterSummary,
  hiddenByFilter,
} from './kanban-filter-messages';
import { isFilterActive, type KanbanFilter } from './kanban-filter';

export interface KanbanFilterBarProps {
  filter: KanbanFilter;
  onChange: (filter: KanbanFilter) => void;
  /** Étiquettes du projet, pour le critère « étiquette » ; `null` : le compte ne peut pas les lire, le critère est absent. */
  labels: readonly LabelRecord[] | null;
  /** Responsables présents sur les cartes du tableau. */
  people: readonly string[];
  /** Cartes masquées par le filtre dans les colonnes affichées. */
  hidden: number;
  /**
   * Cartes terminées de CE tableau (D3) : le compteur « N cartes terminées sur M » et le critère « Masquer les cartes terminées ».
   * `null` ou absent : le compte ne lit pas les marques, ou aucune carte du tableau ne peut en porter — ni compteur, ni critère.
   */
  doneInfo?: { done: number; total: number } | null | undefined;
  /** Pour l'essai de rendu statique : la fenêtre est ouverte d'emblée. */
  defaultOpen?: boolean;
}

const toggle = <T,>(list: readonly T[], value: T, on: boolean): T[] => (on ? [...list.filter((v) => v !== value), value] : list.filter((v) => v !== value));

export function KanbanFilterBar({ filter, onChange, labels, people, hidden, doneInfo = null, defaultOpen = false }: KanbanFilterBarProps) {
  const [open, setOpen] = useState(defaultOpen);
  const active = isFilterActive(filter);
  const set = (patch: Partial<KanbanFilter>) => onChange({ ...filter, ...patch });
  const labelNames = (labels ?? []).filter((l) => filter.labelIds.includes(l.id)).map((l) => l.name);
  const summary = filterSummary({ text: filter.text, labels: labelNames, noLabel: filter.noLabel, people: filter.people, noPerson: filter.noPerson, overdue: filter.overdue, thisWeek: filter.thisWeek, hideDone: filter.hideDone === true });
  return (
    <div className="kanban-filter" data-testid="kanban-filter">
      <div className="kanban-filter-row">
        <Button size="sm" className="kanban-filter-open" data-testid="kanban-filter-open" aria-haspopup="dialog" onClick={() => setOpen(true)}>
          {FILTER_BUTTON}
        </Button>
        {doneInfo && doneInfo.done > 0 && (
          <span className="kanban-done-count small muted" data-testid="kanban-done-count">
            {boardDoneSentence(doneInfo.done, doneInfo.total)}
          </span>
        )}
        {active && (
          <p className="kanban-filter-banner small" role="status" data-testid="kanban-filter-banner" data-hidden-count={hidden}>
            <strong>{hiddenByFilter(hidden)}</strong>
            <span aria-hidden="true">·</span>
            <Button
              size="sm"
              variant="ghost"
              data-testid="kanban-filter-clear"
              onClick={(e) => {
                // Le bandeau disparaît avec le filtre : le focus va au bouton « Filtrer ».
                const openButton = e.currentTarget.closest('.kanban-filter')?.querySelector<HTMLElement>('.kanban-filter-open');
                onChange({ ...filter, text: '', labelIds: [], noLabel: false, people: [], noPerson: false, overdue: false, thisWeek: false, hideDone: false });
                openButton?.focus();
              }}
            >
              {BANNER_CLEAR}
            </Button>
            {summary && <span className="kanban-filter-summary">{summary}</span>}
          </p>
        )}
      </div>
      {open && (
        <Modal
          title={FILTER_TITLE}
          onClose={() => setOpen(false)}
          footer={
            <>
              <Button disabled={!active} data-testid="kanban-filter-clear-all" onClick={() => onChange({ ...filter, text: '', labelIds: [], noLabel: false, people: [], noPerson: false, overdue: false, thisWeek: false, hideDone: false })}>
                {FILTER_CLEAR_ALL}
              </Button>
              <Button variant="primary" onClick={() => setOpen(false)}>
                {FILTER_CLOSE}
              </Button>
            </>
          }
        >
          <div className="kanban-filter-form">
            <p className="kanban-filter-note small muted">{FILTER_NOTE}</p>
            <FormField label={FILTER_TEXT} htmlFor="kanban-filter-text">
              <input id="kanban-filter-text" type="search" value={filter.text} autoComplete="off" onChange={(e) => set({ text: e.target.value })} />
            </FormField>
            {labels !== null && labels.length > 0 && (
              <fieldset className="kanban-filter-group" data-testid="kanban-filter-labels">
                <legend>{FILTER_LABELS}</legend>
                <div className="kanban-filter-choices">
                  {labels.map((l) => (
                    <label key={l.id} className="kanban-filter-choice">
                      <input type="checkbox" data-label-id={l.id} checked={filter.labelIds.includes(l.id)} onChange={(e) => set({ labelIds: toggle(filter.labelIds, l.id, e.target.checked) })} />
                      <KanbanLabelChip label={l} />
                    </label>
                  ))}
                  <label className="kanban-filter-choice">
                    <input type="checkbox" data-testid="kanban-filter-no-label" checked={filter.noLabel} onChange={(e) => set({ noLabel: e.target.checked })} />
                    {FILTER_NO_LABEL}
                  </label>
                </div>
              </fieldset>
            )}
            <fieldset className="kanban-filter-group" data-testid="kanban-filter-people">
              <legend>{FILTER_PEOPLE}</legend>
              <div className="kanban-filter-choices">
                {people.map((p) => (
                  <label key={p} className="kanban-filter-choice">
                    <input type="checkbox" data-person={p} checked={filter.people.includes(p)} onChange={(e) => set({ people: toggle(filter.people, p, e.target.checked) })} />
                    {p}
                  </label>
                ))}
                <label className="kanban-filter-choice">
                  <input type="checkbox" data-testid="kanban-filter-no-person" checked={filter.noPerson} onChange={(e) => set({ noPerson: e.target.checked })} />
                  {FILTER_NO_PERSON}
                </label>
              </div>
            </fieldset>
            <fieldset className="kanban-filter-group" data-testid="kanban-filter-due">
              <legend>{FILTER_DUE}</legend>
              <div className="kanban-filter-choices">
                <label className="kanban-filter-choice">
                  <input type="checkbox" data-testid="kanban-filter-overdue" checked={filter.overdue} onChange={(e) => set({ overdue: e.target.checked })} />
                  {FILTER_OVERDUE}
                </label>
                <label className="kanban-filter-choice">
                  <input type="checkbox" data-testid="kanban-filter-week" checked={filter.thisWeek} onChange={(e) => set({ thisWeek: e.target.checked })} />
                  {FILTER_WEEK}
                </label>
              </div>
              <span className="small muted">{FILTER_WEEK_HELP}</span>
            </fieldset>
            {doneInfo && (
              <fieldset className="kanban-filter-group" data-testid="kanban-filter-done">
                <legend>{FILTER_DONE}</legend>
                <div className="kanban-filter-choices">
                  <label className="kanban-filter-choice">
                    <input type="checkbox" data-testid="kanban-filter-hide-done" checked={filter.hideDone === true} onChange={(e) => set({ hideDone: e.target.checked })} />
                    {FILTER_HIDE_DONE}
                  </label>
                </div>
              </fieldset>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
