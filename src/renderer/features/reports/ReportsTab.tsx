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
 *
 * MANDAT-AUTONOMIE, tranche b3-notes (D-288 ; L2bis-B4, B5, B6, B8, B10) : « Notes et images du diaporama… » ouvre, sous le point, les
 * choix du diaporama de ce point : notes de l'orateur par diapositive (et, sur demande, la provenance des données), frise des jalons du
 * point, graphique du budget du tableau de bord, photo et schéma du projet. Ces choix servent à « Exporter le diaporama » et au format
 * diaporama de « Diffuser… » de ce point (passés à `report.exportDeck`, paramètre `deck`) ; sans choix, le diaporama d'avant. Les
 * images sont faites ici (SVG du noyau ou fichier choisi), ré-encodées par la fenêtre (aucune métadonnée), puis contrôlées par la règle
 * du tableau blanc (`inspectWhiteboardImage`) ; une image refusée est nommée avec sa raison (format, taille).
 * Tranche b3-editeur (choix provisoire de la coordination, question 1 de b3-notes) : les choix sont **gardés avec le point**
 * (`report.update`, paramètre `deck`) à la fermeture du panneau, avant un export ou une diffusion, et relus à l'ouverture
 * (`report.get`) ; le serveur les sert aussi quand l'écran n'en envoie pas. Un point diffusé en diaporama garde ceux de sa diffusion :
 * le panneau les montre en lecture seule (le diaporama diffusé se corrige dans « Documents », « Modifier dans Project OS »).
 */
