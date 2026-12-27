/** Réglages d'une liste (D-717) ou d'un graphique (D-718) du projet placé dans une page. */
import { useState } from 'react';
import { LIVE_LIMITS, type LiveList, type LiveSource } from '../../../../core/contracts/api/documents-live';
import type { MethodDefinition, ViewDef } from '../../../../core/contracts/method';
import { toIsoDate } from '../../../../core/domain/dates';
import { liveColumns, shownLiveColumns } from '../../../../core/documents/live-list';
import { viewColumn } from '../../../../core/domain/view-table';
import { blankChart } from '../../../../core/portfolio/project-charts';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { closeForm } from '../../../components/close-form';
import { useRunner } from '../../../components/use-runner';
import { useFormDraft } from '../../../components/leave-guard';
import { WidgetDialog, type ChartScope } from '../../../components/report/WidgetDialog';
import { Button, ErrorBanner, FormField, Modal } from '../../../components/ui';
import { settledBlock, type LiveSetting } from './live-context';
import { LiveBody } from './LiveView';
import '../../../components/report/report.css';
import './live.css';

const FOLLOWS = 'La page montre toujours les données du moment. Le fichier Word garde celles du dernier enregistrement.';
/** Un graphique de page n'est jamais rangé avec d'autres : son repère ne sert qu'au calcul. */
const PAGE_CHART = 'page';

export interface LiveDialogProps {
  projectId: string;
  definition: MethodDefinition;
  setting: LiveSetting;
  onClose: () => void;
}

export function LiveDialog({ projectId, definition, setting, onClose }: LiveDialogProps) {
  const { run, busy, error } = useRunner();
  const save = async (source: LiveSource) => {
    const block = await run(() => settledBlock(projectId, source));
    if (!block) return;
    onClose();
    setting.apply(block);
  };
  if (setting.kind === 'chart') return <ChartDialog projectId={projectId} setting={setting} onClose={onClose} onSave={(s) => void save(s)} />;
  return <ListDialog projectId={projectId} definition={definition} setting={setting} busy={busy} error={error} onClose={onClose} onSave={(s) => void save(s)} />;
}

function ChartDialog({ projectId, setting, onClose, onSave }: Omit<LiveDialogProps, 'definition'> & { onSave: (s: LiveSource) => void }) {
  const [scope] = useState<ChartScope>(() => {
    const today = toIsoDate(new Date());
    return { project: true, run: (w) => call('portfolio.projectCharts', { projectId, today, charts: [w] }), runKey: `${projectId}|${today}`, hint: FOLLOWS };
  });
  const [chart] = useState(() => (setting.source?.kind === 'chart' ? setting.source.chart : { id: PAGE_CHART, ...blankChart() }));
  return <WidgetDialog title={setting.source ? 'Régler le graphique' : 'Placer un graphique du projet'} widget={chart} scope={scope} isNew={!setting.source} onClose={onClose} onSave={(w) => onSave({ kind: 'chart', chart: w })} />;
}

/** Vues dont les lignes sont des éléments du projet. */
const viewsOf = (def: MethodDefinition): ViewDef[] => def.views.filter((v) => v.typeKeys.length > 0);
const LINES = [10, 20, 50, 100, LIVE_LIMITS.lines] as const;
/** Lignes montrées dans l'aperçu : de quoi juger les colonnes. */
const PREVIEW_LINES = 8;

const blankList = (view: ViewDef | undefined): LiveList => ({ kind: 'list', view: view?.key ?? '', title: '', open: true, query: '', sort: { key: 'ref', dir: 1 }, lines: LIVE_LIMITS.defaultLines });

