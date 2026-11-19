/**
 * Onglet « Points d'avancement » (BAO-7, UC-15) : liste datée des points (météo, commentaire, auteur), « Nouveau point » et
 * « Modifier la météo ». La météo est **choisie par la personne** : le produit ne propose aucun niveau calculé ; il montre à
 * côté les retards et l'avancement du tableau de bord. Boutons absents sans droit (`readProjectRights`, sans trace).
 */
import { useId, useState } from 'react';
import { REPORT_NOTE_MAX, WEATHER_LEVELS, type ProgressReportSummary, type WeatherLevel } from '../../../core/contracts/api/reports';
import { formatDateFr, toIsoDate } from '../../../core/domain/dates';
import { WEATHER_DISPLAY } from '../../../core/reports';
import { call, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { callIfAllowed } from '../../components/permissions';
import { useToast } from '../../components/toast';
import { Button, EmptyState, ErrorBanner, FormField, Spinner } from '../../components/ui';
import type { ProjectContext } from '../types';
import { concernsReports, useReportRights } from './data';
import { WeatherTag } from './Weather';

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
              </div>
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
                  {rights?.update && (
                    <Button size="sm" variant="ghost" onClick={() => setEditing(r.id)} aria-label={`Modifier la météo du point du ${formatDateFr(r.reportDate)}`}>
                      Modifier la météo
                    </Button>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
