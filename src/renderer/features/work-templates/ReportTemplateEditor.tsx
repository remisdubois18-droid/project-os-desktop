/** Éditeur d'un modèle de rapport (D-736) : les encarts se posent et se règlent comme dans « Rapports », sur les projets d'aujourd'hui. */
import { useId, useState } from 'react';
import { REPORT_WIDGETS_MAX, reportWidgetSize, type ReportDefinition, type ReportWidget } from '../../../core/contracts/api/portfolio-reports';
import { toIsoDate } from '../../../core/domain/dates';
import { newReportWidget } from '../../../core/portfolio/report-templates';
import { widgetTitle } from '../../../core/portfolio/reporting';
import { reportTemplateFrom, type WorkTemplateOf } from '../../../core/work-templates';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { BlockGrid } from '../../components/blocks/BlockGrid';
import { WidgetCard } from '../../components/report/WidgetCard';
import { WidgetDialog, type ChartScope } from '../../components/report/WidgetDialog';
import { TemplateFrame } from '../../components/templates/TemplateFrame';
import { useTemplateDraft } from '../../components/templates/use-template-draft';
import { Button, EmptyState, ErrorBanner, FormField } from '../../components/ui';
import { READ_LOADING } from '../../components/query-state';
import type { WorkTemplateEditorProps } from '../types';

export function ReportTemplateEditor({ template, content, onClose, onCopied, onRestored }: WorkTemplateEditorProps<WorkTemplateOf<'report'>>) {
  const id = useId();
  const [today] = useState(() => toIsoDate(new Date()));
  const [setting, setSetting] = useState<{ widget: ReportWidget; isNew: boolean } | null>(null);
  const draft = useTemplateDraft<ReportDefinition>({
    family: 'work',
    template,
    content: content.definition,
    // Un filtre qui cite un projet ou un service n'entre pas dans un modèle (D-715) : la fenêtre de réglage le permet, l'enregistrement le dit.
    ready: (d) => (reportTemplateFrom(d).filtersLeft > 0 ? { problem: 'Un encart est filtré sur un projet, un programme, un service ou une personne. Retirez ce filtre : le modèle sert partout.' } : { template: { family: 'work', content: { kind: 'report', definition: d } }, clean: d }),
    onClose,
    onCopied,
  });
  const def = draft.content;
  const setDef = (patch: Partial<ReportDefinition>) => draft.setContent((now) => ({ ...now, ...patch }));
  const run = useQuery(async () => ({ ...(await call('portfolio.runReport', { today, definition: def, reading: [] })), of: def }), [today, JSON.stringify({ ...def, widgets: def.widgets.map(({ size: _s, wide: _w, ...w }) => w) })]);
  const results = new Map((run.data?.widgets ?? []).map((r, i) => [r.id, { r, of: run.data!.of.widgets[i]! }]));
  const scope: ChartScope = {
    project: false,
    run: async (w) => ({ ...(await call('portfolio.runReport', { today, definition: { ...def, widgets: [{ wide: false, ...w }] }, reading: [] })), currency: def.currency }),
    runKey: JSON.stringify([today, { ...def, widgets: [] }]),
  };
  const saveWidget = ({ size, ...rest }: ReportWidget) => {
    const w: ReportWidget = size && rest.wide === setting!.widget.wide ? { ...rest, size } : rest;
    setDef({ widgets: setting!.isNew ? [...def.widgets, w] : def.widgets.map((x) => (x.id === w.id ? w : x)) });
    setSetting(null);
  };
  const currencies = [...new Set([def.currency, ...(run.data?.currencies ?? [])])];
  return (
    <TemplateFrame family="work" draft={draft} kind="Modèle de rapport" testId="report-template-editor" className="reports" onRestored={onRestored}>
      <div className="template-frame-settings">
        <Button disabled={def.widgets.length >= REPORT_WIDGETS_MAX} onClick={() => setSetting({ widget: newReportWidget(def), isNew: true })}>Ajouter un encart</Button>
        {currencies.length > 1 && (
          <FormField label="Devise des montants" htmlFor={`${id}-currency`}>
            <select id={`${id}-currency`} value={def.currency} onChange={(e) => setDef({ currency: e.target.value })}>
              {currencies.map((c) => <option key={c}>{c}</option>)}
            </select>
          </FormField>
        )}
        <label className="checkbox">
          <input type="checkbox" checked={def.includeClosed} onChange={(e) => setDef({ includeClosed: e.target.checked })} /> Compter aussi les projets clôturés et archivés
        </label>
      </div>
      <p className="small muted">L’aperçu montre vos projets d’aujourd’hui. Le modèle ne garde aucun de leurs chiffres.</p>
      <ErrorBanner error={run.error} />
      {def.widgets.length === 0 ? (
        <EmptyState title="Ce modèle est vide">Ajoutez un premier encart : un nombre, des barres, une courbe ou un tableau.</EmptyState>
      ) : (
        <BlockGrid
          label={`Encarts du modèle « ${draft.saved.title} »`}
          editing
          onOrder={(ids) => setDef({ widgets: ids.map((x) => def.widgets.find((w) => w.id === x)!) })}
          onSize={(x, size) => setDef({ widgets: def.widgets.map((w) => (w.id === x ? { ...w, size } : w)) })}
          blocks={def.widgets.map((w) => {
            const known = results.get(w.id);
            const size = reportWidgetSize(w);
            return {
              id: w.id,
              label: known?.r.title ?? widgetTitle(w),
              size,
              entries: [
                { key: 'settings', label: 'Régler…', onSelect: () => setSetting({ widget: { ...w, wide: size.w === 12 }, isNew: false }) },
                { key: 'remove', label: 'Retirer', onSelect: () => setDef({ widgets: def.widgets.filter((x) => x.id !== w.id) }) },
              ],
              render: (room) =>
                known ? <WidgetCard widget={known.of} result={known.r} currency={run.data!.of.currency} wide={size.w >= 9} room={room} onPick={() => undefined} /> : <p className="muted">{READ_LOADING}</p>,
            };
          })}
        />
      )}
      {setting && <WidgetDialog widget={setting.widget} isNew={setting.isNew} scope={scope} onClose={() => setSetting(null)} onSave={saveWidget} />}
    </TemplateFrame>
  );
}