function ListDialog({ projectId, definition: def, setting, busy, error, onClose, onSave }: LiveDialogProps & { busy: boolean; error: ReturnType<typeof useRunner>['error']; onSave: (s: LiveSource) => void }) {
  const views = viewsOf(def);
  const { value: s, set, dirty } = useFormDraft<LiveList>(setting.source?.kind === 'list' ? setting.source : blankList(views[0]));
  const close = () => closeForm(dirty, onClose);
  const change = (patch: Partial<LiveList>) => set((prev) => ({ ...prev, ...patch }));
  const view = views.find((v) => v.key === s.view);
  const all = view ? liveColumns(def, view) : [];
  const shown = view ? shownLiveColumns(def, view, s.columns) : [];
  const label = (key: string) => (view ? viewColumn(def, view, key).label : key);
  /** Une colonne ajoutée se range à sa place dans la liste, les autres gardent la leur. */
  const toggle = (key: string, on: boolean) => change({ columns: on ? [...shown, key].sort((a, b) => all.indexOf(a) - all.indexOf(b)) : shown.filter((k) => k !== key) });
  const ready: LiveList = { ...s, title: s.title.trim(), query: s.query.trim() };
  const preview = useQuery(async () => (view ? (await call('documents.liveData', { projectId, sources: [ready] }))[0]! : null), [projectId, JSON.stringify(ready)]);
  const p = preview.data;
  const sample = p && 'data' in p && p.data.body.kind === 'table' ? { ...p.data, body: { ...p.data.body, rows: p.data.body.rows.slice(0, PREVIEW_LINES) } } : p && 'data' in p ? p.data : null;
  const more = p && 'data' in p && p.data.body.kind === 'table' ? p.data.body.rows.length - PREVIEW_LINES : 0;
  return (
    <Modal
      title={setting.source ? 'Régler la liste' : 'Placer une liste du projet'}
      onClose={close}
      wide
      footer={
        <>
          <Button onClick={close}>Annuler</Button>
          <Button variant="primary" disabled={!view || busy} onClick={() => onSave(ready)} data-testid="live-list-save">
            {setting.source ? 'Enregistrer' : 'Ajouter'}
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} />
      <div className="report-settings">
        <div>
          <FormField label="Vue" htmlFor="live-view" hint="Celles du menu du projet : la liste en reprend les éléments.">
            <select id="live-view" data-autofocus="" value={view ? s.view : ''} onChange={(e) => set((prev) => ({ ...blankList(views.find((v) => v.key === e.target.value)), title: prev.title, open: prev.open, lines: prev.lines }))}>
              {!view && <option value="" disabled>Cette vue n’existe plus : choisissez-en une</option>}
              {views.map((v) => <option key={v.key} value={v.key}>{v.label}</option>)}
            </select>
          </FormField>
          <label className="report-wide">
            <input type="checkbox" checked={s.open} onChange={(e) => change({ open: e.target.checked })} /> Sans les éléments terminés ou annulés
          </label>
          <FormField label="Seulement les lignes qui contiennent" htmlFor="live-query">
            <input id="live-query" value={s.query} maxLength={200} onChange={(e) => change({ query: e.target.value })} />
          </FormField>
          <div className="report-pair">
            <FormField label="Trier par" htmlFor="live-sort">
              <select id="live-sort" value={s.sort.key} onChange={(e) => change({ sort: { ...s.sort, key: e.target.value } })}>
                {[...new Set([...all, s.sort.key])].map((k) => <option key={k} value={k}>{label(k)}</option>)}
              </select>
            </FormField>
            <FormField label="Ordre" htmlFor="live-dir">
              <select id="live-dir" value={s.sort.dir} onChange={(e) => change({ sort: { ...s.sort, dir: e.target.value === '-1' ? -1 : 1 } })}>
                <option value={1}>Croissant</option>
                <option value={-1}>Décroissant</option>
              </select>
            </FormField>
          </div>
          <fieldset className="report-filter">
            <legend>Colonnes</legend>
            <div className="live-columns">
              {all.map((k) => (
                <label key={k}>
                  {/* Le titre reste toujours : sans lui, une ligne ne dit plus de quoi elle parle. */}
                  <input type="checkbox" checked={shown.includes(k)} disabled={k === 'title' || (!shown.includes(k) && shown.length >= LIVE_LIMITS.columns)} onChange={(e) => toggle(k, e.target.checked)} /> {label(k)}
                </label>
              ))}
            </div>
          </fieldset>
          <FormField label="Lignes au plus" htmlFor="live-lines">
            <select id="live-lines" value={s.lines} onChange={(e) => change({ lines: Number(e.target.value) })}>
              {[...new Set([...LINES, s.lines])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </FormField>
          <FormField label="Titre" htmlFor="live-title" hint="Laissé vide, il prend le nom de la vue.">
            <input id="live-title" value={s.title} maxLength={120} placeholder={view?.label} onChange={(e) => change({ title: e.target.value })} />
          </FormField>
        </div>
        <div className="report-preview" aria-label="Aperçu" role="group">
          {sample && (
            <>
              <strong>{sample.title}</strong>
              <LiveBody data={sample} name="live-preview" />
              {more > 0 && <p className="small muted">{more === 1 ? 'Et 1 autre ligne dans la page.' : `Et ${more} autres lignes dans la page.`}</p>}
              {sample.notes.map((n) => <p key={n} className="small muted">{n}</p>)}
            </>
          )}
          {p && 'problem' in p && <p className="muted">{p.problem}</p>}
          <ErrorBanner error={preview.error} />
          <p className="muted small">{FOLLOWS}</p>
        </div>
      </div>
    </Modal>
  );
}
