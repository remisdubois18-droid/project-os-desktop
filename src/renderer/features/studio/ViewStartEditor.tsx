/** Départ d'une vue (D-597) : ce qu'elle montre, son tri, son regroupement. La personne garde la main dans chaque projet. */
import { useState } from 'react';
import { VIEW_PERIOD_MAX_DAYS, VIEW_PERIODS, type MethodDefinition, type ViewDef, type ViewPeriod, type ViewPeriodKind } from '../../../core/contracts/method';
import { periodFields, startGroups, startSorts, viewFields, viewStates } from '../../../core/domain/view-start';
import { viewColumn } from '../../../core/domain/view-table';
import { defaultRowFor, fromBuilder } from '../../../core/studio/condition-builder';
import { ConditionsEditor } from './ConditionsEditor';
import { conditionList, conditionOf } from './FieldRulesEditor';
import { fid } from './paths';

/** Pose ou retire un réglage : un réglage vide n'est jamais écrit dans la méthode. */
function withStart<K extends 'showWhen' | 'showPeriod' | 'sort' | 'groupBy' | 'hideClosed'>(view: ViewDef, key: K, value: ViewDef[K] | undefined): ViewDef {
  const { [key]: _old, ...rest } = view;
  return (value === undefined ? rest : { ...rest, [key]: value }) as ViewDef;
}

const PERIOD_LABELS: Record<ViewPeriodKind, string> = {
  past: 'Avant aujourd’hui',
  today: 'Aujourd’hui',
  next: 'Dans les prochains jours',
  until: 'Dans les prochains jours, retards compris',
  last: 'Dans les derniers jours',
};
const DEFAULT_DAYS = 30;

const periodOf = (field: string, when: ViewPeriodKind, days: number): ViewPeriod => (when === 'past' || when === 'today' ? { field, when } : { field, when, days });

/** Nombre de jours : un champ vidé pendant la saisie ne change rien ; il reprend sa valeur en sortant. */
function DaysInput({ id, days, onDays }: { id: string; days: number; onDays: (days: number) => void }) {
  const [text, setText] = useState<string | null>(null);
  return (
    <input
      id={id}
      type="number"
      min={1}
      max={VIEW_PERIOD_MAX_DAYS}
      value={text ?? days}
      onChange={(e) => {
        setText(e.target.value);
        const n = Number(e.target.value);
        if (Number.isInteger(n) && n >= 1 && n <= VIEW_PERIOD_MAX_DAYS) onDays(n);
      }}
      onBlur={() => setText(null)}
    />
  );
}

