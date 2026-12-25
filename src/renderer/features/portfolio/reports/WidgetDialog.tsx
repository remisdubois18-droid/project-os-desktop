/** Réglages d'un cadre (D-577). Chaque choix ne propose que ce qui va avec les précédents : on ne peut pas composer un cadre impossible. */
import { useMemo } from 'react';
import {
  REPORT_DIM_LABELS,
  REPORT_MEASURE_DEFS,
  REPORT_SHARED_DIMS,
  REPORT_SOURCE_DEFS,
  REPORT_SOURCES,
  reportWidgetSchema,
  type ReportDefinition,
  type ReportDim,
  type ReportMeasure,
  type ReportSource,
  type ReportWidget,
  type ReportWidgetKind,
} from '../../../../core/contracts/api/portfolio-reports';
import { filterLabel, isMonthDim, widgetTitle } from '../../../../core/portfolio/reporting';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { useFormDraft } from '../../../components/leave-guard';
import { Button, FormField, Modal } from '../../../components/ui';
import { closeForm } from '../programs/close-form';
import { WidgetCard } from './WidgetCard';

const KINDS: Record<ReportWidgetKind, string> = { number: 'Un nombre', bar: 'Des barres', line: 'Une courbe', table: 'Un tableau' };

/** Remet le cadre d'aplomb après un choix : ce qui ne va plus avec la sorte de lignes ou la présentation est remplacé, jamais refusé. */
export function settle(w: ReportWidget, before: ReportSource = w.source): ReportWidget {
  const src = REPORT_SOURCE_DEFS[w.source];
  const dims = src.dims;
  let measures = w.measures.filter((m) => src.measures.includes(m));
  if (measures.length === 0) measures = [src.measures[0]!];
  let group = w.kind === 'number' ? null : w.group && dims.includes(w.group) ? w.group : dims[0]!;
  if (w.kind === 'line' && !isMonthDim(group)) group = dims.includes('due_month') ? 'due_month' : 'created_month';
  if (w.kind === 'number') measures = measures.slice(0, 1);
  if (w.kind !== 'table') measures = measures.filter((m) => REPORT_MEASURE_DEFS[m].unit === REPORT_MEASURE_DEFS[measures[0]!].unit);
  const split = w.kind !== 'number' && w.split && dims.includes(w.split) && w.split !== group ? w.split : null;
  if (split) measures = measures.slice(0, 1);
  return { ...w, measures: measures.slice(0, 4), group, split, filters: w.filters.filter((f) => dims.includes(f.dim) && (w.source === before || (REPORT_SHARED_DIMS as readonly ReportDim[]).includes(f.dim))) };
}

