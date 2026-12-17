/**
 * « Diffuser… » un point d'avancement (MANDAT-AUTONOMIE, tranche l3-4b ; L3.8-e, S31 ; D-288) — étapes de l'écran, sans état React,
 * pour que l'écran et son essai suivent le même chemin. La diffusion est un **geste explicite** de la personne, après relecture :
 *
 * 1. l'export existant du point (PDF par défaut, Q2 ; Word ou diaporama au choix) est écrit au chemin choisi (`report.export*`, R-41) ;
 * 2. le fichier écrit est **rangé** dans les documents du projet : nouvelle version du document de la dernière édition du point **au
 *    même format** qui accepte encore une version (`documents.importVersion`, relecture B1 : un document garde une seule extension),
 *    sinon nouveau document du premier type « document » de la méthode (`documents.importFile`) ;
 * 3. l'**empreinte** de la version rangée est comparée à celle du fichier écrit : différente, rien n'est rattaché ;
 * 4. la version est **rattachée** au point (`report.update` avec `edition`) : le serveur la relit sous les droits du compte.
 *
 * Reprise : si le rattachement échoue (point modifié entre-temps, point supprimé, coupure), la version reste rangée et « Réessayer le
 * rattachement » ne rejoue que l'étape 4 (`attachEdition`, après relecture du point) : jamais un second export ni un second import.
 * Aucune écriture serveur enchaînée (choix de la session, à confirmer) : chaque étape est un appel ordinaire, sous les droits du compte ;
 * l'écran passe en plus le lot (`atomic`, D-420) : rangement et rattachement s'enregistrent alors ensemble ou pas du tout.
 * Ce module n'importe rien du client de l'écran (droits et appels lui sont passés) : l'essai d'intégration le rejoue sur l'application
 * réelle (relecture B1).
 * Diffuser n'est pas approuver (Q16, choix de la session) : aucun état du document, aucun visa, aucune décision.
 */
import type { ApiMethod, ApiParams, ApiResult } from '../../../core/contracts/api';
import type { DocumentDetail, DocumentSummary } from '../../../core/contracts/api/documents';
import type { ProgressReportSummary, ReportAnnex, ReportSection, WeatherLevel } from '../../../core/contracts/api/reports';
import type { Item } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { portableFileName } from '../../../core/domain/archive-paths';
import { typeProgress } from '../../../core/domain/cockpit';
import { formatDateFr } from '../../../core/domain/dates';
import { findState, findWorkflow, typesWithTrait } from '../../../core/domain/method-model';
import { normalizedExtension } from '../../../core/documents/program-files';
import { expectedDocumentCarriers } from '../../../core/reports/edition-progress';
import type { Atomic } from '../../api/atomic';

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

/** Le nom de fichier porte-t-il l'extension du format (`.pdf`, `.docx`, `.pptx`) ? */
const ofKind = (fileName: string, kind: ExportKind) => fileName.toLowerCase().endsWith(`.${EXPORT_KINDS[kind].extension}`);

/**
 * Document où ranger une nouvelle diffusion du point au format `kind` (relecture B1) : celui de la **dernière édition du même format**
 * que le compte lit et qui accepte encore une version (`versionable` : documents du projet listés par `documents.list`, donc ni archivés
 * ni supprimés) ; une nouvelle diffusion en fait une **nouvelle version** (choix de la session, à confirmer). Aucun : `null`, nouveau
 * document. Un document garde une seule extension (`documents.importVersion` refuse les autres) : une diffusion en Word après une
 * diffusion en PDF range donc un nouveau document, jamais une version refusée après l'écriture du fichier.
 */
export function editionDocument(annex: ReportAnnex | undefined | null, kind: ExportKind, versionable: ReadonlySet<string>): string | null {
  const editions = annex?.editions ?? [];
  for (let i = editions.length - 1; i >= 0; i--) {
    const e = editions[i]!;
    if (ofKind(e.fileName, kind) && versionable.has(e.documentId)) return e.documentId;
  }
  return null;
}

/** Phrase de la fenêtre : où le fichier de ce format sera rangé (nouvelle version ou nouveau document). */
export function editionPlaceText(kind: ExportKind, documentId: string | null, typeLabel: string): string {
  const format = EXPORT_KINDS[kind].label;
  return documentId
    ? `Format ${format} : le fichier sera rangé comme nouvelle version du document de la dernière édition ${format} de ce point.`
    : `Format ${format} : aucune édition de ce point dans ce format ne peut recevoir une version ; le fichier sera rangé comme nouveau document « ${typeLabel} » du projet.`;
}

