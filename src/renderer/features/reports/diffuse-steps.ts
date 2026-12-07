/**
 * « Diffuser… » un point d'avancement (MANDAT-AUTONOMIE, tranche l3-4b ; L3.8-e, S31 ; D-288) — étapes de l'écran, sans état React,
 * pour que l'écran et son essai suivent le même chemin. La diffusion est un **geste explicite** de la personne, après relecture :
 *
 * 1. l'export existant du point (PDF par défaut, Q2 ; Word ou diaporama au choix) est écrit au chemin choisi (`report.export*`, R-41) ;
 * 2. le fichier écrit est **rangé** dans les documents du projet : nouveau document du premier type « document » de la méthode
 *    (`documents.importFile`), ou nouvelle version du document de la dernière édition du point (`documents.importVersion`) ;
 * 3. l'**empreinte** de la version rangée est comparée à celle du fichier écrit : différente, rien n'est rattaché ;
 * 4. la version est **rattachée** au point (`report.update` avec `edition`) : le serveur la relit sous les droits du compte.
 *
 * Reprise : si le rattachement échoue (point modifié entre-temps, point supprimé, coupure), la version reste rangée et « Réessayer le
 * rattachement » ne rejoue que l'étape 4 (`attachEdition`, après relecture du point) : jamais un second export ni un second import.
 * Aucune écriture serveur enchaînée (choix de la session, à confirmer) : chaque étape est un appel ordinaire, sous les droits du compte.
 * Diffuser n'est pas approuver (Q16, choix de la session) : aucun état du document, aucun visa, aucune décision.
 */
import type { ApiMethod, ApiParams, ApiResult } from '../../../core/contracts/api';
import type { ProgressReportSummary, ReportAnnex, ReportSection, WeatherLevel } from '../../../core/contracts/api/reports';
import type { MethodDefinition } from '../../../core/contracts/method';
import { portableFileName } from '../../../core/domain/archive-paths';
import { formatDateFr } from '../../../core/domain/dates';
import { typesWithTrait } from '../../../core/domain/method-model';
import { permissionFor } from '../../components/permissions';

/** Fichiers du rapport d'un point : Word (étape 2 de BAO-7), PDF (étape 2 b, même texte que le Word), diaporama (étape 4). */
export type ExportKind = 'word' | 'pdf' | 'deck';
export const EXPORT_KINDS = {
  word: { method: 'report.exportWord', title: 'Enregistrer le rapport', stem: 'Rapport', fallback: 'Rapport', extension: 'docx', filter: { name: 'Document Word (DOCX)', extensions: ['docx'] }, done: 'Rapport', label: 'Word (DOCX)' },
  pdf: { method: 'report.exportPdf', title: 'Enregistrer le rapport en PDF', stem: 'Rapport', fallback: 'Rapport', extension: 'pdf', filter: { name: 'Document PDF', extensions: ['pdf'] }, done: 'Rapport', label: 'PDF' },
  deck: { method: 'report.exportDeck', title: 'Enregistrer le diaporama', stem: 'Comité', fallback: 'Comite', extension: 'pptx', filter: { name: 'Présentation PowerPoint (PPTX)', extensions: ['pptx'] }, done: 'Diaporama', label: 'Diaporama (PPTX)' },
} as const satisfies Record<ExportKind, { method: 'report.exportWord' | 'report.exportPdf' | 'report.exportDeck'; [k: string]: unknown }>;

/** Formats proposés par « Diffuser… », PDF d'abord (choix par défaut, Q2 : lisible sans programme de bureautique). */
export const DIFFUSE_KINDS: readonly ExportKind[] = ['pdf', 'word', 'deck'];

/** Phrase de la fenêtre « Diffuser… » (Q16, choix de la session, à confirmer) : diffuser n'est pas approuver. */
export const DIFFUSE_NOT_APPROVAL =
  'Diffuser range le fichier exporté comme une version d’un document du projet et le rattache au point, pour le retrouver plus tard tel qu’il a été diffusé. Ce n’est pas une approbation : aucun état, aucun visa ni aucune décision n’est posé.';

/** La méthode du projet n'a aucun type « document » : l'édition ne peut pas être rangée. */
export const DIFFUSE_NO_DOCUMENT_TYPE = 'La méthode de ce projet n’a aucun type de document : l’édition ne peut pas être rangée dans le projet. Exportez le fichier sans le diffuser.';

/** Appel d'API (l'écran passe `call` du client ; l'essai, un double). */
export type Caller = <M extends ApiMethod>(method: M, params: ApiParams<M>) => Promise<ApiResult<M>>;

/** Type où ranger l'édition (choix de la session, à confirmer) : le premier type « document » de la méthode ; absent : `null`. */
export function editionType(def: MethodDefinition): { key: string; label: string } | null {
  const t = typesWithTrait(def, 'document')[0];
  return t ? { key: t.key, label: t.label } : null;
}

/**
 * Document de la dernière édition du point que le compte lit : une nouvelle diffusion en crée une **nouvelle version** (choix de la
 * session, à confirmer) ; aucune : un nouveau document.
 */
export function editionDocument(annex: ReportAnnex | undefined | null): string | null {
  const last = annex?.editions[annex.editions.length - 1];
  return last ? last.documentId : null;
}

/** Titre du document d'une édition : « Édition diffusée — point du 14/01/2027 ». */
export const editionTitle = (reportDate: string) => `Édition diffusée — point du ${formatDateFr(reportDate)}`;

