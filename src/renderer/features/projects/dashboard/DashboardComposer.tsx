/** Barre de composition du tableau de bord d'un projet (D-698, D-699) : ajouter un encart, enregistrer, ou revenir en arrière. */
import { useEffect, useRef, useState } from 'react';
import type { ProjectChart } from '../../../../core/contracts/api/portfolio-reports';
import { blankChart, CHART_STARTERS, freeChartId } from '../../../../core/portfolio/project-charts';
import { ownChartId, type AppliedOverlay } from '../../../../core/ui/dashboard';
import { OWN_CHARTS_MAX, type DashboardOverlay } from '../../../../core/ui/layout';
import { call } from '../../../api/client';
import { Sign } from '../../../components/icons';
import { MenuButton, type MenuEntry } from '../../../components/Menu';
import { WidgetDialog, type ChartScope } from '../../../components/report/WidgetDialog';
import { plural } from '../../../components/text';
import { UndoButtons } from '../../../components/undo/UndoButtons';
import { Button } from '../../../components/ui';
import type { ProjectContext } from '../../types';
import { withCard, type DashboardEdit } from './use-dashboard-edit';

const withChart = (d: DashboardOverlay, chart: ProjectChart): DashboardOverlay =>
  d.charts?.some((c) => c.id === chart.id)
    ? { ...d, charts: d.charts.map((c) => (c.id === chart.id ? chart : c)) }
    : withCard({ ...d, charts: [...(d.charts ?? []), chart] }, ownChartId(chart.id));

export function DashboardComposer({
  ctx,
  edit,
  applied,
  labelOf,
  today,
  setting,
  onSetting,
}: {
  ctx: ProjectContext;
  edit: DashboardEdit;
  applied: AppliedOverlay;
  labelOf: (id: string) => string;
  today: string;
  /** Graphique en cours de réglage ; sans lui, la fenêtre est fermée. */
  setting: ProjectChart | null;
  onSetting: (chart: ProjectChart | null) => void;
}) {
  const [scope] = useState<ChartScope>(() => ({ project: true, run: (w) => call('portfolio.projectCharts', { projectId: ctx.project.id, today, charts: [w] }), runKey: `${ctx.project.id}|${today}` }));
  // « Personnaliser » vient de disparaître : le curseur reprend ici, et le titre est lu.
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus({ preventScroll: true }), []);
  const charts = edit.overlay?.charts ?? [];
  const id = freeChartId(charts.map((c) => c.id));
  const full = charts.length >= OWN_CHARTS_MAX ? `Vous avez déjà ajouté ${OWN_CHARTS_MAX} graphiques.` : undefined;
  const put = (chart: ProjectChart) => edit.change((d) => withChart(d, chart));
  const entries: MenuEntry[] = [
    { key: 'new', label: 'Nouveau graphique…', onSelect: () => onSetting({ id, ...blankChart() }), ...(full ? { disabled: full } : {}) },
    ...(full ? [] : CHART_STARTERS.map((c, i): MenuEntry => ({ key: `prêt-${i}`, label: `Graphique : ${c.title}`, separatorBefore: i === 0, onSelect: () => put({ id, ...c }) }))),
    ...applied.hidden.map((h, i): MenuEntry => ({ key: h, label: labelOf(h), separatorBefore: i === 0, onSelect: () => edit.change((d) => withCard(d, h)) })),
  ];
  const revert = edit.origin === 'project' && edit.hasCommon ? 'Revenir à la disposition de tous mes projets' : edit.origin === 'method' ? 'Revenir à la méthode, pour tous mes projets' : 'Revenir à la méthode';
  const others: MenuEntry[] = [
    ...(edit.saveForMethod ? [{ key: 'all', label: 'Enregistrer pour tous mes projets de cette méthode', onSelect: () => void edit.saveForMethod!() }] : []),
    ...(edit.origin === 'none' ? [] : [{ key: 'revert', label: revert, onSelect: edit.revert }]),
  ].map((e) => (edit.canSave && !edit.busy ? e : { ...e, disabled: edit.cannotSaveReason ?? 'Enregistrement en cours.' }));

  return (
    <section className="dashboard-composer" aria-labelledby="dashboard-customize-h" data-testid="dashboard-customize" data-print-hide="">
      <div className="dashboard-composer-words">
        <h2 id="dashboard-customize-h" tabIndex={-1} ref={title}>Personnaliser le tableau de bord</h2>
        <p className="muted small">Glissez un encart pour le déplacer, tirez son coin pour l’étirer. Vos choix valent pour ce projet.</p>
        {!edit.canSave && edit.cannotSaveReason && <p className="muted small">{edit.cannotSaveReason}</p>}
        {applied.removed > 0 && <p className="muted small">{plural(applied.removed, 'encart n’existe plus dans cette version de la méthode', 'encarts n’existent plus dans cette version de la méthode')}.</p>}
      </div>
      <div className="dashboard-composer-actions">
        {edit.history && <UndoButtons compact history={edit.history} onStep={edit.step} disabled={edit.busy} />}
        <MenuButton label="Ajouter un encart" entries={entries} />
        <Button variant="ghost" onClick={edit.cancel}>
          Annuler
        </Button>
        <Button data-shortcut="save" variant="primary" disabled={!edit.canSave || edit.busy} onClick={() => void edit.save()}>
          Enregistrer le tableau de bord
        </Button>
        {others.length > 0 && <MenuButton bare label={<Sign kind="more" />} ariaLabel="Autres gestes sur le tableau de bord" entries={others} />}
      </div>
      {setting && (
        <WidgetDialog
          widget={setting}
          isNew={!charts.some((c) => c.id === setting.id)}
          scope={scope}
          onClose={() => onSetting(null)}
          onSave={(w) => {
            put(w);
            onSetting(null);
          }}
        />
      )}
    </section>
  );
}