/**
 * Effet d'une **nouvelle** édition rangée sur l'avancement (tranche l3-5, D-291 Q26 : « Si c'est un document prévu par la méthodologie il
 * compte sinon il compte pas ») : le document rangé est un élément ordinaire de son type, à l'état initial de son flux, qui ne porte
 * aucun document attendu par la méthode ; il n'est donc pas compté dans l'encart « Avancement », à l'écran, dans l'export du tableau de
 * bord, dans les indicateurs et dans les valeurs figées des points suivants (règle unique `editionsOutOfProgress`). Rien n'est changé
 * ici : la phrase le dit seulement. Type sans flux, ou non compté dans l'avancement (règle `typeProgress`) : `null`.
 * (Relecture B2 de l3-4b : avant cette tranche, l'édition comptait et faisait baisser le pourcentage.)
 */
export function editionProgressText(def: MethodDefinition, type: { key: string; label: string }): string | null {
  const workflow = findWorkflow(def, type.key);
  if (!workflow) return null;
  const created = { typeKey: type.key, state: workflow.initial, deletedAt: null } as unknown as Item;
  const p = typeProgress(def, [created])[0];
  if (!p) return null;
  const state = findState(workflow, workflow.initial)?.label ?? workflow.initial;
  return `Le document rangé est un document « ${type.label} » ordinaire, créé à l’état « ${state} ». Ce n’est pas un document prévu par la méthode : il n’est pas compté dans les « ${p.label} » de l’encart « Avancement » (ni à l’écran, ni dans l’export du tableau de bord, ni dans les valeurs figées des points suivants). Diffuser ne le valide pas : ne changez son état que si c’est votre décision.`;
}

/** Une nouvelle version ne crée aucun document : l'avancement ne change pas ; un document validé est signalé « à examiner ». */
export const EDITION_VERSION_PROGRESS_TEXT =
  'Une nouvelle version ne change ni l’état du document ni l’encart « Avancement » ; si ce document a été validé, la nouvelle version le fait apparaître dans « Documents à examiner ».';

/**
 * Porteur d'un document attendu proposé pour recevoir l'édition (tranche l3-5b, D-291 Q26 : « Si c'est un document prévu par la
 * méthodologie il compte ») : l'édition devient sa nouvelle version, elle compte donc dans l'avancement et aucun document n'est ajouté.
 * `extension` : celle de son fichier (sans point, en minuscules), lue par `documents.get` ; `null` : aucun fichier.
 */
export interface CarrierOption {
  documentId: string;
  ref: string;
  title: string;
  /** Libellé du document attendu porté (« Rapport de comité »). */
  deliverableLabel: string;
  extension: string | null;
}

/**
 * Documents du projet qui portent un document attendu et peuvent recevoir une version : listés par `documents.list` (donc lus par le
 * compte : un porteur non lu n'est jamais nommé), ni archivés ni supprimés, avec le droit de lire un document et d'en importer une
 * version (`canVersion` : `documents.get` et `documents.importVersion`, droits lus
 * sans trace ; sans lui, aucun). Critère de porteur : règle unique `expectedDocumentCarriers`.
 */
export function carrierDocuments(def: MethodDefinition, docs: readonly DocumentSummary[], canVersion: boolean): DocumentSummary[] {
  if (!canVersion) return [];
  const open = docs.filter((d) => !d.archived && !d.item.deletedAt);
  const carriers = expectedDocumentCarriers(def, open.map((d) => d.item));
  return open.filter((d) => carriers.has(d.item.id));
}

/**
 * Extension du fichier d'un document (sans point, en minuscules ; `normalizedExtension` du noyau, la lecture des imports) : celle de sa
 * copie de travail, sinon de sa dernière version. Aucun fichier, ou fichier sans extension : `null` — il n'est pas proposé (choix
 * prudent, alors que `documents.importVersion` accepterait tout fichier pour un document sans extension).
 */
export function documentExtension(d: Pick<DocumentDetail, 'workingPath' | 'versions'>): string | null {
  const last = [...d.versions].sort((a, b) => b.version - a.version)[0];
  const ext = normalizedExtension(d.workingPath ?? last?.fileName ?? '');
  return ext ? ext.slice(1) : null;
}

