/**
 * Préparation (UC-29) : ordre du jour ordonné et dossier proposé à partir des données du projet.
 *
 * Mandat D-288, tranche B-4 — « Dossier de séance » :
 * - L2bis-A1 : depuis un **point d'avancement** choisi (`report.list`, `report.get` : décisions attendues figées au jour du
 *   point) → points de l'ordre du jour, et diaporama du point joint à la réunion (`report.exportDeck` au chemin choisi, puis
 *   `meetings.addAttachment`) ; depuis la **réunion précédente** → participants et rôles repris (`meetings.addParticipant`).
 * - L2bis-A1, C2 : **pièces versionnées** — une version choisie d'un document du projet (`documents.get`, droits du compte)
 *   est jointe telle quelle (fichier de la version, nommé « vN-… ») ; l'original et l'historique restent dans Documents.
 * - L2bis-D2, D10 : **Répéter** — chaque pièce projetable est ouverte comme en séance (pages, notes, effets non restitués,
 *   motif d'échec) ; choix de l'écran de projection parmi ceux du poste et essai de l'écran public (première diapositive).
 * Rien n'est décidé à la place de la personne : chaque reprise est un geste explicite.
 * Mandat D-288, tranche r3-avant (RD-1b) : bloc « Avant la séance » (`BeforeSession.tsx`) inséré avant le dossier de séance.
 * Mandat D-288, tranche seance-points (L2bis-A1) : « Préparer la réunion de comité… » d'un point (onglet « Points d'avancement »)
 * préremplit le dossier par les **mêmes règles** (`prefillFromReport` : `decisionsToAdd`, puis chaque pièce du point jointe à sa
 * version par `attachDocumentVersion`) et remet le point choisi au dossier de séance (`requestSeanceReport`).
 */
import { plural } from '../../components/text';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useDirtyGuard } from '../../components/leave-guard';
import type { Attachment, MeetingDetail, Participant, PreparationEntry } from '../../../core/contracts/api/meetings';
import type { DocumentDetail, DocumentVersion } from '../../../core/contracts/api/documents';
import type { ProgressReport } from '../../../core/contracts/api/reports';
import type { AppEventName } from '../../../core/contracts/bridge';
import { portableFileName } from '../../../core/domain/archive-paths';
import { formatDateFr } from '../../../core/domain/dates';
import { atomicWhy, withBatch, ApiError, call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, ErrorBanner, Spinner } from '../../components/ui';
import { LibreOfficeHelp } from '../../components/viewer/LibreOfficeHelp';
import type { ProjectContext } from '../types';
import { concernsProject } from './common';
import { Participants } from './Participants';
import { BeforeSession } from './BeforeSession';
import { effectWords, isProjectableAttachment, projectDocuments, rehearseAttachment, type Rehearsal } from './SlidesPane';
import { useRunner } from '../../components/use-runner';

/* ------------------------------------------------------------------ Règles pures du dossier de séance (essais) */

/**
 * Participants de la réunion précédente à reprendre : ceux qui ne sont pas déjà inscrits (même compte relié, ou même nom
 * pour un nom libre, sans tenir compte de la casse). Compte relié : repris par son compte seul (le nom suit le compte) ;
 * rôle gardé. La présence n'est jamais reprise (elle se constate à la réunion).
 */
export function participantsToCopy(previous: readonly Participant[], current: readonly Participant[]): Array<{ name?: string; role?: string; accountId?: string }> {
  const accounts = new Set(current.map((p) => p.accountId).filter((x): x is string => !!x));
  const names = new Set(current.filter((p) => !p.accountId).map((p) => p.name.trim().toLocaleLowerCase('fr')));
  const out: Array<{ name?: string; role?: string; accountId?: string }> = [];
  for (const p of previous) {
    const role = p.role?.trim() ? { role: p.role.trim() } : {};
    if (p.accountId) {
      if (accounts.has(p.accountId)) continue;
      accounts.add(p.accountId);
      out.push({ accountId: p.accountId, ...role });
    } else {
      const key = p.name.trim().toLocaleLowerCase('fr');
      if (!key || names.has(key)) continue;
      names.add(key);
      out.push({ name: p.name.trim(), ...role });
    }
  }
  return out;
}

/** Décisions attendues d'un point d'avancement qui ne sont pas encore à l'ordre du jour (identifiants, ordre du point). */
export function decisionsToAdd(report: Pick<ProgressReport, 'frozen'>, agendaItemIds: readonly string[]): string[] {
  const present = new Set(agendaItemIds);
  return (report.frozen?.pendingDecisions ?? []).map((d) => d.id).filter((id) => !present.has(id));
}

/**
 * Joint une version d'un document à la réunion (L2bis-C2) et vérifie que la pièce reçue est bien cette version : l'état
 * « intact » de la liste date de son chargement ; si le fichier a été altéré depuis, l'empreinte de la pièce diffère de
 * celle de la version, la pièce est retirée aussitôt et la jointure refusée. Version connue altérée : aucun appel.
 */
