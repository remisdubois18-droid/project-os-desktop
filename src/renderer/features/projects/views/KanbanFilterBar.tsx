/**
 * Barre du filtre du tableau Kanban (D2a, UC-16) : le bouton « Filtrer », la fenêtre « Filtrer les cartes » et le bandeau qui
 * dit, tant qu'un critère est renseigné, combien de cartes le filtre masque. Le filtre n'existe qu'à l'écran : il ne change
 * aucune donnée et ne part nulle part. Le bandeau est un texte avec un contour : jamais la couleur seule. Il est distinct de la
 * ligne « N colonnes masquées · Afficher » de D1B (colonnes cachées par un réglage du projet) : autre mot, autre bouton.
 */
import { useState, type ReactNode } from 'react';
import { boardDoneSentence } from '../../../../core/domain/board-done';
import type { LabelRecord } from '../../../../core/domain/labels';
import { Avatar } from '../../../components/Avatar';
import { Button, FormField, Modal } from '../../../components/ui';
import './kanban-filter.css';
import { KanbanLabelChip } from './KanbanLabelChips';
import {
  BANNER_CLEAR,
  FILTER_BUTTON,
  PEOPLE_ROW,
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
  FILTER_DAYS7,
  FILTER_DAYS7_HELP,
  FILTER_DONE_ONLY,
  FILTER_DONE_OTHER_VIEW,
  FILTER_DUE_NONE,
  FILTER_MONTH,
  FILTER_MONTH_HELP,
  FILTER_TODAY,
  FILTER_WORDS,
  FILTER_WORDS_HELP,
  KEYS_HELP,
  KEYS_LABEL,
  SHARED_FILTER_NOTE,
  filterMine,
  filterSummary,
  filterTitle,
  hiddenByFilter,
  hiddenByFilterOf,
  sharedFilterSummary,
  VIEW_CONDITION_APPLY,
  VIEW_CONDITION_LIFT,
  viewConditionOff,
  viewConditionOn,
  rulesElsewhere,
  type FilterNoun,
} from './kanban-filter-messages';
import type { FilterKeys } from './use-shared-filter';
import { FilterRulesEditor } from '../../../components/FilterRulesEditor';
import { SmallWindowGroup } from '../../../components/SmallWindowGroup';
import type { ViewConditionInfo } from './use-view-condition';
import { ItemColorsButton, ItemColorsLegend } from '../colors/ItemColorsBar';
import type { ItemColors } from '../colors/use-item-colors';
import type { RulesInfo } from './use-filter-fields';
import { useViewToolbarExtra } from './view-toolbar-extra';
import { DUE_RANGES, EMPTY_FILTER, FILTER_MAX_TEXT, dueRangesOf, isFilterActive, type DueRange, type KanbanFilter } from './kanban-filter';

export interface KanbanFilterBarProps {
  filter: KanbanFilter;
  onChange: (filter: KanbanFilter) => void;
  /** Étiquettes du projet, pour le critère « étiquette » ; `null` : pas lues (copie, chargement, échec), le critère est absent. */
  labels: readonly LabelRecord[] | null;
  /** Responsables présents sur les cartes du tableau. */
  people: readonly string[];
  /** Cartes masquées par le filtre dans les colonnes affichées. */
  hidden: number;
  /**
   * Cartes terminées de CE tableau (D3) : le compteur « N cartes terminées sur M » et le critère « Masquer les cartes terminées ».
   * `null` ou absent : les marques ne se lisent pas ici, ou aucune carte du tableau ne peut en porter — ni compteur, ni critère.
   */
  doneInfo?: { done: number; total: number } | null | undefined;
  /** Pour l'essai de rendu statique : la fenêtre est ouverte d'emblée. */
  defaultOpen?: boolean;
  /**
   * Filtre commun gardé pendant la session (TL3, D-84) : plusieurs mots, plages d'échéance, « Mes cartes », « Seulement les
   * terminées », et la note qui le dit. Absent : la barre de D2A, telle quelle.
   */
  shared?: boolean;
  /** Nom de ce qui est filtré (« cartes » par défaut ; « éléments » dans la Liste, le Calendrier et le Planning). */
  what?: FilterNoun;
  /** Nom de la personne de l'écran, pour « Mes cartes » ; `null` ou absent : le critère n'est pas proposé. */
  me?: string | null | undefined;
  /** Vue qui ne montre pas la case « Terminé » (Liste, Calendrier, Planning) : ni compteur de terminées, mais la phrase qui le dit. */
  otherView?: boolean;
  /** Touches `f` et `x` (TL3) : l'interrupteur du poste, et l'annonce de la dernière touche. Absent : ni case, ni annonce. */
  keys?: FilterKeys;
  /**
   * F1 (UI-R01) : les autres outils de la vue (recherche de la Liste, ligne du tableau Kanban…), posés sur la ligne du bouton « Filtrer »
   * au lieu d'une ligne à eux. Les actions de la page (« Exporter… ») viennent ensuite, au bout de la ligne.
   */
  inline?: ReactNode;
  /** Condition de la vue réglée par la méthode (D-597) : dite sous la barre, levée ou remise d'un clic. */
  condition?: ViewConditionInfo | null;
  /** Couleurs selon une condition (D-1092) : seulement dans une vue qui les montre. */
  colors?: ItemColors;
  /** Conditions sur les autres informations (D-920). Absent : la fenêtre n'en propose pas. */
  rules?: RulesInfo;
}