/** Droits exigés pour proposer un porteur (lus sans trace par l'écran) : relire le document, puis y ranger une version. */
export const CARRIER_RIGHTS = ['documents.get', 'documents.importVersion'] as const;

/**
 * Porteurs proposés, lus **avant tout export** (règle de l3-4b : jamais une version refusée après l'écriture du fichier) : pour chaque
 * porteur de `carrierDocuments`, `documents.get` dit l'extension de son fichier. Un porteur que la lecture refuse, archivé ou supprimé
 * entre-temps, ou qui ne porte plus le document attendu, n'est pas proposé.
 */
export async function readCarriers(call: Caller, def: MethodDefinition, docs: readonly DocumentSummary[], canVersion: boolean): Promise<CarrierOption[]> {
  const out: CarrierOption[] = [];
  for (const d of carrierDocuments(def, docs, canVersion)) {
    const detail = await call('documents.get', { documentId: d.item.id }).catch(() => null);
    if (!detail || detail.archived || detail.item.deletedAt) continue;
    const label = expectedDocumentCarriers(def, [detail.item]).get(detail.item.id);
    if (label === undefined) continue;
    out.push({ documentId: detail.item.id, ref: detail.item.ref, title: detail.item.title, deliverableLabel: label, extension: documentExtension(detail) });
  }
  return out;
}

/** Porteurs proposés pour le format `kind` (fichier de la même extension) et les autres, dits « non proposés ». */
export function carriersFor(options: readonly CarrierOption[], kind: ExportKind): { proposed: CarrierOption[]; other: CarrierOption[] } {
  const ext = EXPORT_KINDS[kind].extension;
  return { proposed: options.filter((o) => o.extension === ext), other: options.filter((o) => o.extension !== ext) };
}

/** Case de la fenêtre : ranger l'édition comme nouvelle version du porteur. */
export const carrierChoiceLabel = (title: string) => `Ranger comme nouvelle version de « ${title} » (document prévu par la méthode)`;

/** Porteur qui ne peut pas recevoir l'édition de ce format. */
export const carrierNotProposedText = (title: string) => `« ${title} » : non proposé (sans fichier ou autre format).`;

/** Phrase de la fenêtre : où le fichier sera rangé, porteur coché. */
export function carrierPlaceText(kind: ExportKind, title: string): string {
  return `Format ${EXPORT_KINDS[kind].label} : le fichier sera rangé comme nouvelle version de « ${title} » (document prévu par la méthode).`;
}

/** Avertissement avant d'écrire, porteur coché (règle de j2, D-288 lot 2.4 : une nouvelle version est à examiner, et à viser si la méthode l'exige). */
export function carrierWarningText(title: string): string {
  return `Une nouvelle version de « ${title} » sera enregistrée : si ce document a été validé, il apparaît dans « Documents à examiner » ; si la méthode exige le visa de la version courante, le jalon attendra le visa de cette version.`;
}

/**
 * Relance 1 (B1) : titres des porteurs d'un document attendu parmi les documents listés (`documents.list`, donc lus), quels que soient les
 * droits — pour savoir si le document de la dernière édition d'un point est un porteur. Règle unique `expectedDocumentCarriers`.
 */
export function carrierTitlesOf(def: MethodDefinition, docs: readonly DocumentSummary[]): Map<string, string> {
  const carriers = expectedDocumentCarriers(def, docs.map((d) => d.item));
  return new Map(docs.filter((d) => carriers.has(d.item.id)).map((d) => [d.item.id, d.item.title]));
}

/** Où la fenêtre rangera l'édition : document visé, porteur transmis à `diffuseReport` (relu avant l'export), et ce qu'elle dit. */
export interface EditionTarget {
  documentId: string | null;
  /** Porteur coché, ou repris de la dernière édition (`locked`) : avertissement, `checkCarrier` avant l'export. */
  carrier: CarrierOption | null;
  /** Vrai : la dernière édition de ce format est dans ce porteur ; il est repris comme coché (case grisée). */
  locked: boolean;
  /** Titre du porteur de la dernière édition que le compte ne peut pas reprendre (droits, relecture) : nouveau document, et c'est dit. */
  carrierWithoutRight: string | null;
}

/**
 * Document où ranger l'édition (règle unique de la fenêtre et de ses essais) :
 * - porteur coché, proposé pour ce format : sa nouvelle version ;
 * - sinon, la dernière édition du même format (règle de l3-4b, `editionDocument`) ; si son document est un porteur (relance 1, B1), il
 *   est **repris comme coché** — même avertissement, même relecture avant l'export — s'il est proposé (droits acquis, fichier de ce
 *   format) ; sinon il n'est pas repris : nouveau document, et la fenêtre le dit ;
 * - sinon, nouveau document.
 */