export function ViewStartEditor({ def, view, base, onChange }: { def: MethodDefinition; view: ViewDef; base: readonly (string | number)[]; onChange: (view: ViewDef) => void }) {
  const id = (s: string) => fid(...base, s);
  const fields = viewFields(def, view);
  const states = viewStates(def, view);
  const sorts = startSorts(def, view);
  const groups = startGroups(def, view);
  const dates = periodFields(def, view);
  const { sort, showPeriod: period } = view;
  const first = fields[0];
  return (
    <div className="studio-view-start" role="group" aria-label={`À l’ouverture de la vue ${view.label}`}>
      <div className="studio-subtitle">À l’ouverture</div>
      <p className="muted small">Un point de départ : dans son projet, chacun peut tout montrer, trier et regrouper autrement.</p>
      {(sorts.length > 0 || groups.length > 0) && (
        <div className="studio-grid">
          {sorts.length > 0 && (
            <>
              <div className="studio-label">
                <label htmlFor={id('sort')}>Trier par</label>
                <select id={id('sort')} value={sort?.key ?? ''} onChange={(e) => onChange(withStart(view, 'sort', e.target.value ? { key: e.target.value, dir: sort?.dir ?? 'asc' } : undefined))}>
                  <option value="">Référence, du plus ancien au plus récent</option>
                  {sort && !sorts.includes(sort.key) && <option value={sort.key}>{sort.key} (inconnue)</option>}
                  {sorts.map((k) => (
                    <option key={k} value={k}>
                      {viewColumn(def, view, k).label}
                    </option>
                  ))}
                </select>
              </div>
              {sort && (
                <div className="studio-label">
                  <label htmlFor={id('sort-dir')}>Ordre</label>
                  <select id={id('sort-dir')} value={sort.dir} onChange={(e) => onChange(withStart(view, 'sort', { key: sort.key, dir: e.target.value === 'desc' ? 'desc' : 'asc' }))}>
                    <option value="asc">Croissant</option>
                    <option value="desc">Décroissant</option>
                  </select>
                </div>
              )}
            </>
          )}
          {groups.length > 0 && (
            <div className="studio-label">
              <label htmlFor={id('groupBy')}>{view.kind === 'kanban' ? 'Lignes du tableau' : 'Regrouper par'}</label>
              <select id={id('groupBy')} value={view.groupBy ?? ''} onChange={(e) => onChange(withStart(view, 'groupBy', e.target.value || undefined))}>
                <option value="">{view.kind === 'kanban' ? 'Aucune' : 'Aucun regroupement'}</option>
                {view.groupBy && !groups.some((g) => g.key === view.groupBy) && <option value={view.groupBy}>{view.groupBy} (inconnu)</option>}
                {groups.map((g) => (
                  <option key={g.key} value={g.key}>
                    {g.label}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      )}
      {(view.kind === 'list' || view.kind === 'gallery') && states.length > 0 && (
        <label className="checkbox">
          <input type="checkbox" id={id('hideClosed')} checked={view.hideClosed === true} onChange={(e) => onChange(withStart(view, 'hideClosed', e.target.checked ? true : undefined))} />
          Masquer les éléments terminés ou annulés
        </label>
      )}
      <div className="studio-when">
        <label className="checkbox">
          <input
            type="checkbox"
            id={id('showWhen-on')}
            checked={view.showWhen !== undefined}
            onChange={(e) => onChange(withStart(view, 'showWhen', e.target.checked ? conditionOf(fromBuilder({ combinator: 'and', rows: [defaultRowFor(first?.key ?? 'title', first, 'filled')] })) : undefined))}
          />
          Montrer seulement certains éléments
        </label>
        {view.showWhen && (
          <>
            <p className="muted small">La vue dit combien d’éléments elle cache. Rien n’est supprimé.</p>
            <ConditionsEditor conditions={conditionList(view.showWhen)} fields={fields} states={states} withState={states.length > 0} withMessage={false} emptyText="" idBase={[...base, 'showWhen']} onChange={(list) => onChange(withStart(view, 'showWhen', conditionOf(list)))} />
          </>
        )}
      </div>
      {(dates.length > 0 || period) && (
        <div className="studio-when">
          <label className="checkbox">
            <input type="checkbox" id={id('showPeriod-on')} checked={period !== undefined} onChange={(e) => onChange(withStart(view, 'showPeriod', e.target.checked && dates[0] ? periodOf(dates[0].key, 'next', DEFAULT_DAYS) : undefined))} />
            Montrer seulement une période
          </label>
          {period && (
            <>
              <p className="muted small">La période suit le jour où la vue est ouverte. Un élément sans cette date n’y figure pas.</p>
              <div className="studio-grid">
                <div className="studio-label">
                  <label htmlFor={id('showPeriod')}>Date à lire</label>
                  <select id={id('showPeriod')} value={period.field} onChange={(e) => onChange(withStart(view, 'showPeriod', { ...period, field: e.target.value }))}>
                    {!dates.some((f) => f.key === period.field) && <option value={period.field}>{period.field} (inconnue)</option>}
                    {dates.map((f) => (
                      <option key={f.key} value={f.key}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="studio-label">
                  <label htmlFor={id('showPeriod-when')}>Période</label>
                  <select id={id('showPeriod-when')} value={period.when} onChange={(e) => onChange(withStart(view, 'showPeriod', periodOf(period.field, e.target.value as ViewPeriodKind, 'days' in period ? period.days : DEFAULT_DAYS)))}>
                    {VIEW_PERIODS.map((w) => (
                      <option key={w} value={w}>
                        {PERIOD_LABELS[w]}
                      </option>
                    ))}
                  </select>
                </div>
                {'days' in period && (
                  <div className="studio-label">
                    <label htmlFor={id('showPeriod-days')}>Nombre de jours</label>
                    <DaysInput key={view.key} id={id('showPeriod-days')} days={period.days} onDays={(n) => onChange(withStart(view, 'showPeriod', periodOf(period.field, period.when, n)))} />
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