import { useEffect, useId, useRef, useState } from 'react';
import {
  REPORT_DECK_IMAGES_MAX,
  REPORT_DECK_NOTE_MAX,
  REPORT_DECK_SLIDE_KEYS,
  REPORT_NOTE_MAX,
  REPORT_PIECES_MAX,
  WEATHER_LEVELS,
  type ProgressReportSummary,
  type ReportDeckOptions,
  type ReportDeckSlideKey,
  type ReportEdition,
  type WeatherLevel,
} from '../../../core/contracts/api/reports';
import { diagramSvg, inspectWhiteboardImage, stripJpegColorProfile, whiteboardImageBase64, WHITEBOARD_IMAGE_LIMITS } from '../../../core/diagrams';
import { budgetCockpitChartModel, chartSvg, chartTable } from '../../../core/documents/chart-svg';
import { plural } from '../../../core/domain/text';
import type { MethodDefinition } from '../../../core/contracts/method';
import { formatDateFr, toIsoDate } from '../../../core/domain/dates';
import { ADDED_PIECES_TITLE, HISTORY_INCOMPLETE, photographTitle, pieceLines, removedEditionsText, REPORT_DECK_SLIDE_LABELS, WEATHER_DISPLAY } from '../../../core/reports';
import { call, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { useFormDraft } from '../../components/leave-guard';
import { askConfirm } from '../../components/confirm-dialog';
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
  const docs = useQuery(() => call('documents.list', { projectId }), [projectId]);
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
 * lue par `call` ; une lecture impossible est dite.
 */
function EditionViewer({ projectId, edition, onClose }: { projectId: string; edition: ReportEdition; onClose(): void }) {
  const view = useQuery(() => call('documents.viewVersion', { documentId: edition.documentId, versionId: edition.versionId }), [edition.documentId, edition.versionId, projectId]);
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
function DiffuseFor({
  projectId,
  projectName,
  def,
  report,
  deck,
  onClose,
}: {
  projectId: string;
  projectName: string;
  def: MethodDefinition;
  report: ProgressReportSummary;
  /** Tranche b3-notes : choix du diaporama de ce point, passés à l'export quand le format diffusé est le diaporama. */
  deck: ReportDeckOptions | undefined;
  onClose(): void;
}) {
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
  return <DiffuseDialog projectId={projectId} projectName={projectName} def={def} report={report} annex={got.data.annex} versionable={versionable} carriers={docs.data.carriers} carrierTitles={docs.data.titles} onClose={onClose} caller={withDeck(call as Caller, deck)} />;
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
  // RCI-05 (audit du 21/12/2026) : commentaire ou météo saisis, puis départ vers une autre rubrique : confirmation demandée.
  const draft = useFormDraft<Draft>(initial);
  const d = draft.value;
  const setD = draft.set;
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
      draft.reset();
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

/* ------------------------------------------------------------------ tranche b3-notes : notes et images du diaporama */

/** Image choisie pour le diaporama d'un point : déjà ré-encodée et contrôlée (base64 canonique). */
interface DeckImageDraft {
  id: number;
  after: ReportDeckSlideKey;
  title: string;
  alt: string;
  caption: string;
  data: string;
}
/** Choix du diaporama d'un point (en mémoire de l'écran). */
export interface DeckDraft {
  provenanceNotes: boolean;
  notes: Partial<Record<ReportDeckSlideKey, string>>;
  milestones: boolean;
  images: DeckImageDraft[];
}
const EMPTY_DECK: DeckDraft = { provenanceNotes: false, notes: {}, milestones: false, images: [] };

/** Brouillon de l'écran à partir des choix gardés avec le point (tranche b3-editeur) ; aucun choix : brouillon vide. */
export function deckDraftOf(o: ReportDeckOptions | undefined): DeckDraft {
  if (!o) return EMPTY_DECK;
  return {
    provenanceNotes: o.provenanceNotes === true,
    notes: Object.fromEntries((o.notes ?? []).map((n) => [n.slide, n.text])),
    milestones: o.milestones === true,
    images: (o.images ?? []).map((i) => ({ id: nextImageId++, after: i.after, title: i.title, alt: i.alt, caption: i.caption ?? '', data: i.data })),
  };
}

/** Forme comparée des choix (ce qui est envoyé au serveur) : `null` sans choix. */
export const deckKey = (d: DeckDraft | undefined): string | null => {
  const p = deckParams(d);
  return p ? JSON.stringify(p) : null;
};

/** Paramètre `deck` de `report.exportDeck` ; aucun choix : absent (le diaporama d'avant). */
export function deckParams(d: DeckDraft | undefined): ReportDeckOptions | undefined {
  if (!d) return undefined;
  const notes = REPORT_DECK_SLIDE_KEYS.flatMap((slide) => (d.notes[slide]?.trim() ? [{ slide, text: d.notes[slide]! }] : []));
  if (!d.provenanceNotes && notes.length === 0 && !d.milestones && d.images.length === 0) return undefined;
  return {
    ...(d.provenanceNotes ? { provenanceNotes: true } : {}),
    ...(notes.length > 0 ? { notes } : {}),
    ...(d.milestones ? { milestones: true } : {}),
    ...(d.images.length > 0 ? { images: d.images.map((i) => ({ after: i.after, title: i.title, alt: i.alt, ...(i.caption.trim() ? { caption: i.caption } : {}), data: i.data })) } : {}),
  };
}

/** Ce que portera le diaporama (phrase de l'écran), ou `null` sans choix. */
export function deckSummary(d: DeckDraft | undefined): string | null {
  const p = deckParams(d);
  if (!p) return null;
  const parts = [
    p.notes ? plural(p.notes.length, 'note de l’orateur', 'notes de l’orateur') : '',
    p.provenanceNotes ? 'provenance des données dans les notes' : '',
    p.milestones ? 'frise des jalons' : '',
    p.images ? plural(p.images.length, 'image', 'images') : '',
  ].filter(Boolean);
  return `Le diaporama de ce point sera exporté ou diffusé avec : ${parts.join(', ')}.`;
}

/** L'appel d'export du diaporama reçoit les choix du point (« Diffuser… » passe par ce même appel). */
export function withDeck(caller: Caller, deck: ReportDeckOptions | undefined): Caller {
  if (!deck) return caller;
  return ((method, params) => caller(method, (method === 'report.exportDeck' ? { ...(params as object), deck } : params) as never)) as Caller;
}

/** Côté le plus long d'une image du diaporama (photo réduite, graphique et schéma dessinés) : lisible sur une diapositive, loin de 1 Mio. */
export const DECK_IMAGE_SIDE = 1920;
const JPEG_QUALITY = 0.9;
const UNREADABLE = 'l’image n’a pas pu être lue par ce poste (fichier abîmé ou format non reconnu).';

/** Dessine une source décodée sur un canevas à la taille donnée et la ré-encode (aucune métadonnée), puis la règle du tableau blanc. */
async function encodeImage(source: CanvasImageSource, width: number, height: number, mime: 'image/png' | 'image/jpeg'): Promise<{ ok: true; data: string; mime: string; width: number; height: number } | { ok: false; problem: string }> {
  const canvas = globalThis.document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) return { ok: false, problem: UNREADABLE };
  context.fillStyle = 'white';
  context.fillRect(0, 0, width, height);
  context.drawImage(source, 0, 0, width, height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, mime === 'image/jpeg' ? JPEG_QUALITY : undefined));
  canvas.width = 0;
  canvas.height = 0;
  if (!blob) return { ok: false, problem: UNREADABLE };
  const raw = new Uint8Array(await blob.arrayBuffer());
  const bytes = mime === 'image/jpeg' ? stripJpegColorProfile(raw) : raw;
  const stored = inspectWhiteboardImage(bytes, 'stored');
  return stored.ok ? { ok: true, data: whiteboardImageBase64(bytes), mime: stored.mime, width: stored.width, height: stored.height } : { ok: false, problem: `après ré-encodage, ${stored.problem}` };
}

const fit = (w: number, h: number, max: number) => {
  const k = Math.min(1, max / Math.max(w, h));
  return { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) };
};