export function editionTarget(p: {
  annex: ReportAnnex | undefined | null;
  kind: ExportKind;
  versionable: ReadonlySet<string>;
  carriers: readonly CarrierOption[];
  carrierTitles: ReadonlyMap<string, string>;
  chosen: CarrierOption | null;
}): EditionTarget {
  if (p.chosen && carriersFor([p.chosen], p.kind).proposed.length > 0) return { documentId: p.chosen.documentId, carrier: p.chosen, locked: false, carrierWithoutRight: null };
  const last = editionDocument(p.annex, p.kind, p.versionable);
  const title = last ? p.carrierTitles.get(last) : undefined;
  if (last && title !== undefined) {
    const option = carriersFor(p.carriers, p.kind).proposed.find((c) => c.documentId === last);
    return option ? { documentId: last, carrier: option, locked: true, carrierWithoutRight: null } : { documentId: null, carrier: null, locked: false, carrierWithoutRight: title };
  }
  return { documentId: last, carrier: null, locked: false, carrierWithoutRight: null };
}

/** Case grisée : la dernière édition de ce format est déjà dans ce porteur. */
export const carrierLockedLabel = (title: string) => `Rangée comme nouvelle version de « ${title} » (déjà choisi pour ce point)`;

/** Le porteur de la dernière édition ne peut pas être repris : nouveau document. */
export const carrierWithoutRightText = (title: string) =>
  `La dernière édition de ce format est rangée dans « ${title} » (document prévu par la méthode), mais votre compte ne peut pas y ranger une nouvelle version : le fichier sera rangé comme nouveau document.`;

/**
 * Relecture du porteur coché, **avant l'export** : toujours lisible, ni archivé ni supprimé, porteur d'un document attendu, avec un
 * fichier de la même extension que le format, sans copie de travail modifiée hors de l'application. Sinon : refus, rien n'est exporté (la fenêtre a pu rester ouverte longtemps).
 */
export async function checkCarrier(call: Caller, def: MethodDefinition, documentId: string, title: string, kind: ExportKind, allowed?: () => Promise<boolean>): Promise<void> {
  const refuse = (why: string, name = `« ${title} »`) => new Error(`${name} ne peut plus recevoir l’édition : ${why} Rien n’a été exporté ; rouvrez « Diffuser… ».`);
  // Droits relus à l'envoi (lus sans trace) : un compte changé entre-temps ne fait ni export ni import refusé après l'écriture.
  if (allowed && !(await allowed().catch(() => false))) throw refuse('votre compte n’a plus le droit de le lire ou d’y ranger une version.', 'Le document coché');
  let detail: DocumentDetail;
  try {
    detail = await call('documents.get', { documentId });
  } catch {
    // Le compte ne le lit peut-être plus : il n'est pas nommé.
    throw refuse('il n’a pas pu être relu.', 'Le document coché');
  }
  if (detail.archived || detail.item.deletedAt) throw refuse('il a été archivé ou supprimé.');
  if (!expectedDocumentCarriers(def, [detail.item]).has(detail.item.id)) throw refuse('il ne porte plus de document prévu par la méthode.');
  if (documentExtension(detail) !== EXPORT_KINDS[kind].extension) throw refuse(`il n’a pas de fichier au format ${EXPORT_KINDS[kind].label}.`);
  // Relance 1 : copie de travail modifiée hors de l'application (ouverte dans Word, par exemple) — l'import la relèverait d'abord comme
  // une version de plus, ou la refuserait si elle est illisible ; refus avant l'export, la personne enregistre ou ferme d'abord.
  if (detail.workingCopy === 'modified') throw refuse('sa copie de travail a été modifiée hors de l’application (peut-être ouverte dans Word) ; enregistrez-la comme version ou fermez-la d’abord.');
}

/** Import de la version dans le porteur refusé après l'export : le fichier reste écrit, rien n'est rangé ni rattaché. */
export function carrierImportFailedMessage(error: string, path: string, title: string): string {
  return `${error} Le fichier a été écrit (${path}) mais n’a pas été rangé : « ${title} » n’a pas reçu de nouvelle version et rien n’est rattaché au point.`;
}