const toggle = <T,>(list: readonly T[], value: T, on: boolean): T[] => (on ? [...list.filter((v) => v !== value), value] : list.filter((v) => v !== value));

export function KanbanFilterBar({ filter, onChange, labels, people, hidden, doneInfo = null, defaultOpen = false, shared = false, what = 'cartes', me = null, otherView = false, keys, inline, condition = null, rules, colors }: KanbanFilterBarProps) {
  const [open, setOpen] = useState(defaultOpen);
  const extra = useViewToolbarExtra();
  const active = isFilterActive(filter);
  const set = (patch: Partial<KanbanFilter>) => onChange({ ...filter, ...patch });
  const labelNames = (labels ?? []).filter((l) => filter.labelIds.includes(l.id)).map((l) => l.name);
  const ranges = dueRangesOf(filter);
  const summary = shared
    ? sharedFilterSummary({ text: filter.text, labels: labelNames, noLabel: filter.noLabel, people: filter.people, noPerson: filter.noPerson, ranges, done: filter.hideDone === true ? 'hide' : filter.doneOnly === true ? 'only' : 'all', mine: filter.mine === true, rules: rules?.words ?? '' })
    : filterSummary({ text: filter.text, labels: labelNames, noLabel: filter.noLabel, people: filter.people, noPerson: filter.noPerson, overdue: filter.overdue, thisWeek: filter.thisWeek, hideDone: filter.hideDone === true });
  // Les cases d'échéance écrivent `due` et gardent `overdue` / `thisWeek` d'accord (D2A les lit encore).
  const setRange = (range: DueRange, on: boolean) => {
    const next = DUE_RANGES.filter((r) => (r === range ? on : ranges.includes(r)));
    set({ due: next, overdue: next.includes('late'), thisWeek: next.includes('week') });
  };
  const rangeBox = (range: DueRange, id: string, label: string) => (
    <label className="kanban-filter-choice">
      <input type="checkbox" data-testid={id} checked={ranges.includes(range)} onChange={(e) => setRange(range, e.target.checked)} />
      {label}
    </label>
  );
  return (
    <div className="kanban-filter" data-testid="kanban-filter">
      <div className="kanban-filter-row">
        <Button size="sm" className="kanban-filter-open" data-testid="kanban-filter-open" aria-haspopup="dialog" onClick={() => setOpen(true)}>
          {FILTER_BUTTON}
        </Button>
        {colors && <ItemColorsButton colors={colors} />}
        {!otherView && doneInfo && doneInfo.done > 0 && (
          <span className="kanban-done-count small muted" data-testid="kanban-done-count">
            {boardDoneSentence(doneInfo.done, doneInfo.total)}
          </span>
        )}
        {active && (
          <p className="kanban-filter-banner small" role="status" data-testid="kanban-filter-banner" data-hidden-count={hidden}>
            <strong>{shared ? hiddenByFilterOf(hidden, what) : hiddenByFilter(hidden)}</strong>
            <span aria-hidden="true">·</span>
            <Button
              size="sm"
              variant="ghost"
              data-testid="kanban-filter-clear"
              onClick={(e) => {
                // Le bandeau disparaît avec le filtre : le focus va au bouton « Filtrer ».
                const openButton = e.currentTarget.closest('.kanban-filter')?.querySelector<HTMLElement>('.kanban-filter-open');
                onChange(EMPTY_FILTER);
                openButton?.focus();
              }}
            >
              {BANNER_CLEAR}
            </Button>
            {summary && <span className="kanban-filter-summary">{summary}</span>}
          </p>
        )}
        {/* Frise (D-514) : une personne se choisit d'un clic ; le filtre est celui de la fenêtre « Filtrer ». */}
        {!otherView && shared && people.length > 1 && (
          <div className="kanban-people" role="group" aria-label={PEOPLE_ROW}>
            {people.map((p) => (
              <button key={p} type="button" className="kanban-people-one" title={p} aria-pressed={filter.people.includes(p)} onClick={() => set({ people: toggle(filter.people, p, !filter.people.includes(p)) })}>
                <Avatar name={p} />
                <span className="sr-only">{p}</span>
              </button>
            ))}
          </div>
        )}
        {/* DSA-02 : en petite fenêtre, les autres outils de la vue se rangent sous « Outils ». */}
        {(inline || extra) && (
          <SmallWindowGroup label="Outils" testId="view-tools">
            {inline}
            {extra && <span className="kanban-filter-extra">{extra}</span>}
          </SmallWindowGroup>
        )}
      </div>
      {colors && <ItemColorsLegend colors={colors} />}
      {condition && (condition.hidden > 0 || !condition.on) && (
        <p className="kanban-filter-condition small muted" data-testid="view-condition" data-hidden-count={condition.on ? condition.hidden : 0}>
          {condition.on ? viewConditionOn(condition.text, condition.hidden, what) : viewConditionOff(what)}{' '}
          <button type="button" className="link-button" onClick={() => condition.setOn(!condition.on)}>
            {condition.on ? VIEW_CONDITION_LIFT : VIEW_CONDITION_APPLY}
          </button>
        </p>
      )}
      {rules && rules.elsewhere > 0 && (
        <p className="kanban-filter-condition small muted" data-testid="filter-rules-elsewhere">
          {rulesElsewhere(rules.elsewhere)}
        </p>
      )}
      {keys && (
        <p className={keys.notice ? 'small muted' : 'sr-only'} role="status" data-testid="kanban-filter-notice">
          {keys.notice}
        </p>
      )}
      {open && (
        <Modal
          title={shared ? filterTitle(what) : FILTER_TITLE}
          onClose={() => setOpen(false)}
          footer={
            <>
              <Button disabled={!active} data-testid="kanban-filter-clear-all" onClick={() => onChange(EMPTY_FILTER)}>
                {FILTER_CLEAR_ALL}
              </Button>
              <Button variant="primary" onClick={() => setOpen(false)}>
                {FILTER_CLOSE}
              </Button>
            </>
          }
        >
          <div className="kanban-filter-form">
            <p className="kanban-filter-note small muted">{shared ? SHARED_FILTER_NOTE(what) : FILTER_NOTE}</p>
            <FormField label={shared ? FILTER_WORDS : FILTER_TEXT} htmlFor="kanban-filter-text">
              <input id="kanban-filter-text" type="search" value={filter.text} maxLength={shared ? FILTER_MAX_TEXT : undefined} autoComplete="off" onChange={(e) => set({ text: e.target.value })} />
            </FormField>
            {shared && <span className="small muted">{FILTER_WORDS_HELP}</span>}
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
                {shared && me !== null && me !== '' && (
                  <label className="kanban-filter-choice">
                    <input type="checkbox" data-testid="kanban-filter-mine" checked={filter.mine === true} onChange={(e) => set({ mine: e.target.checked })} />
                    {filterMine(me)}
                  </label>
                )}
              </div>
            </fieldset>
            <fieldset className="kanban-filter-group" data-testid="kanban-filter-due">
              <legend>{FILTER_DUE}</legend>
              {shared ? (
                <>
                  <div className="kanban-filter-choices">
                    {rangeBox('none', 'kanban-filter-none', FILTER_DUE_NONE)}
                    {rangeBox('late', 'kanban-filter-overdue', FILTER_OVERDUE)}
                    {rangeBox('today', 'kanban-filter-today', FILTER_TODAY)}
                    {rangeBox('days7', 'kanban-filter-days7', FILTER_DAYS7)}
                    {rangeBox('week', 'kanban-filter-week', FILTER_WEEK)}
                    {rangeBox('month', 'kanban-filter-month', FILTER_MONTH)}
                  </div>
                  <span className="small muted">
                    {FILTER_DAYS7}&nbsp;: {FILTER_DAYS7_HELP} {FILTER_WEEK}&nbsp;: {FILTER_WEEK_HELP} {FILTER_MONTH}&nbsp;: {FILTER_MONTH_HELP}
                  </span>
                </>
              ) : (
                <>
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
                </>
              )}
            </fieldset>
            {rules && <FilterRulesEditor fields={rules.fields} value={filter.rules} currentName={rules.currentName} onChange={(next) => { const { rules: _old, ...rest } = filter; onChange(next ? { ...rest, rules: next } : rest); }} />}
            {doneInfo && (
              <fieldset className="kanban-filter-group" data-testid="kanban-filter-done">
                <legend>{FILTER_DONE}</legend>
                <div className="kanban-filter-choices">
                  <label className="kanban-filter-choice">
                    <input type="checkbox" data-testid="kanban-filter-hide-done" checked={filter.hideDone === true} onChange={(e) => set(shared && e.target.checked ? { hideDone: true, doneOnly: false } : { hideDone: e.target.checked })} />
                    {FILTER_HIDE_DONE}
                  </label>
                  {shared && (
                    <label className="kanban-filter-choice">
                      <input type="checkbox" data-testid="kanban-filter-done-only" checked={filter.doneOnly === true} onChange={(e) => set(e.target.checked ? { doneOnly: true, hideDone: false } : { doneOnly: false })} />
                      {FILTER_DONE_ONLY}
                    </label>
                  )}
                </div>
                {otherView && <span className="small muted">{FILTER_DONE_OTHER_VIEW}</span>}
              </fieldset>
            )}
            {shared && keys?.readable && (
              <div className="kanban-filter-keys">
                <label className="kanban-filter-choice">
                  <input type="checkbox" data-testid="kanban-filter-keys" checked={keys.enabled} onChange={(e) => keys.onToggle(e.target.checked)} />
                  {KEYS_LABEL}
                </label>
                <span className="small muted">{KEYS_HELP}</span>
              </div>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
