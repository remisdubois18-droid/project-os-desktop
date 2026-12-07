/**
 * Onglet « Points d'avancement » (BAO-7, UC-15) : liste datée des points (météo, commentaire, auteur), « Nouveau point » et
 * « Modifier la météo ». La météo est **choisie par la personne** : le produit ne propose aucun niveau calculé ; il montre à
 * côté les retards et l'avancement du tableau de bord. Boutons absents sans droit (`readProjectRights`, sans trace).
 * Étape 2 : « Préparer le rapport » ouvre l'onglet « Communications » (le texte « Rapport d'avancement ou de comité » s'y
 * choisit ; ouverture directe sur ce texte : Demande BAO-7-D6) ; « Exporter en Word » écrit le fichier du rapport du point au
 * chemin choisi (`report.exportWord`, sections lues seulement si permises) ; étape 2 b : « Exporter en PDF », même texte
 * (`report.exportPdf`, application de bureau seulement : ailleurs, l'erreur `UNSUPPORTED` est dite). Étape 4 : « Exporter le diaporama » écrit la
 * présentation neutre de comité (`report.exportDeck`, mêmes données).
 *
 * MANDAT-AUTONOMIE, tranche l3-1 (D-288) : « Préparer le rapport » est offert sur **chaque** point et ouvre « Communications » sur
 * ce point (`prepareReportOf`, L3.8-a ; Demande BAO-7-D6) ; un point sans valeurs figées porte la mention « Historique
 * incomplet » (L3.8-h) : ses rapports ne reprennent rien de la date du jour.
 */
