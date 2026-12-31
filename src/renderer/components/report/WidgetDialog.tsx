/**
 * Réglages d'un cadre (D-577), dans un rapport, un projet ou une méthode (D-699, D-701). Chaque choix ne propose que ce qui va avec les
 * précédents : on ne peut pas composer un cadre impossible. L'écran dit ce qu'il permet et comment calculer l'aperçu (`ChartScope`).
 */
import { useMemo } from 'react';
import {
  axisOf,
  chartChoices,
  dimLabel,
  isBudgetMeasure,
  isFieldDim,
  isFieldMeasure,
  isPersonDim,
  measureLabel,
  projectChartSchema,
  ranksByMonth,
  REPORT_DIM_LABELS,
  REPORT_MEASURE_DEFS,
  REPORT_SOURCE_DEFS,
  REPORT_SOURCES,
  reportWidgetSchema,
  usesBudgetYear,
  type ProjectChart,
  type ProjectChartsRun,
  type ReportDim,
  type ReportMeasure,
  type ReportPeriod,
  type ReportSource,
  type ReportWidgetKind,
} from '../../../core/contracts/api/portfolio-reports';
import { chosen, chosenMeasure, currentFields, dimFields, filterFields, filterValues, fitting, measureFields, pickDim, pickFilter, pickMeasure, type DimOption } from '../../../core/portfolio/chart-options';
import { filterLabel, isMonthDim, widgetTitle } from '../../../core/portfolio/reporting';
import { settle } from '../../../core/portfolio/settle-chart';
import { useQuery } from '../../api/hooks';
import { closeForm } from '../close-form';
import { useFormDraft } from '../leave-guard';
import { ErrorBanner, Button, FormField, Modal } from '../ui';
import { WidgetCard } from './WidgetCard';
import './report.css';

const KINDS: Record<ReportWidgetKind, string> = { number: 'Un nombre', bar: 'Des barres', line: 'Une courbe', table: 'Un tableau' };
const PERIODS: Record<ReportPeriod, string> = { month: 'Mois par mois', quarter: 'Par trimestre', year: 'Par année' };

export interface ChartScope {
  /** Vrai : un seul projet est compté (son tableau de bord, ou celui que compose sa méthode). */
  project: boolean;
  /** Calcule l'aperçu et les valeurs que proposent les filtres. */
  run: (w: ProjectChart) => Promise<ProjectChartsRun>;
  /** Ce qui change le calcul en dehors du cadre. */
  runKey: string;
  /** Écrit sous l'aperçu. */
  hint?: string;
}

const PROJECT_SOURCES: Partial<Record<ReportSource, string>> = { items: REPORT_SOURCE_DEFS.items.label, projects: 'Le projet lui-même (budget, risques)' };

