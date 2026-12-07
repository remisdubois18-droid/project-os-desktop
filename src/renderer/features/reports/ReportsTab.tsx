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
 *
 * MANDAT-AUTONOMIE, tranche l3-4 (D-288 ; L3.7-b, L3.8-d, S31) : « Nouveau point » propose de lier des **pièces** (documents du
 * projet que le compte lit, par identifiant, sans copie) ; « Voir la photographie » montre, sous le titre « Photographie du
 * JJ/MM/AAAA », les indicateurs de comité gardés au jour du point (valeur, unité, date d'arrêté, règle, exclusions, sources lisibles)
 * et ses pièces, distincts du pilotage du jour (tableau de bord, « Aujourd'hui »).
 */
import { useId, useState } from 'react';
import { REPORT_NOTE_MAX, REPORT_PIECES_MAX, WEATHER_LEVELS, type ProgressReportSummary, type WeatherLevel } from '../../../core/contracts/api/reports';
import { formatDateFr, toIsoDate } from '../../../core/domain/dates';
import { HISTORY_INCOMPLETE, photographTitle, pieceLines, WEATHER_DISPLAY } from '../../../core/reports';
import { call, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { callIfAllowed, permissionFor } from '../../components/permissions';
import { portableFileName } from '../../../core/domain/archive-paths';
import type { ReportSection } from '../../../core/contracts/api/reports';
import { useToast } from '../../components/toast';
import { Badge, Button, EmptyState, ErrorBanner, FormField, Spinner } from '../../components/ui';
import { prepareReportOf, type ProjectContext } from '../types';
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
  /** Tranche l3-4 (L3.8-d) : pièces choisies (identifiants de documents du projet), à la création seulement. */
  pieces?: string[];
}

/**
 * Pièces du point (tranche l3-4, L3.8-d) : documents du projet que le compte lit (`documents.list` lu seulement si permis, sans
 * trace), cochés par la personne ; liés par identifiant, aucun contenu copié. Sans droit de lecture des documents : dit.
 * Relecture R1 : une pièce cochée qui n'est plus listée (document supprimé, droit retiré, pendant que le formulaire est ouvert)
 * reste montrée, cochée, avec ce qui lui arrive : la personne la décoche et enregistre, sans perdre sa météo ni son commentaire.
 */
function PiecesChoice({ projectId, value, onChange }: { projectId: string; value: string[]; onChange(v: string[]): void }) {
  const docs = useQuery(() => callIfAllowed('documents.list', { projectId }, projectId), [projectId]);
  const list = docs.data;
  // Libellés déjà vus : ceux d'une pièce cochée qui disparaît de la liste (jamais lus ailleurs).
  const [seen, setSeen] = useState<ReadonlyMap<string, string>>(new Map());
  const label = (d: NonNullable<typeof list>[number]) => `${d.item.ref ? `${d.item.ref} — ` : ''}${d.item.title}`;
  const listed = new Set((list ?? []).map((d) => d.item.id));
  const gone = list === undefined || docs.error ? [] : value.filter((id) => !listed.has(id));
  const toggle = (id: string, checked: boolean) => onChange(checked ? [...value, id] : value.filter((x) => x !== id));
  return (
    <fieldset className="report-pieces-choice" data-testid="report-pieces-choice">
      <legend>Pièces du point</legend>
      {docs.error ? (
        <ErrorBanner error={docs.error} />
      ) : list === undefined ? (
        <Spinner />
      ) : list === null ? (
        <p className="small muted">Votre compte ne lit pas les documents du projet : aucune pièce ne peut être liée.</p>
      ) : list.length === 0 ? (
        <p className="small muted">Aucun document dans le projet.</p>
      ) : (
        <>
          <p className="small muted">Facultatif. Le point garde un lien vers chaque document choisi et le numéro de sa version courante, sans copier son contenu ({REPORT_PIECES_MAX} au plus).</p>
          {list.map((d) => (
            <label key={d.item.id} className="report-piece-option">
              <input
                type="checkbox"
                checked={value.includes(d.item.id)}
                disabled={!value.includes(d.item.id) && value.length >= REPORT_PIECES_MAX}
                onChange={(e) => {
                  if (e.target.checked && !seen.has(d.item.id)) setSeen(new Map(seen).set(d.item.id, label(d)));
                  toggle(d.item.id, e.target.checked);
                }}
              />{' '}
              {label(d)} <span className="small muted">({d.currentVersion === null ? 'sans version' : `version ${d.currentVersion}`})</span>
            </label>
          ))}
        </>
      )}
      {gone.map((id) => (
        <label key={id} className="report-piece-option" data-piece-gone="">
          <input type="checkbox" checked onChange={(e) => toggle(id, e.target.checked)} /> {seen.get(id) ?? 'Pièce cochée'}{' '}
          <span className="small">— n’est plus un document que votre compte lit dans ce projet (supprimé, ou droit retiré) : décochez-la pour enregistrer le point.</span>
        </label>
      ))}
    </fieldset>
  );
}

/**
 * Photographie d'un point (tranche l3-4, L3.7-b, L3.8-d, S31) : indicateurs de comité au jour du point et pièces, tels que le serveur
 * les rend au lecteur (`report.get`). Rien n'est recalculé ici ; une valeur absente dit pourquoi.
 */
function PointPhotograph({ reportId }: { reportId: string }) {
  const got = useQuery(() => call('report.get', { id: reportId }), [reportId]);
  if (got.error) return <ErrorBanner error={got.error} />;
  if (!got.data) return <Spinner />;
  const set = got.data.indicators ?? null;
  const pieces = pieceLines(got.data.frozen?.pieces, got.data.frozen?.piecesRemoved);
  return (
    <section className="report-photograph" data-testid="report-photograph" aria-label="Photographie du point">
      {set === null ? (
        <p className="small muted" role="note">{HISTORY_INCOMPLETE}</p>
      ) : (
        <>
          <h3 data-photograph-title="">{photographTitle(set.asOf)}</h3>
          <p className="small muted" role="note">
            Valeurs arrêtées au jour du point et gardées telles quelles : une correction ultérieure des données ne les change pas. Le pilotage du jour se lit au tableau de bord.
          </p>
          <dl className="report-indicators">
            {set.indicators.map((i) => (
              <div key={i.key} data-indicator={i.key}>
                <dt>{i.label}</dt>
                <dd>
                  <strong data-indicator-value="">{i.value === null ? 'Non disponible' : i.detail ? `${i.value} (${i.detail})` : i.value}</strong>
                  {i.value === null && i.missing && <span className="small muted"> — {i.missing}</span>}
                  <div className="small muted" data-indicator-meta="">
                    Unité : {i.unit} · Arrêté au {formatDateFr(i.asOf)} · Règle : {i.rule} · Exclusions : {i.exclusions.length > 0 ? i.exclusions.join(', ') : 'aucune'} · Sources : {i.sources.join(', ')}
                  </div>
                </dd>
              </div>
            ))}
          </dl>
          {set.notes.length > 0 && (
            <ul className="small muted" data-indicator-notes="">
              {set.notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          )}
        </>
      )}
      <h4>Pièces du point</h4>
      {pieces.length === 0 ? (
        <p className="small muted" data-report-pieces="none">Aucune pièce liée à ce point que votre compte puisse lire.</p>
      ) : (
        <ul data-report-pieces="">
          {pieces.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
      )}
    </section>
  );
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
  piecesOf,
}: {
  initial: Draft;
  withDate: boolean;
  /** Projet dont on peut lier les documents (nouveau point seulement) ; absent : pas de choix de pièces. */
  piecesOf?: string;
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
      {piecesOf && <PiecesChoice projectId={piecesOf} value={d.pieces ?? []} onChange={(pieces) => setD({ ...d, pieces })} />}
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
  const [shown, setShown] = useState<string | null>(null);

  const create = async (d: Draft & { weather: WeatherLevel }) => {
    const pieces = d.pieces ?? [];
    await call('report.create', { projectId, reportDate: d.reportDate, weather: d.weather, weatherNote: d.weatherNote, ...(pieces.length > 0 ? { pieces } : {}) });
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
          initial={{ reportDate: toIsoDate(new Date()), weather: null, weatherNote: '', pieces: [] }}
          withDate
          piecesOf={projectId}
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
                    {/* Tranche l3-4 (S31) : la photographie du point, distincte du pilotage du jour. */}
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-expanded={shown === r.id}
                      onClick={() => setShown(shown === r.id ? null : r.id)}
                      aria-label={`${shown === r.id ? 'Masquer' : 'Voir'} la photographie du point du ${formatDateFr(r.reportDate)}`}
                    >
                      {shown === r.id ? 'Masquer la photographie' : 'Voir la photographie'}
                    </Button>
                  </div>
                  {shown === r.id && <PointPhotograph reportId={r.id} />}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