/** Image PNG d'un SVG du noyau (graphique, schéma), dessinée à `DECK_IMAGE_SIDE` points au plus (au double si petit). */
export async function svgImage(svg: string, width: number, height: number) {
  const image = new Image();
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error('Le dessin n’a pas pu être préparé pour l’image.'));
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
  const size = fit(width * 2, height * 2, DECK_IMAGE_SIDE);
  return encodeImage(image, size.width, size.height, 'image/png');
}

/**
 * Photo choisie sur le poste : contrôle d'entrée **unique** du tableau blanc (`inspectWhiteboardImage`, stade `input` : type jugé par
 * les octets, 1 Mio au plus, dimensions de l'en-tête bornées avant tout décodage), décodée par la fenêtre (orientation appliquée),
 * réduite à `DECK_IMAGE_SIDE` points de côté, ré-encodée dans son type (aucune métadonnée), contrôlée au rangement.
 */
export async function photoImage(file: { size: number; arrayBuffer(): Promise<ArrayBuffer> }): Promise<{ ok: true; data: string } | { ok: false; problem: string }> {
  // Taille jugée avant la lecture des octets (même phrase que la règle).
  if (file.size > WHITEBOARD_IMAGE_LIMITS.maxBytes) return { ok: false, problem: `l’image dépasse ${WHITEBOARD_IMAGE_LIMITS.maxBytes / 1024 / 1024} Mio.` };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const entry = inspectWhiteboardImage(bytes, 'input');
  if (!entry.ok) return entry;
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(new Blob([bytes.slice().buffer], { type: entry.mime }), { imageOrientation: 'from-image' });
  } catch {
    return { ok: false, problem: UNREADABLE };
  }
  try {
    const size = fit(bitmap.width, bitmap.height, DECK_IMAGE_SIDE);
    const encoded = await encodeImage(bitmap, size.width, size.height, entry.mime);
    if (!encoded.ok) return encoded;
    // Comme `prepareWhiteboardImage` : le résultat garde le type reçu et les dimensions dessinées, sinon il n'est pas admis.
    if (encoded.mime !== entry.mime || encoded.width !== size.width || encoded.height !== size.height) return { ok: false, problem: UNREADABLE };
    return { ok: true, data: encoded.data };
  } finally {
    bitmap.close();
  }
}