/** `wide` n'existe que dans un rapport : ailleurs, la largeur se tire à la souris. */
export function WidgetDialog<W extends ProjectChart & { wide?: boolean }>({ title, widget, scope, isNew, onClose, onSave }: { /** Absent : la fenêtre parle d'un encart. */ title?: string; widget: W; scope: ChartScope; isNew: boolean; onClose: () => void; onSave: (w: W) => void }) {
  const { value: w, set: setW, dirty } = useFormDraft(widget);
  const close = () => closeForm(dirty, onClose);
  // Un filtre sans valeur choisie n'est pas encore un filtre : il n'est ni calculé, ni gardé.
  const ready = useMemo(() => settle({ ...w, title: w.title.trim(), filters: w.filters.filter((f) => f.keys.length > 0) }, w.source, scope.project), [w, scope.project]);
  const valid = (scope.project ? projectChartSchema : reportWidgetSchema).safeParse(ready).success;
  const preview = useQuery(async () => (valid ? { of: ready, run: await scope.run(ready) } : null), [scope.runKey, JSON.stringify(ready)]);
  // Le résultat reste avec le cadre qui l'a donné : pendant un nouveau calcul, l'ancien aperçu garde ses propres réglages.
  const shown = preview.data;
  const result = shown?.run.widgets[0];
  // Champs de la méthode (D-1388) : l'encart emporte le nom de ceux qu'il cite, `settle` laisse les autres.
  const own = shown?.run.fields ?? [];
  const set = (patch: Partial<ProjectChart> & { wide?: boolean }) => setW((prev) => settle({ ...prev, ...patch, fields: currentFields({ source: prev.source, fields: patch.fields ?? prev.fields }, own) }, prev.source, scope.project));
  const src = chartChoices(w.source, scope.project);
  const time = w.measures.includes('spent');
  // Une année de budget ne range que des montants : les autres mesures attendent un autre rangement.
  const yearly = usesBudgetYear(w);
  const allMeasures = src.measures.filter((m) => (m !== 'spent' || time || shown?.run.time) && (!yearly || isBudgetMeasure(m)));
  /** Choisir l'année du budget garde les montants comptés, ou commence par le prévu. */
  const amountsFor = (d: string): Partial<ProjectChart> => (d !== 'budget_year' ? {} : { measures: ((kept) => (kept.length ? kept : ['planned' as const]))(w.measures.filter(isBudgetMeasure)) });
  const byField = src.dims.length > 0 ? dimFields(w, own) : [];
  const numbers = measureFields(w, own);
  const optionsOf = (f: ProjectChart['filters'][number]) => {
    const seen = shown?.run.options[f.dim] ?? [];
    const planned = isFieldDim(f.dim) ? filterValues(w, f.dim, own) : [];
    const present = [...planned, ...seen.filter((o) => !planned.some((p) => p.key === o.key))];
    // Une valeur choisie qui n'existe plus reste visible, pour pouvoir la décocher.
    return [...present, ...(shown ? f.keys.filter((k) => !present.some((o) => o.key === k)).map((key) => ({ key, label: filterLabel(shown.run, f.dim, key) })) : [])];
  };
  const fits = (d: ReportDim) => (w.kind !== 'line' || isMonthDim(d)) && !(time && isPersonDim(d));
  const toggle = (m: ReportMeasure, on: boolean) => set({ measures: on ? [...w.measures, m] : w.measures.filter((x) => x !== m) });
  const free = (d: ReportDim) => !w.filters.some((f) => f.dim === d);
  const freeDims = src.dims.filter((d) => d !== 'person' && free(d));
  const freeFields = filterFields(byField).filter((o) => free(o.id));
  const several = w.kind !== 'number' && w.split === null;
  const axis = axisOf(w.measures[0]!, w.fields);
  const first = chosenMeasure(w, w.measures[0]!, numbers);
  const pickNumber = (id: string, beside: boolean) => {
    const o = [...numbers.sum, ...numbers.avg].find((x) => x.key === id);
    set(o ? pickMeasure(w, o, beside, numbers, byField) : { measures: [id as ReportMeasure] });
  };
  const pick = (at: 'group' | 'split', id: string) => {
    const o = byField.find((x) => x.key === id);
    set(o ? pickDim(w, at, o) : { [at]: (id || null) as ReportDim | null, ...amountsFor(id) });
  };
  const valueOf = (d: ReportDim | null) => chosen(w, d, byField)?.key ?? d ?? '';
  const fieldGroup = (options: readonly DimOption[], now: ReportDim | null = null) =>
    (options.length > 0 || isFieldDim(now)) && (
      <optgroup label={scope.project ? 'Champs du projet' : 'Champs de vos projets'}>
        {/* Le champ choisi reste montré quand le filtre posé avec lui a changé. */}
        {isFieldDim(now) && !options.some((o) => o.key === valueOf(now)) && <option value={valueOf(now)}>{dimLabel(now, w.fields)}</option>}
        {options.map((o) => (
          <option key={o.key} value={o.key}>
            {o.label}
          </option>
        ))}
      </optgroup>
    );
  const numberGroups = (
    <>
      {([['sum', 'Somme d’un champ'], ['avg', 'Moyenne d’un champ']] as const).map(
        ([total, label]) =>
          numbers[total].length > 0 && (
            <optgroup key={total} label={label}>
              {numbers[total].map((o) => (
                <option key={o.key} value={o.key}>
                  {o.label}
                </option>
              ))}
            </optgroup>
          ),
      )}
    </>
  );

  return (
    <Modal
      title={title ?? (isNew ? 'Ajouter un encart' : 'Régler l’encart')}
      onClose={close}
      wide
      footer={
        <>
          <Button onClick={close}>Annuler</Button>
          <Button variant="primary" disabled={!valid} onClick={() => onSave(ready)}>
            {isNew ? 'Ajouter' : 'Enregistrer'}
          </Button>
        </>
      }
    >
      <div className="report-settings">
        <div>
          <FormField label="Présentation" htmlFor="rep-kind">
            <select id="rep-kind" value={w.kind} data-autofocus="" onChange={(e) => set({ kind: e.target.value as ReportWidgetKind })}>
              {(Object.keys(KINDS) as ReportWidgetKind[]).map((k) => (
                <option key={k} value={k}>
                  {KINDS[k]}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Sur quoi" htmlFor="rep-source">
            <select id="rep-source" value={w.source} onChange={(e) => set({ source: e.target.value as ReportSource })}>
              {REPORT_SOURCES.filter((s) => !scope.project || s in PROJECT_SOURCES).map((s) => (
                <option key={s} value={s}>
                  {scope.project ? PROJECT_SOURCES[s] : REPORT_SOURCE_DEFS[s].label}
                </option>
              ))}
            </select>
          </FormField>
          {several ? (
            <fieldset className="report-measures">
              <legend>Ce que l’on compte</legend>
              {[...allMeasures, ...w.measures.filter(isFieldMeasure)].map((m) => {
                const on = w.measures.includes(m);
                const other = w.kind !== 'table' && axisOf(m, w.fields) !== axis;
                return (
                  <label key={m}>
                    {/* Une autre unité remplace la mesure en cours ; la dernière cochée ne se décoche pas. */}
                    <input type="checkbox" checked={on} disabled={(on && w.measures.length === 1) || (!on && !other && w.measures.length >= 4)} onChange={(e) => (other ? set({ measures: [m] }) : toggle(m, e.target.checked))} />
                    {measureLabel(m, w.fields)}
                  </label>
                );
              })}
              {numbers.avg.length > 0 && w.measures.length < 4 && (
                <select id="rep-measure-field" aria-label="Compter un champ" value="" onChange={(e) => pickNumber(e.target.value, true)}>
                  <option value="">Compter un champ…</option>
                  {numberGroups}
                </select>
              )}
            </fieldset>
          ) : (
            <FormField label="Ce que l’on compte" htmlFor="rep-measure">
              <select id="rep-measure" value={first?.key ?? w.measures[0]} onChange={(e) => pickNumber(e.target.value, false)}>
                {allMeasures.map((m) => (
                  <option key={m} value={m}>
                    {REPORT_MEASURE_DEFS[m].label}
                  </option>
                ))}
                {isFieldMeasure(w.measures[0]!) && !first && <option value={w.measures[0]}>{measureLabel(w.measures[0]!, w.fields)}</option>}
                {numberGroups}
              </select>
            </FormField>
          )}
          {w.kind !== 'number' && (
            <div className="report-pair">
              <FormField label="Ranger par" htmlFor="rep-group" {...(time ? { hint: 'Le temps ne se range pas par personne.' } : yearly ? { hint: 'L’année du budget ne compte que des montants.' } : {})}>
                <select id="rep-group" value={valueOf(w.group)} onChange={(e) => pick('group', e.target.value)}>
                  {src.dims.filter(fits).map((d) => (
                    <option key={d} value={d}>
                      {REPORT_DIM_LABELS[d]}
                    </option>
                  ))}
                  {fieldGroup(fitting(w, 'group', byField, numbers).filter((o) => fits(o.id)), w.group)}
                </select>
              </FormField>
              <FormField label="Détailler par" htmlFor="rep-split">
                <select id="rep-split" value={valueOf(w.split)} onChange={(e) => pick('split', e.target.value)}>
                  <option value="">Sans détail</option>
                  {src.dims
                    .filter((d) => d !== w.group && !(time && isPersonDim(d)))
                    .map((d) => (
                      <option key={d} value={d}>
                        {REPORT_DIM_LABELS[d]}
                      </option>
                    ))}
                  {fieldGroup(fitting(w, 'split', byField, numbers).filter((o) => !(time && isPersonDim(o.id))), w.split)}
                </select>
              </FormField>
            </div>
          )}
          {ranksByMonth(w) && (
            <FormField label="Période" htmlFor="rep-period">
              <select id="rep-period" value={w.period ?? ''} onChange={(e) => set({ period: (e.target.value || undefined) as ReportPeriod | undefined })}>
                <option value="">Automatique</option>
                {(Object.keys(PERIODS) as ReportPeriod[]).map((p) => (
                  <option key={p} value={p}>
                    {PERIODS[p]}
                  </option>
                ))}
              </select>
            </FormField>
          )}
          {w.filters.map((f, i) => (
            <fieldset key={f.dim} className="report-filter">
              <legend>
                {`Seulement : ${dimLabel(f.dim, w.fields)}`}{' '}
                <Button size="sm" variant="ghost" onClick={() => set({ filters: w.filters.filter((x) => x !== f) })} aria-label={`Retirer le filtre ${dimLabel(f.dim, w.fields)}`}>
                  Retirer
                </Button>
              </legend>
              <div className="report-choices">
                {optionsOf(f).map((o) => (
                  <label key={o.key}>
                    <input
                      type="checkbox"
                      checked={f.keys.includes(o.key)}
                      onChange={(e) => set({ filters: w.filters.map((x, k) => (k === i ? { ...x, keys: e.target.checked ? [...x.keys, o.key] : x.keys.filter((v) => v !== o.key) } : x)) })}
                    />
                    {o.label}
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
          {w.filters.length < 8 && freeDims.length + freeFields.length > 0 && (
            <FormField label="Ne garder qu’une partie" htmlFor="rep-filter">
              <select id="rep-filter" value="" onChange={(e) => {
                const o = freeFields.find((x) => x.key === e.target.value);
                set(o ? pickFilter(w, o) : { filters: [...w.filters, { dim: e.target.value as ReportDim, keys: [] }], ...amountsFor(e.target.value) });
              }}>
                <option value="">Choisir…</option>
                {freeDims.map((d) => (
                  <option key={d} value={d}>
                    {REPORT_DIM_LABELS[d]}
                  </option>
                ))}
                {fieldGroup(freeFields)}
              </select>
            </FormField>
          )}
          <FormField label="Titre" htmlFor="rep-title" hint="Laissé vide, il s’écrit tout seul.">
            <input id="rep-title" value={w.title} maxLength={120} placeholder={widgetTitle({ ...w, title: '' })} onChange={(e) => setW({ ...w, title: e.target.value })} />
          </FormField>
          {w.wide !== undefined && w.kind !== 'number' && (
            <label className="report-wide">
              <input type="checkbox" checked={w.wide} onChange={(e) => set({ wide: e.target.checked })} /> Sur toute la largeur
            </label>
          )}
        </div>
        <div className="report-preview" aria-label="Aperçu" role="group">
          {shown && result && <WidgetCard preview widget={shown.of} result={result} currency={shown.run.currency} onPick={() => undefined} onRows={() => undefined} />}
          <ErrorBanner error={preview.error} />
          {scope.hint && <p className="muted small">{scope.hint}</p>}
        </div>
      </div>
    </Modal>
  );
}