export async function attachDocumentVersion(
  meetingId: string,
  version: Pick<DocumentVersion, 'version' | 'absolutePath' | 'sha256' | 'intact'>,
  ask: typeof call = call,
): Promise<Attachment | null> {
  if (!version.intact) return null;
  const a = await ask('meetings.addAttachment', { meetingId, sourcePath: version.absolutePath });
  if (a.sha256 === version.sha256) return a;
  await ask('meetings.removeAttachment', { id: a.id });
  throw new ApiError('VALIDATION', `Le fichier de la version ${version.version} a été altéré ou remplacé depuis l’affichage de la liste : il n’a pas été joint. Rechargez le document et choisissez une version intacte.`);
}

/* ------------------------------------------------------------------ Préparation depuis un point (seance-points, L2bis-A1) */

/** Pièce d'un point à joindre : document du projet et version au jour du point (ou version exacte d'une édition diffusée). */
export interface ReportPiece {
  documentId: string;
  title: string;
  version: number | null;
  versionId?: string;
}

/**
 * Pièces d'un point, dans l'ordre de la photographie : pièces figées, pièces ajoutées après le point, éditions diffusées. Un même
 * document à la même version n'apparaît qu'une fois. Rien n'est lu ici : la lecture se fait sous les droits du compte.
 */