import { useId, useState } from 'react';
import { REPORT_NOTE_MAX, WEATHER_LEVELS, type ProgressReportSummary, type WeatherLevel } from '../../../core/contracts/api/reports';
import { formatDateFr, toIsoDate } from '../../../core/domain/dates';
import { WEATHER_DISPLAY } from '../../../core/reports';
import { call, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { callIfAllowed, permissionFor } from '../../components/permissions';
import { portableFileName } from '../../../core/domain/archive-paths';
import type { ReportSection } from '../../../core/contracts/api/reports';
import { useToast } from '../../components/toast';
import { Badge, Button, EmptyState, ErrorBanner, FormField, Spinner } from '../../components/ui';
import { prepareReportOf } from '../communications/data';
import type { ProjectContext } from '../types';
import { concernsReports, useReportRights } from './data';
import { WeatherTag } from './Weather';

/** Fichiers du rapport d'un point : Word (étape 2), PDF (étape 2 b, même texte que le Word), diaporama (étape 4). */
type ExportKind = 'word' | 'pdf' | 'deck';
const EXPORT_KINDS = {
  word: { method: 'report.exportWord', title: 'Enregistrer le rapport', stem: 'Rapport', fallback: 'Rapport', extension: 'docx', filter: { name: 'Document Word (DOCX)', extensions: ['docx'] }, done: 'Rapport' },
  pdf: { method: 'report.exportPdf', title: 'Enregistrer le rapport en PDF', stem: 'Rapport', fallback: 'Rapport', extension: 'pdf', filter: { name: 'Document PDF', extensions: ['pdf'] }, done: 'Rapport' },
  deck: { method: 'report.exportDeck', title: 'Enregistrer le diaporama', stem: 'Comité', fallback: 'Comite', extension: 'pptx', filter: { name: 'Présentation PowerPoint (PPTX)', extensions: ['pptx'] }, done: 'Diaporama' },
} as const satisfies Record<ExportKind, { method: 'report.exportWord' | 'report.exportPdf' | 'report.exportDeck'; [k: string]: unknown }>;

interface Draft {
  reportDate: string;
  weather: WeatherLevel | null;
  weatherNote: string;
}

/** Choix de la météo : trois boutons radio, chacun avec son symbole et son mot. */
function WeatherChoice({ value, onChange, name }: { value: WeatherLevel | null; onChange(v: WeatherLevel): void; name: string }) {
  return (
    <fieldset className="weather-choice">
      <legend>Météo</legend>
      {WEATHER_LEVELS.map((level) => (
        <label key={level} className={`weather-option weather-${level}`}>
          <input type="radio" name={name} value={level} checked={value === level} onChange={() => onChange(level)} />
          <span aria-hidden="true">{WEATHER_DISPLAY[level].symbol}</span> {WEATHER_DISPLAY[level].label}
        </label>
      ))}
    </fieldset>
  );
}

function ReportForm({
  initial,
  withDate,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial: Draft;
  withDate: boolean;
  submitLabel: string;
  onSubmit(d: Draft & { weather: WeatherLevel }): Promise<void>;
  onCancel(): void;
}) {
  const id = useId();
  const [d, setD] = useState<Draft>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | { message: string } | null>(null);
  const submit = async () => {
    if (!d.weather) {
      setError({ message: 'Choisissez une météo : Bon, À surveiller ou En difficulté.' });
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onSubmit({ ...d, weather: d.weather });
    } catch (e) {
      setError(e as ApiError);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form
      className="card report-form"
      aria-label={submitLabel}
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      {withDate && (
        <FormField label="Date du point" htmlFor={`${id}-date`} required>
          <input id={`${id}-date`} type="date" value={d.reportDate} onChange={(e) => setD({ ...d, reportDate: e.target.value })} required />
        </FormField>
      )}
      <WeatherChoice name={`${id}-weather`} value={d.weather} onChange={(weather) => setD({ ...d, weather })} />
      <FormField label="Commentaire" htmlFor={`${id}-note`} hint={`Facultatif, ${REPORT_NOTE_MAX} signes au plus.`}>
        <textarea id={`${id}-note`} maxLength={REPORT_NOTE_MAX} value={d.weatherNote} onChange={(e) => setD({ ...d, weatherNote: e.target.value })} rows={3} />
      </FormField>
      {error && <ErrorBanner error={error} />}
      <div className="reports-actions">
        <Button variant="primary" type="submit" disabled={busy}>
          {submitLabel}
        </Button>
        <Button onClick={onCancel} disabled={busy}>
          Annuler
        </Button>
      </div>
    </form>
  );
}

export function ReportsTab({ ctx }: { ctx: ProjectContext }) {
  const projectId = ctx.project.id;
  const toast = useToast();
  const rights = useReportRights(ctx.project);
  const list = useQuery(async () => (await callIfAllowed('report.list', { projectId }, projectId)) ?? null, [projectId], concernsReports(projectId));
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);

  const create = async (d: Draft & { weather: WeatherLevel }) => {
    await call('report.create', { projectId, reportDate: d.reportDate, weather: d.weather, weatherNote: d.weatherNote });
    setCreating(false);
    toast.success('Point d’avancement enregistré');
  };
  const update = async (r: ProgressReportSummary, d: Draft & { weather: WeatherLevel }) => {
    await call('report.update', { id: r.id, weather: d.weather, weatherNote: d.weatherNote, rev: r.rev });
    setEditing(null);
    toast.success('Météo modifiée');
  };

  /** Sections facultatives que le compte lit (droits lus sans trace) : le serveur ne lit que celles-là. */
  const permittedSections = async (): Promise<ReportSection[]> => {
    const out: ReportSection[] = [];
    if ((await permissionFor('risks.register', projectId)) === 'yes') out.push('risks');
    if ((await permissionFor('finance.budget', projectId)) === 'yes') out.push('budget');
    if ((await permissionFor('baselines.compare', projectId)) === 'yes') out.push('baseline');
    return out;
  };
  const [exportError, setExportError] = useState<ApiError | null>(null);
  /** Fichier du rapport d'un point (Word, PDF ou diaporama), au chemin choisi dans la fenêtre du système. */
  const exportFile = async (r: ProgressReportSummary, kind: ExportKind) => {
    setExportError(null);
    const k = EXPORT_KINDS[kind];
    try {
      const target = await call('shell.chooseSaveTarget', {
        title: `${k.title} du point du ${formatDateFr(r.reportDate)}`,
        defaultPath: `${portableFileName(`${k.stem} ${ctx.project.name} ${r.reportDate}`, k.fallback, 120)}.${k.extension}`,
        filters: [{ name: k.filter.name, extensions: [...k.filter.extensions] }],
      });
      if (!target) return;
      const params = { projectId, reportId: r.id, targetPath: target.path, overwrite: target.replaceConfirmed, sections: await permittedSections() };
      const done = await call(k.method, params);
      toast.success(`${k.done} enregistré : ${done.written.path}`);
    } catch (e) {
      setExportError(e as ApiError);
    }
  };

  const rows = list.data;
  return (
    <div className="reports-tab" data-testid="reports-tab">
      <div className="reports-toolbar">
        <h2>Points d’avancement</h2>
        {rights?.create && !creating && (
          <Button variant="primary" onClick={() => setCreating(true)}>
            Nouveau point
          </Button>
        )}
      </div>
      <p className="small muted" role="note">
        La météo est choisie par la personne qui fait le point ; le produit ne la calcule pas. Les retards et l’avancement restent au tableau de bord.
      </p>
      {creating && (
        <ReportForm
          initial={{ reportDate: toIsoDate(new Date()), weather: null, weatherNote: '' }}
          withDate
          submitLabel="Enregistrer le point"
          onSubmit={create}
          onCancel={() => setCreating(false)}
        />
      )}
      {list.error && <ErrorBanner error={list.error} />}
      {exportError && <ErrorBanner error={exportError} />}
      {rows === undefined ? (
        !list.error && <Spinner />
      ) : rows === null ? (
        <p className="muted small">Vous ne pouvez pas lire les points d’avancement de ce projet.</p>
      ) : rows.length === 0 ? (
        <EmptyState title="Aucun point d’avancement.">{rights?.create ? 'Faites un premier point pour poser la météo du projet.' : null}</EmptyState>
      ) : (
        <ul className="report-list">
          {rows.map((r) => (
            <li key={r.id} className="card report-entry" data-report-date={r.reportDate}>
              <div className="report-head">
                <strong>{formatDateFr(r.reportDate)}</strong> <WeatherTag level={r.weather} />
                <span className="small muted"> · {r.updatedBy}</span>
                {r.historyIncomplete && <Badge>Historique incomplet</Badge>}
              </div>
              {r.historyIncomplete && (
                <p className="small muted" role="note" data-report="historique-incomplet">
                  Ce point a été enregistré sans ses retards, risques, décisions et écarts du jour du point : ses rapports laissent ces parties à compléter, sans reprendre celles d’aujourd’hui.
                </p>
              )}
              {editing === r.id ? (
                <ReportForm
                  initial={{ reportDate: r.reportDate, weather: r.weather, weatherNote: r.weatherNote }}
                  withDate={false}
                  submitLabel="Enregistrer la météo"
                  onSubmit={(d) => update(r, d)}
                  onCancel={() => setEditing(null)}
                />
              ) : (
                <>
                  {r.weatherNote && <p className="weather-note">{r.weatherNote}</p>}
                  <div className="reports-actions">
                    {rights?.update && (
                      <Button size="sm" variant="ghost" onClick={() => setEditing(r.id)} aria-label={`Modifier la météo du point du ${formatDateFr(r.reportDate)}`}>
                        Modifier la météo
                      </Button>
                    )}
                    {/* Tranche l3-1 (L3.8-a) : sur chaque point ; « Communications » s'ouvre sur ce point, et sur lui seul. */}
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        prepareReportOf(projectId, r.id);
                        ctx.showTab('communications');
                      }}
                      aria-label={`Préparer le rapport du point du ${formatDateFr(r.reportDate)}`}
                    >
                      Préparer le rapport
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => void exportFile(r, 'word')} aria-label={`Exporter en Word le rapport du point du ${formatDateFr(r.reportDate)}`}>
                      Exporter en Word
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => void exportFile(r, 'pdf')} aria-label={`Exporter en PDF le rapport du point du ${formatDateFr(r.reportDate)}`}>
                      Exporter en PDF
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => void exportFile(r, 'deck')} aria-label={`Exporter le diaporama de comité du point du ${formatDateFr(r.reportDate)}`}>
                      Exporter le diaporama
                    </Button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
