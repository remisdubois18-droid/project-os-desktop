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
 * ce point (paramètre d'ouverture de l'onglet, tranche l3-1b, L3.8-a ; Demande BAO-7-D6) ; un point sans valeurs figées porte la mention « Historique
 * incomplet » (L3.8-h) : ses rapports ne reprennent rien de la date du jour.
 *
 * MANDAT-AUTONOMIE, tranche l3-4 (D-288 ; L3.7-b, L3.8-d, S31) : « Nouveau point » propose de lier des **pièces** (documents du
 * projet que le compte lit, par identifiant, sans copie) ; « Voir la photographie » montre, sous le titre « Photographie du
 * JJ/MM/AAAA », les indicateurs de comité gardés au jour du point (valeur, unité, date d'arrêté, règle, exclusions, sources lisibles)
 * et ses pièces, distincts du pilotage du jour (tableau de bord, « Aujourd'hui »).
 *
 * MANDAT-AUTONOMIE, tranche l3-4b (D-288 ; L3.8-e, L3.8-d, S31) : « Diffuser… » (geste explicite, `DiffuseDialog`) range l'export du
 * point dans les documents du projet et le rattache au point ; la photographie montre ses **éditions diffusées** (consultables dans
 * la visionneuse commune, `documents.viewVersion`, seulement si le compte peut l'appeler) et ses **pièces ajoutées après le point**
 * (« Ajouter des pièces… », distinctes des pièces figées). Diffuser n'est pas approuver (Q16).
 */
import { useId, useState } from 'react';
import { REPORT_NOTE_MAX, REPORT_PIECES_MAX, WEATHER_LEVELS, type ProgressReportSummary, type ReportEdition, type WeatherLevel } from '../../../core/contracts/api/reports';
import type { MethodDefinition } from '../../../core/contracts/method';
import { formatDateFr, toIsoDate } from '../../../core/domain/dates';
import { ADDED_PIECES_TITLE, HISTORY_INCOMPLETE, photographTitle, pieceLines, removedEditionsText, WEATHER_DISPLAY } from '../../../core/reports';
import { call, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { callIfAllowed } from '../../components/permissions';
import { useToast } from '../../components/toast';
import { Badge, Button, EmptyState, ErrorBanner, FormField, Spinner } from '../../components/ui';
import { ViewerContentView, ViewerFrame } from '../../components/viewer/DocumentViewer';
import { isPresentationName } from '../../components/viewer/viewer-text';
import { typesWithTrait } from '../../../core/domain/method-model';
import { projectWritable } from '../../../core/domain/project-writable';
import type { ProjectContext } from '../types';
import { concernsReports, permittedSections, useReportRights, type ReportRights } from './data';
import { carrierAllowed, DiffuseDialog } from './DiffuseDialog';
import { carrierTitlesOf, chooseTarget, editionLine, EXPORT_KINDS, readCarriers, type Caller, type ExportKind } from './diffuse-steps';
import { WeatherTag } from './Weather';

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
function PiecesChoice({
  projectId,
  value,
  onChange,
  exclude,
  max = REPORT_PIECES_MAX,
}: {
  projectId: string;
  value: string[];
  onChange(v: string[]): void;
  /** Tranche l3-4b : documents déjà liés au point (pièces figées ou déjà ajoutées), non proposés. */
  exclude?: ReadonlySet<string>;
  /** Pièces encore possibles (tranche l3-4b : `REPORT_PIECES_MAX` moins celles déjà liées). */
  max?: number;
}) {
  const docs = useQuery(() => callIfAllowed('documents.list', { projectId }, projectId), [projectId]);
  const list = docs.data?.filter((d) => !exclude?.has(d.item.id)) ?? docs.data;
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
          <p className="small muted">Facultatif. Le point garde un lien vers chaque document choisi et le numéro de sa version courante, sans copier son contenu ({max} au plus).</p>
          {list.map((d) => (
            <label key={d.item.id} className="report-piece-option">
              <input
                type="checkbox"
                checked={value.includes(d.item.id)}
                disabled={!value.includes(d.item.id) && value.length >= max}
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
function PointPhotograph({ reportId, projectId, rights }: { reportId: string; projectId: string; rights: ReportRights | null }) {
  const got = useQuery(() => call('report.get', { id: reportId }), [reportId], concernsReports(projectId));
  const [viewing, setViewing] = useState<ReportEdition | null>(null);
  const [adding, setAdding] = useState(false);
  if (got.error) return <ErrorBanner error={got.error} />;
  if (!got.data) return <Spinner />;
  const set = got.data.indicators ?? null;
  const pieces = pieceLines(got.data.frozen?.pieces, got.data.frozen?.piecesRemoved);
  const annex = got.data.annex;
  const added = pieceLines(annex?.addedPieces, annex?.addedPiecesRemoved);
  const editions = annex?.editions ?? [];
  const linked = new Set([...(got.data.frozen?.pieces ?? []).map((x) => x.id), ...(annex?.addedPieces ?? []).map((x) => x.id)]);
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
      {/* Tranche l3-4b (L3.8-d) : pièces ajoutées après le point, distinctes des pièces figées à sa création. */}
      <h4>{ADDED_PIECES_TITLE}</h4>
      {added.length === 0 ? (
        <p className="small muted" data-report-added-pieces="none">
          Aucune pièce ajoutée après le point que votre compte puisse lire.
        </p>
      ) : (
        <ul data-report-added-pieces="">
          {added.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
      )}
      {rights?.addPieces &&
        (adding ? (
          <AddPiecesForm report={got.data} linked={linked} onDone={() => setAdding(false)} />
        ) : (
          <Button size="sm" variant="ghost" onClick={() => setAdding(true)}>
            Ajouter des pièces…
          </Button>
        ))}
      {/* Tranche l3-4b (L3.8-e) : éditions diffusées, gardées avec le point et consultables. */}
      <h4>Éditions diffusées</h4>
      {editions.length === 0 && !annex?.editionsRemoved ? (
        <p className="small muted" data-report-editions="none">
          Aucune édition diffusée de ce point que votre compte puisse lire.
        </p>
      ) : (
        <ul data-report-editions="">
          {editions.map((e) => (
            <li key={e.versionId} data-edition={e.version}>
              {editionLine(e)}{' '}
              <Button size="sm" variant="ghost" onClick={() => setViewing(e)} aria-label={`Consulter l’édition diffusée, version ${e.version}`}>
                Consulter
              </Button>
            </li>
          ))}
          {annex?.editionsRemoved ? <li data-editions-removed="">{removedEditionsText(annex.editionsRemoved)}</li> : null}
        </ul>
      )}
      {viewing && <EditionViewer projectId={projectId} edition={viewing} onClose={() => setViewing(null)} />}
    </section>
  );
}

/**
 * Visionneuse d'une édition diffusée (tranche l3-4b) : la visionneuse commune, octets de **cette** version (`documents.viewVersion`),
 * appelée seulement si le compte peut l'appeler (`callIfAllowed` : aucun refus inscrit) ; sinon, dit.
 */
function EditionViewer({ projectId, edition, onClose }: { projectId: string; edition: ReportEdition; onClose(): void }) {
  const view = useQuery(() => callIfAllowed('documents.viewVersion', { documentId: edition.documentId, versionId: edition.versionId }, projectId), [edition.documentId, edition.versionId, projectId]);
  const [failed, setFailed] = useState<string | null>(null);
  return (
    <ViewerFrame title={`Édition diffusée — ${edition.fileName} (version ${edition.version})`} onClose={onClose}>
      {view.error ? (
        <ErrorBanner error={view.error} />
      ) : view.data === undefined ? (
        <Spinner />
      ) : view.data === null ? (
        <p className="small muted" role="note">
          Votre compte ne peut pas ouvrir ce document dans Project OS.
        </p>
      ) : failed ? (
        <ErrorBanner error={{ message: failed }} />
      ) : (
        <ViewerContentView content={view.data} presentation={isPresentationName(edition.fileName)} alt={edition.fileName} onError={setFailed} />
      )}
    </ViewerFrame>
  );
}

/**
 * Pièces ajoutées après le point (tranche l3-4b, L3.8-d) : documents du projet que le compte lit, hors pièces déjà liées ; le point
 * est relu (révision, météo et commentaire) puis changé par `report.update`, en ajout seul. Refus (document supprimé…) : dit.
 */
function AddPiecesForm({ report, linked, onDone }: { report: { id: string; projectId: string }; linked: ReadonlySet<string>; onDone(): void }) {
  const [value, setValue] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | { message: string } | null>(null);
  const toast = useToast();
  const submit = async () => {
    if (value.length === 0) {
      setError({ message: 'Cochez au moins une pièce à ajouter.' });
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const cur = await call('report.get', { id: report.id });
      await call('report.update', { id: report.id, weather: cur.weather, weatherNote: cur.weatherNote, rev: cur.rev, addedPieces: value });
      toast.success(value.length === 1 ? 'Pièce ajoutée au point' : 'Pièces ajoutées au point');
      onDone();
    } catch (e) {
      setError(e as ApiError);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form
      className="card report-form"
      aria-label="Ajouter des pièces au point"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <PiecesChoice projectId={report.projectId} value={value} onChange={setValue} exclude={linked} max={Math.max(0, REPORT_PIECES_MAX - linked.size)} />
      {error && <ErrorBanner error={error} />}
      <div className="reports-actions">
        <Button variant="primary" type="submit" disabled={busy}>
          Ajouter les pièces
        </Button>
        <Button onClick={onDone} disabled={busy}>
          Annuler
        </Button>
      </div>
    </form>
  );
}

/**
 * Fenêtre « Diffuser… » ouverte sur un point : l'annexe lue par le compte et les documents qui acceptent encore une version
 * (`documents.list` : ni archivés ni supprimés ; droit exigé par le bouton) disent où ranger (nouvelle version ou nouveau document).
 * Tranche l3-5b : les éléments de ces documents donnent les porteurs d'un document attendu, relus (`documents.get`) avant tout export,
 * seulement avec les droits de les lire et d'y importer une version (lus sans trace ; lecture des droits en échec : aucun porteur, le
 * chemin par défaut reste ouvert). Relance 1 (B1) : les titres des porteurs listés, quels que soient les droits, disent si la dernière
 * édition d'un format est dans un porteur.
 */
function DiffuseFor({ projectId, projectName, def, report, onClose }: { projectId: string; projectName: string; def: MethodDefinition; report: ProgressReportSummary; onClose(): void }) {
  const got = useQuery(() => call('report.get', { id: report.id }), [report.id]);
  const docs = useQuery(async () => {
    const list = await call('documents.list', { projectId });
    const carriers = await readCarriers(call as Caller, def, list, await carrierAllowed(projectId));
    return { list, carriers, titles: carrierTitlesOf(def, list) };
  }, [projectId, def]);
  const error = got.error ?? docs.error;
  if (error) return <ErrorBanner error={error} />;
  if (!got.data || !docs.data) return <Spinner />;
  const versionable = new Set(docs.data.list.filter((d) => !d.archived && !d.item.deletedAt).map((d) => d.item.id));
  return <DiffuseDialog projectId={projectId} projectName={projectName} def={def} report={report} annex={got.data.annex} versionable={versionable} carriers={docs.data.carriers} carrierTitles={docs.data.titles} onClose={onClose} caller={call as Caller} />;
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

/** Tranche seance-points (L2bis-A1) : ouvre « Réunions » pour préparer la réunion de comité depuis ce point. */
export function prepareMeetingFromPoint(ctx: Pick<ProjectContext, 'showTab'>, reportId: string): void {
  ctx.showTab('meetings', { reportId });
}

/**
 * Bouton « Préparer la réunion de comité… » d'un point : offert seulement si la méthode a un type de réunion et que le projet est
 * modifiable (la réunion peut devoir être créée). Les droits fins restent contrôlés par l'onglet « Réunions » et le serveur.
 */
export function PrepareMeetingAction({ ctx, reportId, reportDate }: { ctx: ProjectContext; reportId: string; reportDate: string }) {
  // Méthode inconnue (contexte partiel) : aucun bouton plutôt qu'une supposition.
  const def = ctx.method?.definition;
  if (!def || typesWithTrait(def, 'meeting').length === 0 || !projectWritable(ctx.project)) return null;
  return (
    <Button size="sm" variant="ghost" onClick={() => prepareMeetingFromPoint(ctx, reportId)} aria-label={`Préparer la réunion de comité du point du ${formatDateFr(reportDate)}`}>
      Préparer la réunion de comité…
    </Button>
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
  const [diffusing, setDiffusing] = useState<ProgressReportSummary | null>(null);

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

  const [exportError, setExportError] = useState<ApiError | null>(null);
  /** Fichier du rapport d'un point (Word, PDF ou diaporama), au chemin choisi dans la fenêtre du système. */
  const exportFile = async (r: ProgressReportSummary, kind: ExportKind) => {
    setExportError(null);
    const k = EXPORT_KINDS[kind];
    try {
      const target = await chooseTarget(call as Caller, kind, ctx.project.name, r);
      if (!target) return;
      const params = { projectId, reportId: r.id, targetPath: target.path, overwrite: target.replaceConfirmed, sections: await permittedSections(projectId) };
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
                    {/* Tranches l3-1 et l3-1b (L3.8-a) : sur chaque point ; « Communications » s'ouvre sur ce point, et sur lui seul. */}
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => ctx.showTab('communications', { reportId: r.id })}
                      aria-label={`Préparer le rapport du point du ${formatDateFr(r.reportDate)}`}
                    >
                      Préparer le rapport
                    </Button>
                    <PrepareMeetingAction ctx={ctx} reportId={r.id} reportDate={r.reportDate} />
                    <Button size="sm" variant="ghost" onClick={() => void exportFile(r, 'word')} aria-label={`Exporter en Word le rapport du point du ${formatDateFr(r.reportDate)}`}>
                      Exporter en Word
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => void exportFile(r, 'pdf')} aria-label={`Exporter en PDF le rapport du point du ${formatDateFr(r.reportDate)}`}>
                      Exporter en PDF
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => void exportFile(r, 'deck')} aria-label={`Exporter le diaporama de comité du point du ${formatDateFr(r.reportDate)}`}>
                      Exporter le diaporama
                    </Button>
                    {/* Tranche l3-4b (L3.8-e) : geste explicite, seulement avec les droits de changer le point et de ranger un document. */}
                    {rights?.diffuse && (
                      <Button size="sm" variant="ghost" onClick={() => setDiffusing(r)} aria-label={`Diffuser le rapport du point du ${formatDateFr(r.reportDate)}`}>
                        Diffuser…
                      </Button>
                    )}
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
                  {shown === r.id && <PointPhotograph reportId={r.id} projectId={projectId} rights={rights} />}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {diffusing && (
        <DiffuseFor
          projectId={projectId}
          projectName={ctx.project.name}
          def={ctx.method.definition}
          report={diffusing}
          onClose={() => {
            setDiffusing(null);
            setShown(diffusing.id);
          }}
        />
      )}
    </div>
  );
}