export function reportPieces(report: Pick<ProgressReport, 'frozen' | 'annex'>): ReportPiece[] {
  const out: ReportPiece[] = [];
  const seen = new Set<string>();
  const push = (p: ReportPiece) => {
    const key = `${p.documentId}@${p.version ?? '-'}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push(p);
  };
  for (const p of [...(report.frozen?.pieces ?? []), ...(report.annex?.addedPieces ?? [])]) push({ documentId: p.id, title: p.title, version: p.version });
  for (const e of latestEditions(report)) push({ documentId: e.documentId, title: e.fileName, version: e.version, versionId: e.versionId });
  return out;
}

/** Éditions diffusées gardées : la dernière (plus haute version) de chaque document, dans l'ordre de la photographie (relance 1, m4). */
function latestEditions(report: Pick<ProgressReport, 'annex'>) {
  const all = report.annex?.editions ?? [];
  const best = new Map<string, number>();
  for (const e of all) best.set(e.documentId, Math.max(best.get(e.documentId) ?? -1, e.version));
  return all.filter((e) => best.get(e.documentId) === e.version);
}

/** Éditions diffusées plus anciennes d'un document déjà diffusé depuis : laissées de côté, comptées pour le dire. */
export function olderEditions(report: Pick<ProgressReport, 'annex'>): number {
  return (report.annex?.editions?.length ?? 0) - latestEditions(report).length;
}

/** Motif d'un refus du serveur, intégré à une phrase : sans point final, initiale en minuscule (sauf sigle). */
export function reasonText(e: unknown): string {
  const raw = (e instanceof Error ? e.message : String(e)).trim().replace(/[.\s]+$/u, '');
  return /^\p{Lu}\p{Ll}/u.test(raw) ? raw.charAt(0).toLocaleLowerCase('fr') + raw.slice(1) : raw;
}

/** Résultat du préremplissage : décisions ajoutées, pièces jointes (noms des fichiers), pièces non jointes et leur motif. */
export interface PrefillResult {
  decisions: number;
  joined: string[];
  skipped: Array<{ title: string; reason: string }>;
  /** Décisions attendues que le serveur a refusé d'ajouter (les autres le sont quand même). */
  notAdded?: Array<{ title: string; reason: string }>;
  /** Éditions diffusées plus anciennes laissées de côté (la dernière de chaque document est jointe). */
  olderEditions?: number;
  /** Reprises impossibles faute de droit sur la réunion (dites telles quelles). */
  refused?: string[];
}

/**
 * Préremplit le dossier de séance depuis un point : décisions attendues absentes de l'ordre du jour (`decisionsToAdd`), puis chaque
 * pièce du point jointe **à sa version du point** (`attachDocumentVersion`, même contrôle d'empreinte que B-4). Une pièce sans
 * version, illisible pour le compte, dont la version a disparu ou est altérée, ou déjà jointe (même empreinte) est dite et passée :
 * les autres sont jointes quand même. Rien n'est décidé : seules des reprises de ce que le point porte déjà.
 * Droits de la réunion lus d'abord (mêmes garde que les boutons de B-4) : sans droit sur l'ordre du jour, aucune décision n'est
 * ajoutée ; sans droit sur le contenu, aucune pièce n'est jointe ; chaque cas est dit (`refused`).
 */
export async function prefillFromReport(
  meetingId: string,
  report: Pick<ProgressReport, 'frozen' | 'annex'>,
  current: { agenda: ReadonlyArray<{ itemId: string | null }>; attachments: ReadonlyArray<Pick<Attachment, 'sha256'>>; editable?: { agenda: boolean; content: boolean } },
  ask: typeof call = call,
): Promise<PrefillResult> {
  const editable = current.editable ?? { agenda: true, content: true };
  const refused: string[] = [];
  const pending = editable.agenda ? decisionsToAdd(report, current.agenda.map((p) => p.itemId).filter((x): x is string => !!x)) : [];
  if (!editable.agenda && decisionsToAdd(report, []).length > 0) refused.push('l’ordre du jour de cette réunion ne peut pas être modifié : aucune décision attendue ajoutée');
  // Une garde par décision (relance 1, m3) : un refus n'arrête pas les autres.
  const label = new Map((report.frozen?.pendingDecisions ?? []).map((d) => [d.id, `${d.ref} « ${d.title} »`]));
  const notAdded: NonNullable<PrefillResult['notAdded']> = [];
  let added = 0;
  for (const itemId of pending) {
    try {
      await ask('meetings.addAgendaPoint', { meetingId, itemId });
      added += 1;
    } catch (e) {
      notAdded.push({ title: label.get(itemId) ?? itemId, reason: reasonText(e) });
    }
  }
  const extra = { ...(notAdded.length ? { notAdded } : {}), ...(olderEditions(report) ? { olderEditions: olderEditions(report) } : {}) };
  if (!editable.content) {
    if (reportPieces(report).length > 0) refused.push('le dossier de cette réunion ne peut pas être modifié : aucune pièce jointe');
    return { decisions: added, joined: [], skipped: [], ...extra, ...(refused.length ? { refused } : {}) };
  }
  const attached = new Set(current.attachments.map((a) => a.sha256));
  const joined: string[] = [];
  const skipped: PrefillResult['skipped'] = [];
  for (const piece of reportPieces(report)) {
    if (piece.version === null) {
      skipped.push({ title: piece.title, reason: 'document sans version' });
      continue;
    }
    try {
      const doc = await ask('documents.get', { documentId: piece.documentId });
      const v = doc.versions.find((x) => (piece.versionId ? x.id === piece.versionId : x.version === piece.version));
      if (!v) skipped.push({ title: piece.title, reason: `la version ${piece.version} n’existe plus` });
      else if (attached.has(v.sha256)) skipped.push({ title: piece.title, reason: 'déjà jointe à la réunion' });
      else if (!v.intact) skipped.push({ title: piece.title, reason: `le fichier de la version ${v.version} a été altéré ou a disparu` });
      else {
        const a = await attachDocumentVersion(meetingId, v, ask);
        if (a) {
          attached.add(a.sha256);
          joined.push(a.fileName);
        }
      }
    } catch (e) {
      skipped.push({ title: piece.title, reason: reasonText(e) });
    }
  }
  return { decisions: added, joined, skipped, ...extra, ...(refused.length ? { refused } : {}) };
}

/** Point remis au dossier de séance d'une réunion préparée depuis l'onglet « Points d'avancement » (mémoire de la fenêtre). */
const seanceReportRequests = new Map<string, string>();

/** Demande que le dossier de séance de la réunion s'ouvre sur ce point. */
export function requestSeanceReport(meetingId: string, reportId: string): void {
  seanceReportRequests.set(meetingId, reportId);
}

/** Point demandé pour la réunion, sans le retirer (lecture au montage). */
export function peekSeanceReport(meetingId: string): string | null {
  return seanceReportRequests.get(meetingId) ?? null;
}

/** Point demandé pour la réunion, retiré : une seule remise. */
export function takeSeanceReport(meetingId: string): string | null {
  const r = seanceReportRequests.get(meetingId) ?? null;
  seanceReportRequests.delete(meetingId);
  return r;
}

/** Phrase du préremplissage, dite à la personne (aucun « (s) »). */
export function prefillSentence(r: PrefillResult): string {
  const parts = [
    // Décisions toutes refusées : seule la phrase « … non ajoutée » les dit (relance 2, R2).
    r.decisions ? `${plural(r.decisions, 'décision attendue ajoutée', 'décisions attendues ajoutées')} à l’ordre du jour` : r.notAdded?.length ? null : 'aucune décision attendue à ajouter',
    r.joined.length ? `${plural(r.joined.length, 'pièce jointe', 'pièces jointes')} (${r.joined.join(', ')})` : 'aucune pièce jointe',
  ];
  const skipped = [
    ...(r.notAdded ?? []).map((s) => `${s.title} non ajoutée : ${s.reason}`),
    ...r.skipped.map((s) => `« ${s.title} » non jointe : ${s.reason}`),
    ...(r.olderEditions ? [`${plural(r.olderEditions, 'édition diffusée plus ancienne laissée', 'éditions diffusées plus anciennes laissées')} de côté`] : []),
  ];
  const refused = (r.refused ?? []).map((x) => x.charAt(0).toUpperCase() + x.slice(1));
  return `${parts.filter((x): x is string => x !== null).join(' ; ')}.${skipped.length ? ` ${skipped.join(' ; ')}.` : ''}${refused.length ? ` ${refused.join('. ')}.` : ''}`;
}

/* ------------------------------------------------------------------ Dossier de séance */

function SeanceDossier({ detail, ctx, previousMeetingId }: { detail: MeetingDetail; ctx: ProjectContext; previousMeetingId: string | null }) {
  const meetingId = detail.meeting.id;
  const projectId = ctx.project.id;
  const { run, error, busy } = useRunner();
  const canAgenda = detail.editable.agenda;
  const canContent = detail.editable.content;
  // Points d'avancement que le compte lit (sans le droit : aucun, sans refus inscrit).
  const reports = useQuery(() => call('report.list', { projectId }), [projectId]);
  // Point remis par « Préparer la réunion de comité… » (seance-points) : lu au montage, retiré ensuite (une seule remise).
  const [reportId, setReportId] = useState(() => peekSeanceReport(meetingId) ?? '');
  // Audit du 21/12 (NOV-06) : le dossier est replié, sauf quand un point vient d'y être remis (le geste attendu est dedans).
  const [handed] = useState(() => reportId !== '');
  useEffect(() => {
    takeSeanceReport(meetingId);
  }, [meetingId]);
  const report = useQuery(() => (reportId ? call('report.get', { id: reportId }) : Promise.resolve(null)), [reportId]);
  // Documents du projet que le compte lit (même liste que la console de séance).
  const docs = useQuery(() => projectDocuments(projectId), [projectId]);
  const [docId, setDocId] = useState('');
  const doc = useQuery<DocumentDetail | null>(() => (docId ? call('documents.get', { documentId: docId }) : Promise.resolve(null)), [docId]);
  const [versionId, setVersionId] = useState('');
  const agendaItemIds = detail.agenda.map((p) => p.itemId).filter((x): x is string => !!x);
  const r = report.data ?? null;
  const pending = r ? decisionsToAdd(r, agendaItemIds) : [];
  const versions = [...(doc.data?.versions ?? [])].sort((a, b) => b.version - a.version);
  const version = versions.find((v) => v.id === versionId) ?? versions[0];

  const addDecisions = () =>
    run(async () => {
      // Un seul lot (DATA-01, D-351) : toutes les décisions entrent à l'ordre du jour, ou aucune.
      await withBatch(async (c) => {
        for (const itemId of pending) await c('meetings.addAgendaPoint', { meetingId, itemId });
      }).catch((e: unknown) => {
        throw new Error(`${atomicWhy(e).replace(/[.\s]+$/, '')}. Aucune décision n’a été ajoutée à l’ordre du jour.`);
      });
      return pending.length;
    }, (n) => `${plural(n, 'décision attendue ajoutée', 'décisions attendues ajoutées')} à l’ordre du jour`);
  const attachDeck = () =>
    run(async () => {
      if (!r) return null;
      const target = await call('shell.chooseSaveTarget', {
        title: `Diaporama du point du ${formatDateFr(r.reportDate)}`,
        defaultPath: `${portableFileName(`Comité ${ctx.project.name} ${r.reportDate}`, 'Comite', 120)}.pptx`,
        filters: [{ name: 'Présentation PowerPoint (PPTX)', extensions: ['pptx'] }],
      });
      if (!target) return null;
      // Sections facultatives (risques, budget, références) non reprises : un dossier de séance circule plus largement.
      const done = await call('report.exportDeck', { projectId, reportId: r.id, targetPath: target.path, overwrite: target.replaceConfirmed });
      return call('meetings.addAttachment', { meetingId, sourcePath: done.written.path });
    }, (a) => (a ? `Diaporama joint à la réunion : ${a.fileName}` : 'Rien n’a été joint'));
  const copyParticipants = () =>
    run(async () => {
      if (!previousMeetingId) return 0;
      const previous = await call('meetings.get', { meetingId: previousMeetingId });
      const toAdd = participantsToCopy(previous.participants, detail.participants);
      // Un seul lot (DATA-01, D-351) : tous les participants sont repris, ou aucun.
      if (toAdd.length > 0)
        await withBatch(async (c) => {
          for (const p of toAdd) await c('meetings.addParticipant', { meetingId, ...p });
        }).catch((e: unknown) => {
          throw new Error(`${atomicWhy(e).replace(/[.\s]+$/, '')}. Aucun participant n’a été repris.`);
        });
      return toAdd.length;
    }, (n) => (n ? `${plural(n, 'participant repris', 'participants repris')} de la réunion précédente` : 'Tous les participants de la réunion précédente sont déjà inscrits'));
  const attachVersion = () =>
    run(async () => {
      if (!version) return null;
      try {
        return await attachDocumentVersion(meetingId, version);
      } finally {
        doc.reload();
      }
    }, (a) => (a ? `Version jointe au dossier de séance : ${a.fileName}` : 'Rien n’a été joint'));

  return (
    <details className="meetings-block meetings-fold" data-seance-dossier open={handed}>
      <summary>
        <h3 id="meetings-seance-h">Dossier de séance</h3> <span className="muted small">— {plural(detail.attachments.length, 'pièce jointe', 'pièces jointes', 'aucune pièce jointe')}, répétition, reprise de la réunion précédente</span>
      </summary>
      <p className="small muted">Composez le dossier à partir d’un point d’avancement, de la réunion précédente et des versions des documents du projet. Chaque reprise est un geste de votre part.</p>
      <ErrorBanner error={error} />

      <h4>Depuis un point d’avancement</h4>
      {reports.data === undefined ? (
        !reports.error && <Spinner />
      ) : reports.data === null ? (
        <p className="small muted" data-seance-no-reports>Vous ne pouvez pas lire les points d’avancement de ce projet.</p>
      ) : reports.data.length === 0 ? (
        <p className="small muted">Aucun point d’avancement : faites-en un dans la rubrique « Points d’avancement ».</p>
      ) : (
        <>
          <label>
            Point d’avancement{' '}
            <select value={reportId} onChange={(e) => setReportId(e.target.value)} data-seance-report>
              <option value="">Choisir un point…</option>
              {reports.data.map((x) => (
                <option key={x.id} value={x.id}>
                  Point du {formatDateFr(x.reportDate)}
                </option>
              ))}
            </select>
          </label>
          {report.error && <ErrorBanner error={report.error} />}
          {r && (
            <div data-seance-report-detail>
              {!r.frozen ? (
                <p className="small muted">Historique incomplet : ce point ne garde pas ses décisions attendues ; rien n’est repris des données du jour.</p>
              ) : (
                <>
                  <p className="small">
                    Décisions attendues au {formatDateFr(r.frozen.asOf)} : {r.frozen.pendingDecisions.length === 0 ? 'aucune' : r.frozen.pendingDecisions.map((d) => `${d.ref} « ${d.title} »`).join(', ')}.
                    {r.frozen.incompleteParts.includes('pendingDecisions') ? ' Liste à compléter : l’auteur du point ne lisait pas tout.' : ''}
                  </p>
                  {canAgenda && (
                    <Button size="sm" disabled={busy || pending.length === 0} onClick={() => void addDecisions()} data-seance-add-decisions>
                      {pending.length === 0 ? 'Décisions attendues déjà à l’ordre du jour' : `Ajouter ${plural(pending.length, 'décision attendue', 'décisions attendues')} à l’ordre du jour`}
                    </Button>
                  )}
                </>
              )}
              {canContent && (
                <Button size="sm" disabled={busy} onClick={() => void attachDeck()} data-seance-attach-deck>
                  Joindre le diaporama du point
                </Button>
              )}
            </div>
          )}
        </>
      )}

      <h4>Depuis la réunion précédente</h4>
      {previousMeetingId ? (
        canContent && (
          <Button size="sm" disabled={busy} onClick={() => void copyParticipants()} data-seance-copy-participants>
            Reprendre les participants et leurs rôles
          </Button>
        )
      ) : (
        <p className="small muted">Aucune réunion précédente de ce type dans le projet.</p>
      )}

      <h4>Pièces versionnées</h4>
      {(docs.data ?? []).length === 0 ? (
        <p className="small muted">Aucun document du projet à joindre (ou aucun que vous lisez).</p>
      ) : (
        <div className="input-row">
          <label>
            Document{' '}
            <select value={docId} onChange={(e) => { setDocId(e.target.value); setVersionId(''); }} data-seance-document>
              <option value="">Choisir un document…</option>
              {(docs.data ?? []).map((d) => (
                <option key={d.item.id} value={d.item.id}>
                  {d.item.title}
                </option>
              ))}
            </select>
          </label>
          {docId && doc.data === null && <span className="small muted">Vous ne pouvez pas lire les versions de ce document.</span>}
          {versions.length > 0 && (
            <label>
              Version{' '}
              <select value={version?.id ?? ''} onChange={(e) => setVersionId(e.target.value)} data-seance-version>
                {versions.map((v) => (
                  <option key={v.id} value={v.id}>
                    Version {v.version} — {formatDateFr(v.createdAt.slice(0, 10))}
                    {v.note ? ` — ${v.note}` : ''}
                    {v.intact ? '' : ' (fichier altéré)'}
                  </option>
                ))}
              </select>
            </label>
          )}
          {canContent && version && (
            <Button size="sm" disabled={busy || !version.intact} onClick={() => void attachVersion()} data-seance-attach-version>
              Joindre cette version
            </Button>
          )}
          {version && !version.intact && <span className="small" role="note">Le fichier de cette version a été altéré ou a disparu : elle ne peut pas être jointe.</span>}
        </div>
      )}
      <AttachmentList attachments={detail.attachments} />
      <Rehearse detail={detail} />
    </details>
  );
}

function AttachmentList({ attachments }: { attachments: Attachment[] }) {
  if (attachments.length === 0) return <p className="small muted">Aucune pièce jointe à la réunion pour l’instant.</p>;
  return (
    <ul className="meetings-dossier" data-seance-pieces>
      {attachments.map((a) => (
        <li key={a.id} data-seance-piece={a.fileName}>
          {a.fileName}
          {isProjectableAttachment(a.fileName) ? <span className="muted small"> — projetable en séance</span> : null}
          {a.file.state !== 'available' && a.file.state !== 'modified' && <Badge tone="warning">Fichier indisponible sur ce poste</Badge>}
        </li>
      ))}
    </ul>
  );
}

/* ------------------------------------------------------------------ Répétition avant séance (L2bis-D2, D10) */

interface DisplayChoice {
  id: number;
  libelle: string;
  largeur: number;
  hauteur: number;
  console: boolean;
  projection: boolean;
}

async function publicScreen<T>(method: string, params?: unknown): Promise<T | null> {
  const r = await window.projectOs?.invoke(method, params);
  if (!r) return null;
  if (!r.ok) throw new Error(r.error.message);
  return r.data as T;
}

function Rehearse({ detail }: { detail: MeetingDetail }) {
  const pieces = detail.attachments.filter((a) => isProjectableAttachment(a.fileName));
  const [results, setResults] = useState<Rehearsal[] | null>(null);
  const [running, setRunning] = useState(false);
  const [displays, setDisplays] = useState<DisplayChoice[] | null>(null);
  const [chosen, setChosen] = useState<number | null>(null);
  const [trying, setTrying] = useState(false);
  const [screenError, setScreenError] = useState<string | null>(null);
  const tryingRef = useRef(false);
  tryingRef.current = trying;
  useEffect(() => {
    const off = window.projectOs?.on('publicScreen.state' as AppEventName, ((p: { ouvert: boolean }) => setTrying(p.ouvert)) as never);
    return () => {
      off?.();
      // Quitter la préparation ferme l'essai de l'écran public.
      if (tryingRef.current) void publicScreen('publicScreen.close').catch(() => undefined);
    };
  }, []);

  const rehearse = async () => {
    setRunning(true);
    try {
      const out: Rehearsal[] = [];
      for (const a of pieces) out.push(await rehearseAttachment(a));
      setResults(out);
      const list = await publicScreen<DisplayChoice[]>('publicScreen.displays').catch(() => null);
      setDisplays(list);
      setChosen((c) => c ?? list?.find((d) => d.projection)?.id ?? null);
    } finally {
      setRunning(false);
    }
  };
  const tryScreen = async () => {
    setScreenError(null);
    const first = results?.find((x) => x.ok && x.firstSlide)?.firstSlide ?? null;
    try {
      await publicScreen('publicScreen.open', {
        titre: `Essai de projection — ${detail.meeting.title}`,
        minuteur: { enMarche: false, secondesDeBase: 0, horodatage: Date.now() },
        noir: false,
        ...(first ? { diapo: first } : {}),
        ecran: chosen,
      });
      setDisplays(await publicScreen<DisplayChoice[]>('publicScreen.displays').catch(() => displays));
    } catch (e) {
      setScreenError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="meetings-rehearse" data-seance-rehearse>
      <h4>Répéter avant la séance</h4>
      <p className="small muted">
        Ouvre chaque pièce projetable comme en séance (sans rien projeter) : nombre de diapositives, notes de l’orateur, effets que la séance ne restitue pas
        (image fixe), et motif de tout échec. Puis choisissez l’écran de projection et essayez-le.
      </p>
      <Button size="sm" disabled={running || pieces.length === 0} onClick={() => void rehearse()} data-seance-rehearse-start>
        {running ? 'Répétition en cours…' : pieces.length === 0 ? 'Aucune pièce projetable jointe' : 'Répéter'}
      </Button>
      {results && (
        <ul className="meetings-dossier" data-seance-rehearse-results>
          {results.map((x) => (
            <li key={x.attachmentId} data-rehearsal={x.fileName} data-rehearsal-ok={x.ok ? 'oui' : 'non'}>
              <strong>{x.fileName}</strong>{' '}
              {x.ok ? (
                <span>
                  — {plural(x.pages, 'diapositive', 'diapositives')}
                  {x.withNotes === null ? ', notes non lisibles pour ce format' : `, notes sur ${x.withNotes}`}
                  {x.converter ? ` (converti par ${x.converter})` : ' (sans convertisseur)'}.
                  {x.effects.length > 0 && (
                    <span data-rehearsal-effects>
                      {' '}
                      Non restitué en séance : {x.effects.map((e) => `diapositive ${e.slide} (${effectWords(e.kinds)})`).join(', ')}.
                    </span>
                  )}
                </span>
              ) : x.help ? (
                <LibreOfficeHelp state={x.help.state} family={x.help.family} onFound={() => void rehearse()} />
              ) : (
                <span role="alert"> — ne s’ouvre pas : {x.message}</span>
              )}
            </li>
          ))}
        </ul>
      )}
      {results && (
        <div className="meetings-rehearse-screen" data-seance-screens>
          {displays === null ? (
            <p className="small muted">Le choix de l’écran se fait dans l’application de bureau.</p>
          ) : (
            <fieldset>
              <legend>Écran de projection</legend>
              {displays.map((d) => (
                <label key={d.id} className="small" data-display={d.id}>
                  <input type="radio" name={`ecran-${detail.meeting.id}`} disabled={d.console} checked={chosen === d.id} onChange={() => setChosen(d.id)} /> {d.libelle} ({d.largeur} × {d.hauteur})
                  {d.console ? ' — écran de la console' : d.projection ? ' — recevra la projection' : ''}
                </label>
              ))}
              {displays.filter((d) => !d.console).length === 0 && <p className="small">Un seul écran détecté : la projection s’ouvrira dans une fenêtre ordinaire. Branchez le projecteur puis répétez.</p>}
            </fieldset>
          )}
          {trying ? (
            <Button size="sm" onClick={() => void publicScreen('publicScreen.close').catch(() => undefined)} data-seance-screen-close>
              Fermer l’essai
            </Button>
          ) : (
            <Button size="sm" onClick={() => void tryScreen()} data-seance-screen-try>
              Essayer l’écran de projection
            </Button>
          )}
          {screenError && <p role="alert" className="small">{screenError}</p>}
        </div>
      )}
    </div>
  );
}

function AgendaTitle({ id, title, editable }: { id: string; title: string; editable: boolean }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(title);
  const { run, error } = useRunner();
  // RCI-05 (audit du 21/12/2026) : intitulé en cours de modification : quitter la rubrique demande confirmation.
  useDirtyGuard(editing && value !== title);
  if (!editing) {
    return (
      <span className="meetings-agenda-title">
        {title}
        {editable && (
          <Button size="sm" variant="ghost" onClick={() => setEditing(true)} aria-label={`Renommer le point « ${title} »`}>
            Renommer
          </Button>
        )}
      </span>
    );
  }
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (await run(() => call('meetings.updateAgendaPoint', { id, title: value }))) setEditing(false);
  };
  return (
    <form className="input-row" onSubmit={save}>
      <label className="sr-only" htmlFor={`meetings-rename-${id}`}>
        Intitulé du point
      </label>
      <input id={`meetings-rename-${id}`} value={value} onChange={(e) => setValue(e.target.value)} maxLength={500} />
      <Button size="sm" variant="primary" type="submit" disabled={!value.trim()}>
        Enregistrer
      </Button>
      <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
        Annuler
      </Button>
      <ErrorBanner error={error} />
    </form>
  );
}

export function PreparationPanel({ detail, ctx }: { detail: MeetingDetail; ctx: ProjectContext }) {
  const meetingId = detail.meeting.id;
  const prep = useQuery(() => call('meetings.preparation', { meetingId }), [meetingId], concernsProject(ctx.project.id));
  const [title, setTitle] = useState('');
  const { run, error, busy } = useRunner();
  // RCI-05 : intitulé d'un nouveau point tapé et pas encore ajouté : quitter la rubrique demande confirmation.
  useDirtyGuard(title.trim() !== '');
  const editable = detail.editable.agenda;
  const byId = new Map(ctx.items.map((i) => [i.id, i]));

  const addFree = async (e: FormEvent) => {
    e.preventDefault();
    const sent = title;
    // Champ vidé seulement s'il n'a pas changé pendant l'envoi : la saisie suivante, commencée avant la réponse, est gardée
    // (recette Windows du 2026-12-16).
    if (await run(() => call('meetings.addAgendaPoint', { meetingId, title: sent }), 'Point ajouté à l’ordre du jour')) setTitle((t) => (t === sent ? '' : t));
  };
  const addEntry = (entry: PreparationEntry) =>
    run(
      () =>
        entry.itemId
          ? call('meetings.addAgendaPoint', { meetingId, itemId: entry.itemId })
          : call('meetings.addAgendaPoint', { meetingId, title: `Examiner la proposition : ${entry.title}` }),
      'Point ajouté à l’ordre du jour',
    );

  return (
    <div className="meetings-prep">
      {/* Inviter avant la réunion (CH-53) : même section « Participants » qu'en tenue — la copie du membre
          invité est remise par le point à la prochaine synchronisation. */}
      <Participants detail={detail} />
      <section className="meetings-block" aria-labelledby="meetings-agenda-h">
        <h3 id="meetings-agenda-h">Ordre du jour</h3>
        <ErrorBanner error={error} />
        {detail.agenda.length === 0 ? (
          <p className="muted">Aucun point pour l’instant. Ajoutez des points libres ou reprenez des éléments du projet (bloc « Éléments du projet à proposer », plus bas).</p>
        ) : (
          <ol className="meetings-agenda">
            {detail.agenda.map((p, i) => {
              const linked = p.itemId ? byId.get(p.itemId) : undefined;
              return (
                <li key={p.id} data-agenda-title={p.title}>
                  <AgendaTitle id={p.id} title={p.title} editable={editable} />
                  {linked && (
                    <Button size="sm" variant="ghost" onClick={() => ctx.openItem(linked.id)} aria-label={`Ouvrir ${linked.ref}`}>
                      Ouvrir {linked.ref}
                    </Button>
                  )}
                  {p.uncertain && <Badge tone="warning">Point incertain</Badge>}
                  {editable && (
                    <span className="meetings-agenda-tools">
                      <Button size="sm" disabled={busy || i === 0} onClick={() => void run(() => call('meetings.moveAgendaPoint', { id: p.id, direction: 'up' }))} aria-label={`Monter le point « ${p.title} »`}>
                        ↑
                      </Button>
                      <Button
                        size="sm"
                        disabled={busy || i === detail.agenda.length - 1}
                        onClick={() => void run(() => call('meetings.moveAgendaPoint', { id: p.id, direction: 'down' }))}
                        aria-label={`Descendre le point « ${p.title} »`}
                      >
                        ↓
                      </Button>
                      <Button size="sm" variant="danger" disabled={busy} onClick={() => void run(() => call('meetings.removeAgendaPoint', { id: p.id }), 'Point retiré')} aria-label={`Retirer le point « ${p.title} »`}>
                        Retirer
                      </Button>
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        )}
        {editable && (
          <form className="input-row meetings-add-point" onSubmit={addFree}>
            <label htmlFor="meetings-new-point">Nouveau point</label>
            <input id="meetings-new-point" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={500} placeholder="Intitulé du point" />
            <Button type="submit" disabled={busy || !title.trim()}>
              Ajouter le point
            </Button>
          </form>
        )}
      </section>

      {/* Mandat D-288, r3-avant (RD-1b) : préparer la séance à un seul endroit. */}
      <BeforeSession detail={detail} ctx={ctx} />
      <SeanceDossier detail={detail} ctx={ctx} previousMeetingId={prep.data?.previousMeeting?.id ?? null} />

      {/* Audit du 21/12 (NOV-06, ERG-02) : suggestions repliées ; le nombre d'éléments est dit dans l'intitulé. */}
      <details className="meetings-block meetings-fold" data-prep-dossier>
        <summary>
          <h3 id="meetings-dossier-h">Éléments du projet à proposer</h3>{' '}
          {prep.data && <span className="muted small">({plural(prep.data.sections.reduce((n, s) => n + s.entries.filter((e) => !e.inAgenda).length, 0), 'élément', 'éléments', 'aucun élément')} hors ordre du jour)</span>}
        </summary>
        {prep.error && <ErrorBanner error={prep.error} />}
        {!prep.data ? (
          <Spinner />
        ) : (
          <>
            <p className="muted small">
              Calculé à partir des données du projet au {formatDateFr(prep.data.referenceDate)}
              {prep.data.previousMeeting ? ` ; réunion précédente : ${prep.data.previousMeeting.ref} « ${prep.data.previousMeeting.title} »` : ''}.
            </p>
            {prep.data.sections.map((s) => (
              <div key={s.key} className="meetings-dossier-section" data-section={s.key}>
                <h4>
                  {s.title} <span className="muted small">({s.entries.length})</span>
                </h4>
                {s.entries.length === 0 ? (
                  <p className="muted small">Aucun élément.</p>
                ) : (
                  <ul className="meetings-dossier">
                    {s.entries.map((e) => (
                      <li key={e.itemId ?? e.proposalId} data-item-ref={e.ref ?? undefined}>
                        <span>
                          {e.ref && e.itemId ? (
                            <button type="button" className="link-button" onClick={() => ctx.openItem(e.itemId!)}>
                              <span className="ref">{e.ref}</span> {e.title}
                            </button>
                          ) : (
                            e.title
                          )}
                          <span className="muted small"> — {e.detail}</span>
                        </span>
                        {e.inAgenda ? (
                          <Badge tone="info">À l’ordre du jour</Badge>
                        ) : (
                          editable && (
                            <Button size="sm" disabled={busy} onClick={() => void addEntry(e)}>
                              Ajouter à l’ordre du jour<span className="sr-only"> : {e.ref ?? e.title}</span>
                            </Button>
                          )
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </>
        )}
      </details>
    </div>
  );
}