export function WidgetDialog({ widget, definition, today, isNew, onClose, onSave }: { widget: ReportWidget; definition: ReportDefinition; today: string; isNew: boolean; onClose: () => void; onSave: (w: ReportWidget) => void }) {
  const { value: w, set: setW, dirty } = useFormDraft(widget);
  const close = () => closeForm(dirty, onClose);
  const set = (patch: Partial<ReportWidget>) => setW((prev) => settle({ ...prev, ...patch }, prev.source));
  const src = REPORT_SOURCE_DEFS[w.source];
  // Un filtre sans valeur choisie n'est pas encore un filtre : il n'est ni calculé, ni gardé.
  const ready = useMemo(() => ({ ...w, title: w.title.trim(), filters: w.filters.filter((f) => f.keys.length > 0) }), [w]);
  const valid = reportWidgetSchema.safeParse(ready).success;
  const preview = useQuery(async () => (valid ? { of: ready, run: await call('portfolio.runReport', { today, definition: { ...definition, widgets: [ready] }, reading: [] }) } : null), [today, JSON.stringify(ready)]);
  // Le résultat reste avec le cadre qui l'a donné : pendant un nouveau calcul, l'ancien aperçu garde ses propres réglages.
  const shown = preview.data;
  const result = shown?.run.widgets[0];
  const optionsOf = (f: ReportWidget['filters'][number]) => {
    const present = shown?.run.options[f.dim] ?? [];
    // Une valeur choisie qui n'existe plus reste visible, pour pouvoir la décocher.
    return [...present, ...(shown ? f.keys.filter((k) => !present.some((o) => o.key === k)).map((key) => ({ key, label: filterLabel(shown.run, f.dim, key) })) : [])];
  };
  const groups = w.kind === 'line' ? src.dims.filter(isMonthDim) : src.dims;
  const toggle = (m: ReportMeasure, on: boolean) => set({ measures: on ? [...w.measures, m] : w.measures.filter((x) => x !== m) });
  const freeDims = src.dims.filter((d) => d !== 'person' && !w.filters.some((f) => f.dim === d));
  const several = w.kind !== 'number' && w.split === null;
  const unit = REPORT_MEASURE_DEFS[w.measures[0]!].unit;

  return (
    <Modal
      title={isNew ? 'Ajouter un encart' : 'Régler l’encart'}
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
              {REPORT_SOURCES.map((s) => (
                <option key={s} value={s}>
                  {REPORT_SOURCE_DEFS[s].label}
                </option>
              ))}
            </select>
          </FormField>
          {several ? (
            <fieldset className="report-measures">
              <legend>Ce que l’on compte</legend>
              {src.measures.map((m) => {
                const on = w.measures.includes(m);
                const other = w.kind !== 'table' && REPORT_MEASURE_DEFS[m].unit !== unit;
                return (
                  <label key={m}>
                    {/* Une autre unité remplace la mesure en cours ; la dernière cochée ne se décoche pas. */}
                    <input type="checkbox" checked={on} disabled={(on && w.measures.length === 1) || (!on && !other && w.measures.length >= 4)} onChange={(e) => (other ? set({ measures: [m] }) : toggle(m, e.target.checked))} />
                    {REPORT_MEASURE_DEFS[m].label}
                  </label>
                );
              })}
            </fieldset>
          ) : (
            <FormField label="Ce que l’on compte" htmlFor="rep-measure">
              <select id="rep-measure" value={w.measures[0]} onChange={(e) => set({ measures: [e.target.value as ReportMeasure] })}>
                {src.measures.map((m) => (
                  <option key={m} value={m}>
                    {REPORT_MEASURE_DEFS[m].label}
                  </option>
                ))}
              </select>
            </FormField>
          )}
          {w.kind !== 'number' && (
            <div className="report-pair">
              <FormField label="Ranger par" htmlFor="rep-group">
                <select id="rep-group" value={w.group ?? ''} onChange={(e) => set({ group: e.target.value as ReportDim })}>
                  {groups.map((d) => (
                    <option key={d} value={d}>
                      {REPORT_DIM_LABELS[d]}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField label="Détailler par" htmlFor="rep-split">
                <select id="rep-split" value={w.split ?? ''} onChange={(e) => set({ split: (e.target.value || null) as ReportDim | null })}>
                  <option value="">Sans détail</option>
                  {src.dims
                    .filter((d) => d !== w.group)
                    .map((d) => (
                      <option key={d} value={d}>
                        {REPORT_DIM_LABELS[d]}
                      </option>
                    ))}
                </select>
              </FormField>
            </div>
          )}
          {w.filters.map((f, i) => (
            <fieldset key={f.dim} className="report-filter">
              <legend>
                {`Seulement : ${REPORT_DIM_LABELS[f.dim]}`}{' '}
                <Button size="sm" variant="ghost" onClick={() => set({ filters: w.filters.filter((x) => x !== f) })} aria-label={`Retirer le filtre ${REPORT_DIM_LABELS[f.dim]}`}>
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
          {w.filters.length < 8 && freeDims.length > 0 && (
            <FormField label="Ne garder qu’une partie" htmlFor="rep-filter">
              <select id="rep-filter" value="" onChange={(e) => set({ filters: [...w.filters, { dim: e.target.value as ReportDim, keys: [] }] })}>
                <option value="">Choisir…</option>
                {freeDims.map((d) => (
                  <option key={d} value={d}>
                    {REPORT_DIM_LABELS[d]}
                  </option>
                ))}
              </select>
            </FormField>
          )}
          <FormField label="Titre" htmlFor="rep-title" hint="Laissé vide, il s’écrit tout seul.">
            <input id="rep-title" value={w.title} maxLength={120} placeholder={widgetTitle({ ...w, title: '' })} onChange={(e) => setW({ ...w, title: e.target.value })} />
          </FormField>
          {w.kind !== 'number' && (
            <label className="report-wide">
              <input type="checkbox" checked={w.wide} onChange={(e) => set({ wide: e.target.checked })} /> Sur toute la largeur
            </label>
          )}
        </div>
        <div className="report-preview" aria-label="Aperçu" role="group">
          {shown && result && <WidgetCard preview widget={shown.of} result={result} currency={definition.currency} onPick={() => undefined} onRows={() => undefined} />}
        </div>
      </div>
    </Modal>
  );
}