/**
 * Défaut d'une image du diaporama que le contrat refuserait sans la nommer (titre ou texte de remplacement vide) : dit avant tout
 * export ou toute diffusion, avec le rang et le titre de l'image ; `null` si rien ne manque.
 */
export function deckProblem(d: DeckDraft | undefined): string | null {
  for (const [k, i] of (d?.images ?? []).entries()) {
    const name = i.title.trim() ? `« ${i.title.trim()} »` : `n° ${k + 1}`;
    if (!i.title.trim()) return `Image ${name} du diaporama : titre de la diapositive attendu (« Notes et images du diaporama… »).`;
    if (!i.alt.trim()) return `Image ${name} du diaporama : texte de remplacement attendu (« Notes et images du diaporama… »).`;
  }
  return null;
}

let nextImageId = 1;

/**
 * Choix du diaporama d'un point (tranche b3-notes) : notes par diapositive, provenance, frise des jalons, images. Tout est facultatif ;
 * les choix sont gardés avec le point à la fermeture du panneau (tranche b3-editeur).
 */
function DeckChoices({ projectId, notKept = false, draft, update, onClose }: { projectId: string; notKept?: boolean; draft: DeckDraft; update(change: (d: DeckDraft) => DeckDraft): void; onClose(): void }) {
  // Mises à jour fonctionnelles : une image ajoutée après son encodage ne reprend pas un brouillon ancien (saisie gardée).
  const onChange = (d: Partial<DeckDraft>) => update((prev) => ({ ...prev, ...d }));
  const id = useId();
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [diagramId, setDiagramId] = useState('');
  const budget = useQuery(() => call('finance.budget', { projectId }), [projectId]);
  const diagrams = useQuery(() => call('documents.listDiagrams', { projectId }), [projectId]);
  const full = draft.images.length >= REPORT_DECK_IMAGES_MAX;
  const add = (img: Omit<DeckImageDraft, 'id'>) => update((prev) => ({ ...prev, images: [...prev.images, { ...img, id: nextImageId++ }] }));
  const patchImage = (n: number, patch: Partial<DeckImageDraft>) => update((prev) => ({ ...prev, images: prev.images.map((i) => (i.id === n ? { ...i, ...patch } : i)) }));
  const run = async (what: string, make: () => Promise<{ ok: true; data: string } | { ok: false; problem: string }>, image: Omit<DeckImageDraft, 'id' | 'data'>) => {
    setBusy(true);
    setProblem(null);
    try {
      const r = await make();
      if (r.ok) add({ ...image, data: r.data });
      else setProblem(`${what} refusé${what.startsWith('Photo') ? 'e' : ''} : ${r.problem}`);
    } catch (e) {
      setProblem(`${what} : ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };
  const chart = budget.data ? budgetCockpitChartModel(budget.data) : null;
  const addChart = () => {
    if (!chart) return;
    const drawing = chartSvg(chart);
    const table = chartTable(chart);
    const alt = `${chart.title} : ${table.rows.map((r) => r.join(' ')).join(' ; ')}`.slice(0, 300);
    void run('Graphique du budget', () => svgImage(drawing.svg, drawing.width, drawing.height), { after: 'avancement', title: 'Budget du projet', alt, caption: `Totaux du budget au ${formatDateFr(toIsoDate(new Date()))} (tableau de bord du jour, et non du point).` });
  };
  const addDiagram = () => {
    const d = diagrams.data?.find((x) => x.item.id === diagramId);
    if (!d) return;
    void run(`Schéma « ${d.item.title} »`, async () => {
      const read = await call('documents.readDiagram', { documentId: d.item.id });
      const drawing = diagramSvg(read.content, { title: read.title });
      return svgImage(drawing.svg, drawing.width, drawing.height);
    }, { after: 'echeances', title: `Schéma : ${d.item.title}`.slice(0, 200), alt: `Schéma « ${d.item.title} » du projet`.slice(0, 300), caption: '' });
  };
  return (
    <div className="card report-deck-choices" data-testid="report-deck-choices" role="group" aria-label="Notes et images du diaporama">
      <h3>Notes et images du diaporama</h3>
      {notKept ? (
        <p className="small" role="note" data-deck-not-kept="">
          Votre compte ne lit pas tout le projet et son budget : les notes et images gardées avec ce point ne vous sont pas montrées, et ces choix-ci ne sont pas gardés. Ils servent à « Exporter le diaporama » et au diaporama de « Diffuser… » tant que cet onglet reste ouvert.
        </p>
      ) : (
        <p className="small muted">Facultatif. Ces choix sont gardés avec le point (à la fermeture de ce panneau) ; ils servent à « Exporter le diaporama » et au diaporama de « Diffuser… » de ce point. Sans choix, le diaporama reste celui d’avant.</p>
      )}
      <fieldset>
        <legend>Notes de l’orateur</legend>
        <p className="small muted">Les notes voyagent avec le fichier diffusé ; elles ne sont pas montrées sur les diapositives.</p>
        <label>
          <input type="checkbox" checked={draft.provenanceNotes} onChange={(e) => onChange({ provenanceNotes: e.target.checked })} /> Ajouter dans les notes la provenance des données (date et origine de chaque diapositive)
        </label>
        {REPORT_DECK_SLIDE_KEYS.map((key) => (
          <FormField key={key} label={`Notes de la diapositive « ${REPORT_DECK_SLIDE_LABELS[key]} »`} htmlFor={`${id}-${key}`} hint={['indicateurs', 'jalons', 'pieces', 'pieces-ajoutees'].includes(key) ? 'Seulement si le diaporama contient cette diapositive.' : undefined}>
            <textarea id={`${id}-${key}`} rows={2} maxLength={REPORT_DECK_NOTE_MAX} value={draft.notes[key] ?? ''} onChange={(e) => update((prev) => ({ ...prev, notes: { ...prev.notes, [key]: e.target.value } }))} />
          </FormField>
        ))}
      </fieldset>
      <fieldset>
        <legend>Frise et images</legend>
        <label>
          <input type="checkbox" checked={draft.milestones} onChange={(e) => onChange({ milestones: e.target.checked })} /> Ajouter la frise des jalons du point (après « Prochaines échéances »)
        </label>
        <div className="reports-actions">
          {chart && chart.categories.length > 0 && (
            <Button size="sm" onClick={addChart} disabled={busy || full}>
              Ajouter le graphique du budget
            </Button>
          )}
          <label className="small">
            Ajouter une photo (PNG ou JPEG){' '}
            <input
              type="file"
              accept="image/png,image/jpeg"
              disabled={busy || full}
              aria-label="Ajouter une photo au diaporama"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                const name = file.name.replace(/\.[^.]+$/, '');
                void run(`Photo « ${file.name} »`, () => photoImage(file), { after: 'echeances', title: 'Photo du projet', alt: `Photo : ${name}`.slice(0, 300), caption: '' });
              }}
            />
          </label>
          {diagrams.data && diagrams.data.length > 0 && (
            <>
              <select aria-label="Schéma du projet à ajouter" value={diagramId} onChange={(e) => setDiagramId(e.target.value)}>
                <option value="">Choisir un schéma…</option>
                {diagrams.data.map((d) => (
                  <option key={d.item.id} value={d.item.id}>
                    {d.item.ref ? `${d.item.ref} — ` : ''}
                    {d.item.title}
                  </option>
                ))}
              </select>
              <Button size="sm" onClick={addDiagram} disabled={busy || full || !diagramId}>
                Ajouter le schéma
              </Button>
            </>
          )}
        </div>
        {full && <p className="small muted">{REPORT_DECK_IMAGES_MAX} images au plus dans un diaporama.</p>}
        {problem && (
          <p className="small" role="alert" data-deck-problem="">
            {problem}
          </p>
        )}
        {draft.images.map((img) => (
          <div key={img.id} className="report-deck-image" data-deck-image={img.title}>
            <FormField label="Titre de la diapositive" htmlFor={`${id}-t${img.id}`} required>
              <input id={`${id}-t${img.id}`} value={img.title} maxLength={200} onChange={(e) => patchImage(img.id, { title: e.target.value })} />
            </FormField>
            <FormField label="Texte de remplacement (lu par un lecteur d’écran)" htmlFor={`${id}-a${img.id}`} required>
              <input id={`${id}-a${img.id}`} value={img.alt} maxLength={300} onChange={(e) => patchImage(img.id, { alt: e.target.value })} />
            </FormField>
            <FormField label="Légende" htmlFor={`${id}-c${img.id}`}>
              <input id={`${id}-c${img.id}`} value={img.caption} maxLength={300} onChange={(e) => patchImage(img.id, { caption: e.target.value })} />
            </FormField>
            <FormField label="Placer après la diapositive" htmlFor={`${id}-p${img.id}`}>
              <select id={`${id}-p${img.id}`} value={img.after} onChange={(e) => patchImage(img.id, { after: e.target.value as ReportDeckSlideKey })}>
                {REPORT_DECK_SLIDE_KEYS.map((k) => (
                  <option key={k} value={k}>
                    {REPORT_DECK_SLIDE_LABELS[k]}
                  </option>
                ))}
              </select>
            </FormField>
            <Button size="sm" variant="ghost" onClick={() => update((prev) => ({ ...prev, images: prev.images.filter((i) => i.id !== img.id) }))} aria-label={`Retirer l’image « ${img.title} »`}>
              Retirer
            </Button>
          </div>
        ))}
      </fieldset>
      {deckProblem(draft) && (
        <p className="small" role="alert" data-deck-missing="">
          {deckProblem(draft)}
        </p>
      )}
      {deckSummary(draft) && (
        <p className="small" role="status" data-deck-summary="">
          {deckSummary(draft)}
        </p>
      )}
      <div className="reports-actions">
        <Button onClick={onClose}>Fermer</Button>
      </div>
    </div>
  );
}

/**
 * Tranche b3-editeur : choix d'un point diffusé en diaporama, montrés en lecture seule (ceux de la diffusion). Le diaporama diffusé se
 * corrige dans « Documents », « Modifier dans Project OS ».
 */
function FrozenDeckChoices({ draft, onClose }: { draft: DeckDraft; onClose(): void }) {
  const notes = REPORT_DECK_SLIDE_KEYS.filter((k) => draft.notes[k]?.trim());
  return (
    <div className="card report-deck-choices" data-testid="report-deck-choices" data-deck-frozen="" role="group" aria-label="Notes et images du diaporama">
      <h3>Notes et images du diaporama</h3>
      <p className="small" role="note">
        Ce point a été diffusé en diaporama : voici les choix de cette diffusion ; ils ne changent plus. Pour corriger le diaporama diffusé (ordre des diapositives, notes, texte), ouvrez-le dans « Documents », « Modifier dans Project OS ».
      </p>
      {notes.length === 0 ? (
        <p className="muted small">Aucune note de l’orateur.</p>
      ) : (
        <dl>
          {notes.map((k) => (
            <div key={k} data-deck-frozen-note={k}>
              <dt className="small muted">Notes de la diapositive « {REPORT_DECK_SLIDE_LABELS[k]} »</dt>
              <dd style={{ whiteSpace: 'pre-wrap' }}>{draft.notes[k]}</dd>
            </div>
          ))}
        </dl>
      )}
      {deckSummary(draft) && (
        <p className="small" role="status" data-deck-summary="">
          {deckSummary(draft)}
        </p>
      )}
      <div className="reports-actions">
        <Button onClick={onClose}>Fermer</Button>
      </div>
    </div>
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
  const list = useQuery(async () => (await call('report.list', { projectId })) ?? null, [projectId], concernsReports(projectId));
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [shown, setShown] = useState<string | null>(null);
  const [diffusing, setDiffusing] = useState<ProgressReportSummary | null>(null);
  // Tranche b3-notes : choix du diaporama par point (en mémoire de l'écran) et point dont les choix sont ouverts.
  const [decks, setDecks] = useState<Readonly<Record<string, DeckDraft>>>({});
  const [deckOpen, setDeckOpen] = useState<string | null>(null);
  // Tranche b3-editeur : choix gardés avec chaque point (forme comparée) et points diffusés en diaporama (choix figés).
  const [savedDecks, setSavedDecks] = useState<Readonly<Record<string, string | null>>>({});
  const [frozenDecks, setFrozenDecks] = useState<Readonly<Record<string, boolean>>>({});
  // Relance 1 (C2) : points dont les choix gardés ne sont pas lus par ce compte (ils ne sont alors ni montrés ni remplacés).
  const [hiddenDecks, setHiddenDecks] = useState<Readonly<Record<string, boolean>>>({});
  const [deckError, setDeckError] = useState<ApiError | null>(null);

  /**
   * Ouvre (ou ferme) les choix d'un point ; à la première ouverture, ils sont relus avec le point. Ouvrir ceux d'un autre point garde
   * d'abord ceux qui étaient ouverts.
   */
  const toggleDeck = async (r: ProgressReportSummary) => {
    setDeckError(null);
    if (deckOpen === r.id) {
      if (await persistDeck(r)) setDeckOpen(null);
      return;
    }
    const open = deckOpen ? list.data?.find((x) => x.id === deckOpen) : undefined;
    if (open && !(await persistDeck(open))) return;
    if (decks[r.id] === undefined) {
      try {
        const got = await call('report.get', { id: r.id });
        setDecks((prev) => ({ ...prev, [r.id]: prev[r.id] ?? deckDraftOf(got.deck) }));
        setSavedDecks((prev) => ({ ...prev, [r.id]: got.deck ? JSON.stringify(got.deck) : null }));
        setFrozenDecks((prev) => ({ ...prev, [r.id]: got.deckFrozen === true }));
        setHiddenDecks((prev) => ({ ...prev, [r.id]: got.deckHidden === true }));
      } catch (e) {
        setDeckError(e as ApiError);
        return;
      }
    }
    setDeckOpen(r.id);
  };

  // Onglet quitté panneau ouvert : les choix ouverts sont gardés (envoi sans attente ; un refus laisse les choix déjà gardés).
  const latest = useRef<() => void>(() => undefined);
  latest.current = () => {
    const open = deckOpen ? list.data?.find((x) => x.id === deckOpen) : undefined;
    if (open) void persistDeck(open);
  };
  useEffect(() => () => latest.current(), []);

  /**
   * Garde avec le point les choix changés à l'écran (rien si rien n'a changé, ou si le point est figé par une diffusion en diaporama).
   * Faux : refus dit, choix gardés à l'écran.
   */
  const persistDeck = async (r: ProgressReportSummary): Promise<boolean> => {
    const draft = decks[r.id];
    if (draft === undefined || frozenDecks[r.id] || hiddenDecks[r.id]) return true;
    const key = deckKey(draft);
    if (key === (savedDecks[r.id] ?? null)) return true;
    try {
      await call('report.update', { id: r.id, weather: r.weather, weatherNote: r.weatherNote, rev: r.rev, deck: deckParams(draft) ?? null });
      setSavedDecks((prev) => ({ ...prev, [r.id]: key }));
      return true;
    } catch (e) {
      setDeckError(e as ApiError);
      return false;
    }
  };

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
  /** DATA-03 (D-326) : le point passe à la corbeille, restaurable depuis l'onglet « Éléments supprimés ». */
  const remove = async (r: ProgressReportSummary) => {
    const day = formatDateFr(r.reportDate);
    const ok = await askConfirm({
      title: 'Mettre ce point à la corbeille ?',
      message: `Le point d’avancement du ${day} passe à la corbeille avec son contenu : vous pourrez le restaurer depuis la rubrique « Éléments supprimés ».`,
      confirmLabel: 'Mettre à la corbeille',
      cancelLabel: 'Garder le point',
      danger: false,
    });
    if (!ok) return;
    try {
      await call('report.remove', { id: r.id });
      toast.success(`Point d’avancement du ${day} mis à la corbeille`);
    } catch (e) {
      setExportError(e as ApiError);
    }
  };

  const [exportError, setExportError] = useState<ApiError | null>(null);
  /** Fichier du rapport d'un point (Word, PDF ou diaporama), au chemin choisi dans la fenêtre du système. */
  const exportFile = async (r: ProgressReportSummary, kind: ExportKind) => {
    setExportError(null);
    const k = EXPORT_KINDS[kind];
    const missing = kind === 'deck' ? deckProblem(decks[r.id]) : null;
    if (missing) {
      setExportError({ code: 'VALIDATION', message: missing } as ApiError);
      return;
    }
    // Tranche b3-editeur : choix changés gardés avec le point avant l'export (le serveur sert ceux gardés).
    if (kind === 'deck' && !(await persistDeck(r))) return;
    try {
      const target = await chooseTarget(call as Caller, kind, ctx.project.name, r);
      if (!target) return;
      const params = { projectId, reportId: r.id, targetPath: target.path, overwrite: target.replaceConfirmed, sections: await permittedSections(projectId) };
      const done = await withDeck(call as Caller, kind === 'deck' ? deckParams(decks[r.id]) : undefined)(k.method, params);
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
      {deckError && <ErrorBanner error={deckError} />}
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
                    {/* Tranche b3-notes : notes de l'orateur, frise et images du diaporama de ce point. */}
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-expanded={deckOpen === r.id}
                      onClick={() => void toggleDeck(r)}
                      aria-label={`Notes et images du diaporama du point du ${formatDateFr(r.reportDate)}`}
                    >
                      Notes et images du diaporama…
                    </Button>
                    {/* Tranche l3-4b (L3.8-e) : geste explicite, seulement avec les droits de changer le point et de ranger un document. */}
                    {rights?.diffuse && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          // Tranche b3-notes : une image sans titre ou sans texte de remplacement est dite avant la fenêtre.
                          const missing = deckProblem(decks[r.id]);
                          if (missing) setExportError({ code: 'VALIDATION', message: missing } as ApiError);
                          // Tranche b3-editeur : choix changés gardés avec le point avant la diffusion.
                          else void persistDeck(r).then((ok) => ok && setDiffusing(r));
                        }}
                        aria-label={`Diffuser le rapport du point du ${formatDateFr(r.reportDate)}`}>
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
                    {rights?.remove && (
                      <Button size="sm" variant="ghost" onClick={() => void remove(r)} aria-label={`Mettre à la corbeille le point du ${formatDateFr(r.reportDate)}`}>
                        Mettre à la corbeille
                      </Button>
                    )}
                  </div>
                  {deckOpen === r.id &&
                    (frozenDecks[r.id] ? (
                      <FrozenDeckChoices draft={decks[r.id] ?? EMPTY_DECK} onClose={() => setDeckOpen(null)} />
                    ) : (
                      <DeckChoices projectId={projectId} notKept={hiddenDecks[r.id] === true} draft={decks[r.id] ?? EMPTY_DECK} update={(change) => setDecks((prev) => ({ ...prev, [r.id]: change(prev[r.id] ?? EMPTY_DECK) }))} onClose={() => void toggleDeck(r)} />
                    ))}
                  {deckOpen !== r.id && deckSummary(decks[r.id]) && (
                    <p className="small muted" data-deck-summary="">
                      {deckSummary(decks[r.id])}
                    </p>
                  )}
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
          deck={deckParams(decks[diffusing.id])}
          onClose={() => {
            setDiffusing(null);
            setShown(diffusing.id);
            // Tranche b3-editeur : une diffusion en diaporama fige les choix ; ils sont relus à la prochaine ouverture.
            setDecks(({ [diffusing.id]: _gone, ...rest }) => rest);
          }}
        />
      )}
    </div>
  );
}