/** Titre du document d'une édition : « Édition diffusée — point du 14/01/2027 ». */
export const editionTitle = (reportDate: string) => `Édition diffusée — point du ${formatDateFr(reportDate)}`;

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
    /** Document de la dernière édition, ou porteur coché (nouvelle version) ; `null` : nouveau document. */
    documentId: string | null;
    target: { path: string; replaceConfirmed: boolean };
    sections: ReportSection[];
    /** Tranche l3-5b : titre du porteur coché ; un import refusé dit alors que le fichier est écrit mais pas rangé. */
    carrierTitle?: string;
  },
): Promise<StoredEdition> {
  return storeWritten(call, p, await exportEdition(call, p));
}

type StoreParams = Parameters<typeof storeExport>[1];
type Written = ApiResult<'report.exportPdf'>;

/** Étape 1 seule : export au chemin choisi (fichier hors de l'espace). */
export function exportEdition(call: Caller, p: StoreParams): Promise<Written> {
  return call(EXPORT_KINDS[p.kind].method, { projectId: p.projectId, reportId: p.report.id, targetPath: p.target.path, overwrite: p.target.replaceConfirmed, sections: p.sections });
}

/** Étapes 2 et 3 : rangement du fichier écrit à l'étape 1, contrôle de l'empreinte. */
export async function storeWritten(call: Caller, p: StoreParams, written: Written): Promise<StoredEdition> {
  const importVersion = (documentId: string) => call('documents.importVersion', { documentId, sourcePath: written.written.path, note: `Édition diffusée du point du ${formatDateFr(p.report.reportDate)}` });
  const detail = p.documentId
    ? p.carrierTitle === undefined
      ? await importVersion(p.documentId)
      : await importVersion(p.documentId).catch((e: unknown) => {
          throw new Error(carrierImportFailedMessage(messageOf(e), written.written.path, p.carrierTitle!));
        })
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

/** Issue de « Diffuser » (une étape de la fenêtre) : annulée, rattachée, rangée sans rattachement, ou échouée avant rattachement. */
export type DiffuseOutcome =
  | { kind: 'cancelled' }
  | { kind: 'done'; stored: StoredEdition }
  | { kind: 'attach-failed'; stored: StoredEdition; message: string }
  | { kind: 'failed'; message: string };

const messageOf = (e: unknown) => (e instanceof Error ? e.message : ((e as { message?: string } | null)?.message ?? String(e)));

/**
 * « Diffuser », tel que la fenêtre l'enchaîne (une seule fonction, essayée telle quelle) : emplacement, étapes 1 à 3, puis rattachement
 * **à partir du point tel que la personne l'a vu** (`report`, révision lue : règle commune ; relecture R4). `step` : ce qui se fait.
 */
export async function diffuseReport(
  call: Caller,
  p: {
    projectId: string;
    projectName: string;
    report: ProgressReportSummary;
    kind: ExportKind;
    typeKey: string;
    documentId: string | null;
    /**
     * Tranche l3-5b : `documentId` est le porteur coché d'un document attendu (méthode du projet, titre lu à l'ouverture). Il est relu
     * avant l'export (`checkCarrier`) ; un import refusé après l'export le dit.
     */
    carrier?: {
      def: MethodDefinition;
      title: string;
      /** Droits de lire le porteur et d'y ranger une version, relus sans trace juste avant l'export ; absent : non relus. */
      allowed?: () => Promise<boolean>;
    };
    /** Sections facultatives que le compte lit (`permittedSections` de l'écran : droits lus sans trace). */
    sections(): Promise<ReportSection[]>;
  },
  step: (what: string) => void = () => undefined,
  /**
   * DATA-N10 (D-420) : lot de l'écran (`withBatch`, D-314), pour un **document neuf** seulement (`documentId` nul). Fourni, la
   * création du document (étapes 2 et 3) et le rattachement (étape 4) forment un seul lot, après l'export : un arrêt entre les deux
   * (application fermée, panne) ne laisse plus une édition rangée sans être rattachée, qu'une seconde diffusion aurait rangée une
   * deuxième fois ; rien n'est rangé, la diffusion se refait entière. Un rattachement **refusé** (point modifié entre-temps) garde la
   * version rangée et propose « Réessayer le rattachement », comme avant.
   *
   * Vers un document **existant**, jamais de lot : l'import d'une version y enregistre d'abord une copie de travail modifiée hors de
   * l'application, puis remplace cette copie ; ces fichiers ne se défont pas avec un lot annulé (copie de travail écrasée, versions
   * qu'aucune ligne ne cite, version suivante refusée). L'enchaînement d'avant reste : import, puis rattachement avec sa reprise.
   */
  atomic?: Atomic<Caller>,
): Promise<DiffuseOutcome> {
  if (atomic && p.documentId === null) return diffuseInOneLot(call, p, step, atomic);
  let stored: StoredEdition;
  try {
    step('Choix de l’emplacement du fichier…');
    const target = await chooseTarget(call, p.kind, p.projectName, p.report);
    if (!target) return { kind: 'cancelled' };
    if (p.carrier && p.documentId) {
      step('Relecture du document qui recevra l’édition…');
      await checkCarrier(call, p.carrier.def, p.documentId, p.carrier.title, p.kind, p.carrier.allowed);
    }
    step('Export et rangement dans les documents du projet…');
    stored = await storeExport(call, {
      projectId: p.projectId,
      report: p.report,
      kind: p.kind,
      typeKey: p.typeKey,
      documentId: p.documentId,
      target,
      sections: await p.sections(),
      ...(p.carrier && p.documentId ? { carrierTitle: p.carrier.title } : {}),
    });
  } catch (e) {
    // Empreinte différente : la version est rangée mais jamais rattachée ; aucune reprise du rattachement n'est proposée.
    return { kind: 'failed', message: messageOf(e) };
  }
  return retryAttach(call, p.report.id, stored, p.report, step);
}

/** Diffusion vers un **document neuf** (`documentId` nul) : export hors lot, puis création du document et rattachement dans un lot. */
async function diffuseInOneLot(call: Caller, p: Parameters<typeof diffuseReport>[1], step: (what: string) => void, atomic: Atomic<Caller>): Promise<DiffuseOutcome> {
  let params: StoreParams;
  let written: Written;
  try {
    step('Choix de l’emplacement du fichier…');
    const target = await chooseTarget(call, p.kind, p.projectName, p.report);
    if (!target) return { kind: 'cancelled' };
    step('Export du fichier…');
    params = {
      projectId: p.projectId,
      report: p.report,
      kind: p.kind,
      typeKey: p.typeKey,
      documentId: null,
      target,
      sections: await p.sections(),
    };
    written = await exportEdition(call, params);
  } catch (e) {
    return { kind: 'failed', message: messageOf(e) };
  }
  let reached = false;
  try {
    return await atomic(async (c) => {
      step('Rangement dans les documents du projet et rattachement au point…');
      let stored: StoredEdition;
      try {
        stored = await storeWritten(c, params, written);
      } catch (e) {
        // Empreinte différente : la version est rangée (validée avec le lot) mais jamais rattachée, comme sans lot.
        if (e instanceof DiffuseError) {
          reached = true;
          return { kind: 'failed', message: messageOf(e) } as DiffuseOutcome;
        }
        throw e;
      }
      reached = true;
      return retryAttach(c, p.report.id, stored, p.report, step);
    });
  } catch (e) {
    // Rangement refusé (rien n'est écrit), ou lot non validé (délai, espace fermé) : rien n'est rangé ni rattaché.
    return { kind: 'failed', message: reached ? `${messageOf(e)} Rien n’a été rangé ni rattaché : le fichier exporté reste à son emplacement ; diffusez de nouveau.` : messageOf(e) };
  }
}

/** Rattachement (étape 4) : `seen`, le point vu (première tentative) ; absent, « Réessayer le rattachement » (point relu d'abord). */
export async function retryAttach(call: Caller, reportId: string, stored: StoredEdition, seen?: ProgressReportSummary, step: (what: string) => void = () => undefined): Promise<DiffuseOutcome> {
  step('Rattachement au point…');
  try {
    await attachEdition(call, reportId, stored, seen);
    return { kind: 'done', stored };
  } catch (e) {
    return { kind: 'attach-failed', stored, message: attachFailedMessage(stored, messageOf(e)) };
  }
}

/** Ligne d'une édition diffusée : « Version 2 — fichier.pdf — rangée le 14/01/2027 — empreinte 1a2b3c4d5e6f… ». */
export function editionLine(e: { version: number; fileName: string; at: string; sha256: string }): string {
  const day = formatDateFr(e.at.slice(0, 10)) || e.at;
  return `Version ${e.version} — ${e.fileName} — rangée le ${day} — empreinte ${e.sha256.slice(0, 12)}…`;
}