/** Sections facultatives que le compte lit (droits lus sans trace) : le serveur ne lit que celles-là (un seul chemin, export et diffusion). */
export async function permittedSections(projectId: string): Promise<ReportSection[]> {
  const out: ReportSection[] = [];
  if ((await permissionFor('risks.register', projectId)) === 'yes') out.push('risks');
  if ((await permissionFor('finance.budget', projectId)) === 'yes') out.push('budget');
  if ((await permissionFor('baselines.compare', projectId)) === 'yes') out.push('baseline');
  return out;
}

/** Fenêtre d'enregistrement du système pour le fichier d'un point (un seul chemin, export et diffusion) ; `null` : annulée. */
export async function chooseTarget(call: Caller, kind: ExportKind, projectName: string, report: Pick<ProgressReportSummary, 'reportDate'>): Promise<{ path: string; replaceConfirmed: boolean } | null> {
  const k = EXPORT_KINDS[kind];
  const target = await call('shell.chooseSaveTarget', {
    title: `${k.title} du point du ${formatDateFr(report.reportDate)}`,
    defaultPath: `${portableFileName(`${k.stem} ${projectName} ${report.reportDate}`, k.fallback, 120)}.${k.extension}`,
    filters: [{ name: k.filter.name, extensions: [...k.filter.extensions] }],
  });
  return target ? { path: target.path, replaceConfirmed: target.replaceConfirmed } : null;
}

/** Version rangée, en attente de rattachement (gardée par l'écran pour « Réessayer le rattachement »). */
export interface StoredEdition {
  documentId: string;
  versionId: string;
  version: number;
  ref: string;
  title: string;
}

/** Échec d'une étape de la diffusion : `stored`, la version déjà rangée (jamais rangée une seconde fois par la reprise). */
export class DiffuseError extends Error {
  constructor(
    message: string,
    readonly step: 'fingerprint',
    readonly stored: StoredEdition,
  ) {
    super(message);
  }
}

/** Empreinte de la version rangée différente du fichier exporté : rien n'est rattaché, la version reste dans Documents. */
export function fingerprintMessage(s: StoredEdition): string {
  return `Le fichier rangé (${s.ref ? `${s.ref}, ` : ''}version ${s.version}) n’a pas la même empreinte que le fichier exporté : il n’est pas rattaché au point. Vérifiez le fichier, puis diffusez de nouveau.`;
}

/**
 * Étapes 1 à 3 : export au chemin choisi, rangement (nouveau document ou nouvelle version), contrôle de l'empreinte. Rend la version
 * rangée ; empreinte différente : `DiffuseError` (rien n'est rattaché).
 */
export async function storeExport(
  call: Caller,
  p: {
    projectId: string;
    report: Pick<ProgressReportSummary, 'id' | 'reportDate'>;
    kind: ExportKind;
    typeKey: string;
    /** Document de la dernière édition (nouvelle version) ; `null` : nouveau document. */
    documentId: string | null;
    target: { path: string; replaceConfirmed: boolean };
    sections: ReportSection[];
  },
): Promise<StoredEdition> {
  const written = await call(EXPORT_KINDS[p.kind].method, { projectId: p.projectId, reportId: p.report.id, targetPath: p.target.path, overwrite: p.target.replaceConfirmed, sections: p.sections });
  const detail = p.documentId
    ? await call('documents.importVersion', { documentId: p.documentId, sourcePath: written.written.path, note: `Édition diffusée du point du ${formatDateFr(p.report.reportDate)}` })
    : await call('documents.importFile', { projectId: p.projectId, typeKey: p.typeKey, sourcePath: written.written.path, title: editionTitle(p.report.reportDate) });
  const v = [...detail.versions].sort((a, b) => b.version - a.version)[0];
  if (!v) throw new Error('Le document rangé n’a aucune version : rien n’est rattaché au point.');
  const stored: StoredEdition = { documentId: detail.item.id, versionId: v.id, version: v.version, ref: detail.item.ref, title: detail.item.title };
  if (v.sha256 !== written.written.sha256) throw new DiffuseError(fingerprintMessage(stored), 'fingerprint', stored);
  return stored;
}

/**
 * Étape 4 : rattachement de la version rangée au point (`report.update`, météo et commentaire inchangés). `seen` : le point tel que la
 * personne l'a vu (révision lue, règle commune) ; absent (reprise) : le point est relu d'abord. Seule étape rejouée par « Réessayer ».
 */
export async function attachEdition(
  call: Caller,
  reportId: string,
  stored: Pick<StoredEdition, 'documentId' | 'versionId'>,
  seen?: { rev: number; weather: WeatherLevel; weatherNote: string },
): Promise<ProgressReportSummary> {
  const cur = seen ?? (await call('report.get', { id: reportId }));
  return call('report.update', { id: reportId, weather: cur.weather, weatherNote: cur.weatherNote, rev: cur.rev, edition: { documentId: stored.documentId, versionId: stored.versionId } });
}

/** Message d'un rattachement refusé : ce qui est rangé, et ce que fait la reprise. */
export function attachFailedMessage(s: StoredEdition, error: string): string {
  return `${error} Le fichier est rangé dans Documents (${s.ref ? `${s.ref} — ` : ''}${s.title}, version ${s.version}) mais n’est pas encore rattaché au point. « Réessayer le rattachement » relit le point et rattache cette même version, sans exporter ni ranger de nouveau.`;
}

/** Ligne d'une édition diffusée : « Version 2 — fichier.pdf — rangée le 14/01/2027 — empreinte 1a2b3c4d5e6f… ». */
export function editionLine(e: { version: number; fileName: string; at: string; sha256: string }): string {
  const day = formatDateFr(e.at.slice(0, 10)) || e.at;
  return `Version ${e.version} — ${e.fileName} — rangée le ${day} — empreinte ${e.sha256.slice(0, 12)}…`;
}
