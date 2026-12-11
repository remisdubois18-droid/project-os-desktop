/**
 * Import de documents existants (UC-06) : un dossier choisi par l'humain → liste des fichiers (rapprochement par titre
 * avec les documents du projet) → sélection → import fichier par fichier par le module Documents
 * (`documents.importFile`) → lot tracé (`imports.recordDocuments`) et compte rendu.
 *
 * Tranche SEC-2b (REV-DO-3 c « un dossier = ligne Import », e « boutons absents ») : l'import d'un dossier n'est proposé
 * (`folderImportAllowed`) et ne commence (`importFolder`) que si le compte peut enregistrer le lot **et** créer des
 * documents — lecture des droits sans trace (`access.status`, `access.myPermissions`) ; sinon refus clair, rien n'est
 * créé. Au clic, le dossier est aussi relu (`imports.scanDocuments`, lecture sans trace) : un fichier coché qui porte
 * désormais un motif (compte devenu partiel, SEC-4 ; lot non enregistrable) fait refuser l'import sans rien créer.
 * Reprise après relecture (R1 à R4) : avant chaque fichier suivant, le compte, les deux droits et le motif du fichier
 * sont relus ; l'import s'arrête dès que le compte a changé, qu'un droit manque, que le fichier porte un motif, ou que
 * l'écran a été quitté (génération `loadGenerations`, comme les chargements d'écran). Un lot n'est jamais enregistré au
 * nom d'un autre compte que celui du clic. « Annuler » est désactivé pendant l'import. Le compte rendu nomme les
 * documents déjà créés (ils restent), sans jamais dire que rien n'a été fait. Après un import, le bouton reste
 * désactivé : un second import passe par une nouvelle lecture du dossier (nouveau lot ; les documents créés y sont
 * reconnus par leur titre, non cochés).
 * Au clic et avant chaque fichier suivant (mode équipe), un fichier coché qui a gagné depuis la lecture un document de
 * même titre (créé entre-temps, hors de cet import) n'est pas importé : ligne « ignoré » du lot (R4 résiduel).
 * Le lot ne cite jamais le document rapproché (relecture 3) : une ligne « ignoré » porte un message neutre, sans
 * référence ni titre (« Déjà présent dans le projet. », ou « le dossier ou le projet a changé depuis la lecture » pour
 * une correspondance gagnée), car `imports.get` rend le texte d'une ligne sans objet à tout lecteur du lot, y compris un
 * compte qui ne lit pas ce document. La référence et le titre ne sont montrés qu'à l'écran, au compte qui fait l'import
 * (`report.matches`, jamais transmis au noyau). Reste (noyau, hors zone) : le nom du fichier, enregistré dans la ligne,
 * laisse deviner le titre d'un document « déjà présent ».
 * Une lecture des droits qui échoue vaut refus, avec son propre message (jamais « le compte a changé ») ; le lot n'est
 * enregistré que si une relecture finale réussit et confirme le compte du clic et son droit.
 * Limite (non atomique, comme `permissionFor`) : au plus un document est créé après le changement (celui dont l'appel
 * est en vol). Si le changement retire le droit du lot ou change le compte, le lot n'est pas enregistré (un lot d'import
 * s'enregistre une seule fois, à la fin, et jamais au nom d'un autre compte) : **tous** les documents déjà créés par cet
 * import restent sans lot. Écran encore ouvert : le compte rendu les nomme. Écran quitté (un changement de compte passe
 * toujours par « Membres ») : l'import est retenu en mémoire de la fenêtre et rappelé à la réouverture de l'écran
 * d'import du même projet, au seul compte du clic ; ce rappel est perdu à la fermeture de l'application, et rien ne le
 * montre à un autre compte ni dans l'historique des imports. Ce n'est pas une protection : le noyau contrôle chaque
 * appel (`documents.importFile` relève de SD, demande D-SEC-1).
 * Réserves du rappel : il reste **muet** tant que l'écran d'import est inaccessible à ce compte — droit du lot retiré,
 * projet clôturé — et un import commencé en mode individuel n'est plus jamais rappelé après le passage au mode équipe
 * (il est retenu sans compte). C'est un instantané du clic, non refiltré par les droits actuels : il peut nommer un
 * document que ce compte ne lit plus. Il n'est réservé au compte du clic que parce qu'un changement de compte démonte
 * l'écran (il n'est pas relu sur les notifications `access_*`). « J'ai pris note » n'oublie que les rappels affichés.
 */
import { useEffect, useRef, useState } from 'react';
import type { DocumentCandidate, DocumentScan, ImportBatchDetail } from '../../../core/contracts/api/imports';
import { normalizeLabel } from '../../../core/imports/convert';
import { versionOrderNotes } from '../../../core/imports/plan';
import { ApiError, call, isAccountChanged, toApiError } from '../../api/client';
import { capabilitiesFor, loadGenerations, permissionFor, type Permission } from '../../components/permissions';
import { plural } from '../../components/text';
import { Button, ErrorBanner, FormField, Spinner } from '../../components/ui';
import type { ProjectContext } from '../types';
import { BatchReport } from './BatchReport';

/** Ligne du lot telle que l'écran la transmet à `imports.recordDocuments`. */
export interface FolderRow {
  fileName: string;
  /** `updated` (S06) : fichier ajouté comme nouvelle version du document créé plus haut dans le lot. */
  outcome: 'created' | 'updated' | 'skipped' | 'error';
  itemId?: string;
  message?: string;
}

/** Résultat d'un import de dossier vu de l'écran (SEC-2b). */
export interface FolderImportReport {
  /** Refus avant tout appel d'écriture : aucun document n'a été créé, aucun lot enregistré. */
  refused: string | null;
  rows: FolderRow[];
  /** Documents réellement créés pendant cet import (ils restent dans le projet, lot enregistré ou non). */
  created: { fileName: string; itemId: string; ref: string; title: string }[];
  /** Import arrêté en cours de route (refus, droit retiré, motif, compte changé, écran quitté) : la raison affichée. */
  interrupted: string | null;
  batch: ImportBatchDetail | null;
  /** Lot non enregistré (refus, compte changé ou erreur) alors que l'import a commencé. */
  batchError: ApiError | null;
  /** Compte du clic (`undefined` en mode individuel, `null` si les droits n'ont pas pu être lus au clic). */
  accountId: string | null | undefined;
  /**
   * Fichiers non importés parce qu'un document de même titre est lu par ce compte : référence et titre, montrés à
   * l'écran au seul compte du clic, **jamais** écrits dans le lot (un autre lecteur du lot pourrait ne pas lire ce
   * document). `gained` : correspondance apparue depuis la lecture du dossier.
   */
  matches: { fileName: string; ref: string; title: string; gained: boolean }[];
}

/**
 * Imports arrêtés écran quitté avec des documents créés sans lot (SEC-2b, limite) : retenus en mémoire de la fenêtre,
 * par projet, et rappelés à la réouverture de l'écran au seul compte du clic. Perdus à la fermeture de l'application.
 */
const unrecorded = new Map<string, FolderImportReport[]>();

/** Retient un import arrêté écran quitté s'il laisse des documents sans lot. */
export function rememberUnrecorded(projectId: string, report: FolderImportReport): void {
  if (report.batch || report.created.length === 0 || report.accountId === null) return;
  unrecorded.set(projectId, [...(unrecorded.get(projectId) ?? []), report]);
}

/** Imports retenus pour ce projet et ce compte (jamais ceux d'un autre compte). */
export function unrecordedFor(projectId: string, accountId: string | undefined): FolderImportReport[] {
  return (unrecorded.get(projectId) ?? []).filter((r) => r.accountId === accountId);
}

/**
 * Le compte a pris note : ses rappels de ce projet sont oubliés — seulement ceux qui lui ont été affichés (`shown`,
 * comparés par identité) quand ils sont donnés ; un rappel retenu après l'affichage reste à montrer.
 */
export function forgetUnrecorded(projectId: string, accountId: string | undefined, shown?: readonly FolderImportReport[]): void {
  const rest = (unrecorded.get(projectId) ?? []).filter((r) => r.accountId !== accountId || (shown !== undefined && !shown.includes(r)));
  if (rest.length) unrecorded.set(projectId, rest);
  else unrecorded.delete(projectId);
}

const RECORD_METHOD = 'imports.recordDocuments';
const CREATE_METHOD = 'documents.importFile';
const SCAN_METHOD = 'imports.scanDocuments';
const NOTHING = 'Aucun document n’a été créé.';
const RECORD_REFUSAL = `Import refusé : votre compte n’a pas la permission « Enregistrer des documents importés » sur ce projet, le lot ne pourrait pas être tracé. ${NOTHING}`;
const VERSION_METHOD = 'documents.importVersion';
const CREATE_REFUSAL = `Import refusé : votre compte n’a pas la permission « Importer un document » sur ce projet. ${NOTHING}`;
const SCAN_REFUSAL = `Import refusé : le dossier n’a pas pu être relu avant l’import. ${NOTHING}`;
const LEFT_REFUSAL = `Import non commencé : l’écran d’import a été quitté. ${NOTHING}`;
const READ_REFUSAL = `Import refusé : les droits de votre compte n’ont pas pu être lus. ${NOTHING}`;
const changedRefusal = (fileName: string, problem: string) =>
  `Import refusé : depuis la lecture du dossier, « ${fileName} » ne peut plus être importé (${problem}). ${NOTHING} Relisez le dossier.`;
const NEXT = 'les fichiers suivants n’ont pas été importés.';
/** S06 : la création ou une version précédente du document a échoué ; les versions suivantes ne sont pas ajoutées ailleurs. */
const VERSION_REFUSAL = `Import refusé : votre compte n’a pas la permission « Importer une version de document » sur ce projet, les versions proposées ne pourraient pas être ajoutées. Séparez-les ou décochez-les. ${NOTHING}`;
const VERSION_STOP = `Import arrêté : votre compte n’a plus la permission « Importer une version de document » sur ce projet ; ${NEXT}`;
export const VERSION_SKIP = 'Non importé : la version précédente de ce document n’a pas pu être importée.';
const ACCOUNT_STOP = `Import arrêté : le compte de ce poste a changé pendant l’import ; ${NEXT}`;
const LEFT_STOP = `Import arrêté : l’écran d’import a été quitté ; ${NEXT}`;
const RECORD_STOP = `Import arrêté : votre compte n’a plus la permission « Enregistrer des documents importés » sur ce projet ; ${NEXT}`;
const CREATE_STOP = `Import arrêté : votre compte n’a plus la permission « Importer un document » sur ce projet ; ${NEXT}`;
const SCAN_STOP = `Import arrêté : le dossier n’a pas pu être relu ; ${NEXT}`;
const READ_STOP = `Import arrêté : les droits de votre compte n’ont pas pu être relus ; ${NEXT}`;
const motiveStop = (fileName: string, problem: string) => `Import arrêté : « ${fileName} » ne peut plus être importé (${problem}) ; ${NEXT}`;
const ACCOUNT_BATCH = 'Le lot d’import n’a pas été enregistré : le compte de ce poste a changé pendant l’import (un lot n’est jamais enregistré au nom d’un autre compte).';
const RECORD_LOST = 'Le lot d’import n’a pas été enregistré : votre compte n’a plus la permission « Enregistrer des documents importés » sur ce projet.';
const READ_LOST = 'Le lot d’import n’a pas été enregistré : les droits de votre compte n’ont pas pu être relus (un lot n’est enregistré qu’une fois le compte du clic et son droit confirmés).';
/**
 * Messages des lignes « ignoré » enregistrées dans le lot : neutres, sans référence ni titre du document rapproché (le
 * lot est lu par d'autres comptes, qui peuvent ne pas lire ce document). Le détail reste à l'écran (`report.matches`).
 */
export const ALREADY_PRESENT = 'Déjà présent dans le projet.';
export const GAINED_SKIP = 'Non importé : le dossier ou le projet a changé depuis la lecture ; relisez le dossier.';

/** Droit lu sans trace ; une lecture qui échoue vaut refus (prudent : rien n'est proposé ni créé). */
async function right(method: string, projectId: string): Promise<Permission> {
  try {
    return await permissionFor(method, projectId);
  } catch {
    return 'no';
  }
}

/**
 * Le compte peut-il importer un dossier dans ce projet ? Il faut enregistrer le lot (sans condition) et créer des
 * documents (`partial` admis : un droit limité à un type ; le noyau décide fichier par fichier). Mode individuel : oui.
 */
export async function folderImportAllowed(projectId: string): Promise<boolean> {
  const [record, create] = await Promise.all([right(RECORD_METHOD, projectId), right(CREATE_METHOD, projectId)]);
  return record === 'yes' && create !== 'no';
}

/**
 * Sélection par défaut de l'écran : fichiers sans motif et sans document de même titre (jamais un doublon coché) ; S06 : les
 * fichiers d'un groupe de versions dont le titre proposé est déjà celui d'un document ne sont pas cochés non plus.
 */
export function defaultSelection(scan: DocumentScan): Set<string> {
  const matched = new Set((scan.versionGroups ?? []).filter((g) => g.match).flatMap((g) => g.files));
  return new Set(scan.files.filter((f) => !f.problem && !f.match && !matched.has(f.fileName)).map((f) => f.fileName));
}

/**
 * S06 (s06-versions) : fichiers retenus comme versions d'un seul document, dans l'ordre des versions, avec le titre du
 * document. Proposés par l'examen du dossier (`scan.versionGroups`), corrigés par Claire (ordre, séparation) ; seuls ceux-là
 * sont importés comme versions (aucune fusion que l'écran n'a pas montrée).
 */
export interface VersionChoice {
  /** Identifiant stable du groupe à l'écran : premier fichier proposé (deux groupes peuvent porter le même titre). */
  id: string;
  title: string;
  files: string[];
}

/** Groupes proposés par l'examen du dossier, tels quels. */
export function defaultGroups(scan: DocumentScan): VersionChoice[] {
  return (scan.versionGroups ?? []).map((g) => ({ id: g.files[0]!, title: g.title, files: [...g.files] }));
}

/** Claire sépare un fichier : il devient un document à part ; un groupe réduit à un fichier disparaît. */
export function separateFile(groups: readonly VersionChoice[], fileName: string): VersionChoice[] {
  return groups.map((g) => ({ ...g, files: g.files.filter((f) => f !== fileName) })).filter((g) => g.files.length >= 2);
}

/** Claire déplace un fichier d'un rang dans l'ordre des versions de son groupe (sans effet au bord). */
export function moveFile(groups: readonly VersionChoice[], fileName: string, delta: -1 | 1): VersionChoice[] {
  return groups.map((g) => {
    const i = g.files.indexOf(fileName);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= g.files.length) return g;
    const files = [...g.files];
    [files[i], files[j]] = [files[j]!, files[i]!];
    return { ...g, files };
  });
}

/** Remarques sur l'ordre actuel d'un groupe (conflit de date, nom ambigu) : règle du plan d'import, rejouée sur l'ordre choisi. */
export function groupNotes(scan: DocumentScan, group: VersionChoice): string[] {
  const byName = new Map(scan.files.map((f) => [f.fileName, f]));
  return versionOrderNotes(group.files.flatMap((name) => (byName.has(name) ? [{ fileName: name, modifiedAt: byName.get(name)!.modifiedAt }] : [])));
}

/** Documents et versions ajoutées que donnerait la sélection : le premier fichier coché d'un groupe crée le document. */
export function selectionCounts(selected: ReadonlySet<string>, groups: readonly VersionChoice[]): { documents: number; versions: number } {
  let versions = 0;
  for (const g of groups) versions += Math.max(0, g.files.filter((f) => selected.has(f)).length - 1);
  return { documents: selected.size - versions, versions };
}

/**
 * Compte et droits du moment, lus sans trace. `accountId` : `undefined` en mode individuel. `null` : la lecture a
 * échoué (tout est refusé, avec son propre message : rien ne dit que le compte a changé).
 */
interface Situation {
  accountId: string | null | undefined;
  record: Permission;
  create: Permission;
  scan: Permission;
  /** S06 : ajouter une version à un document (`documents.importVersion`), utile si un groupe a deux fichiers cochés. */
  version: Permission;
}

async function situation(projectId: string): Promise<Situation | null> {
  try {
    const status = await call('access.status');
    if (!status.team) return { accountId: undefined, record: 'yes', create: 'yes', scan: 'yes', version: 'yes' };
    const mine = { capabilities: await capabilitiesFor(status.currentAccount?.id ?? null, projectId) };
    const of = (method: string): Permission => {
      const decision = mine.capabilities.find((c) => c.method === method)?.decision;
      return decision === 'always' || decision === 'granted' ? 'yes' : decision === 'partial' ? 'partial' : 'no';
    };
    return { accountId: status.currentAccount?.id ?? null, record: of(RECORD_METHOD), create: of(CREATE_METHOD), scan: of(SCAN_METHOD), version: of(VERSION_METHOD) };
  } catch {
    return null;
  }
}

type DocMatch = { itemId: string; ref: string; title: string };
/** Motifs et correspondances des fichiers ; S06 : `groups`, correspondance actuelle du titre de chaque groupe proposé. */
type Fresh = Map<string, Pick<DocumentCandidate, 'problem' | 'match'>> & { groups?: Map<string, DocMatch | null> };

/** Motifs et correspondances actuels des fichiers du dossier (relecture sans trace) ; `null` si la relecture échoue. */
async function motives(projectId: string, scan: DocumentScan, typeKey: string): Promise<Fresh | null> {
  try {
    const fresh = await call('imports.scanDocuments', { projectId, directory: scan.directory, typeKey });
    const files: Fresh = new Map(fresh.files.map((f) => [f.fileName, { problem: f.problem, match: f.match }]));
    files.groups = new Map((fresh.versionGroups ?? []).map((g) => [normalizeLabel(g.title), g.match]));
    return files;
  } catch {
    return null;
  }
}

/** Motif actuel d'un fichier ; un fichier disparu du dossier en a un. */
function motiveOf(current: Fresh, fileName: string): string | null {
  return current.has(fileName) ? current.get(fileName)!.problem : 'fichier absent du dossier';
}

/**
 * Document de même titre apparu depuis la lecture du dossier (R4 résiduel) : le fichier n'en avait pas à la lecture, en
 * a un maintenant, et ce n'est pas un document créé par cet import (deux fichiers de même titre restent importés).
 */
function gainedOf(current: Fresh, file: DocumentCandidate, createdIds: ReadonlySet<string>) {
  const match = current.get(file.fileName)?.match ?? null;
  return !file.match && match && !createdIds.has(match.itemId) ? match : null;
}

/**
 * S06 : document du titre d'un groupe apparu depuis la lecture du dossier (le document serait créé sous ce titre, pas sous
 * celui du fichier) ; même règle que `gainedOf`.
 */
function groupGainedOf(current: Fresh, scan: DocumentScan, group: VersionChoice, createdIds: ReadonlySet<string>): DocMatch | null {
  const key = normalizeLabel(group.title);
  const was = (scan.versionGroups ?? []).find((g) => normalizeLabel(g.title) === key)?.match ?? null;
  const now = current.groups?.get(key) ?? null;
  return !was && now && !createdIds.has(now.itemId) ? now : null;
}

/**
 * Enchaînement de l'écran.
 * 1. Au clic : compte et droits (lot, création, relecture du dossier) lus sans trace, puis dossier relu ; un droit
 *    absent, une lecture en échec ou un fichier coché qui porte désormais un motif → refus, aucun appel d'écriture. Un
 *    fichier coché qui a gagné depuis la lecture un document de même titre n'est pas importé (ligne « ignoré »).
 * 2. Chaque fichier coché sans motif (un fichier à motif n'est jamais importé, même coché) part par
 *    `documents.importFile` avec la provenance du lot. S06 : les fichiers d'un groupe de versions (`groups`, montré à l'écran)
 *    se suivent dans l'ordre choisi ; le premier coché crée le document, sous le titre du groupe, les suivants lui sont
 *    ajoutés par `documents.importVersion` (ligne « version ajoutée » du lot). Un échec dans le groupe arrête le groupe : les
 *    versions suivantes sont « ignorées », jamais rangées ailleurs ni dans un autre ordre. Avant chaque fichier suivant : écran toujours ouvert
 *    (`isCurrent`), même compte, deux droits, motif et correspondance du fichier relus ; sinon arrêt, fichiers suivants
 *    « ignorés ». Un refus `FORBIDDEN` ou `account_changed` sur un fichier arrête aussi l'import.
 * 3. Le lot : jamais si le compte a changé (il serait enregistré au nom d'un autre compte) ni si les droits n'ont pas pu
 *    être relus ; droit du lot relu avant l'appel (sans lui, l'appel n'est pas fait, aucun refus inscrit). Écran
 *    quitté : la boucle s'arrête, le lot des fichiers déjà créés est enregistré (même compte, droit relu) pour qu'ils
 *    restent tracés ; sinon l'écran retient l'import pour le rappeler (`rememberUnrecorded`).
 */
export async function importFolder(
  projectId: string,
  scan: DocumentScan,
  typeKey: string,
  selected: ReadonlySet<string>,
  onProgress: (text: string) => void = () => undefined,
  isCurrent: () => boolean = () => true,
  groups: readonly VersionChoice[] = [],
): Promise<FolderImportReport> {
  const report: FolderImportReport = { refused: null, rows: [], created: [], interrupted: null, batch: null, batchError: null, accountId: null, matches: [] };
  const start = await situation(projectId);
  if (!start) return { ...report, refused: READ_REFUSAL };
  report.accountId = start.accountId;
  if (start.record !== 'yes') return { ...report, refused: RECORD_REFUSAL };
  if (start.create === 'no') return { ...report, refused: CREATE_REFUSAL };
  if (start.scan === 'no') return { ...report, refused: SCAN_REFUSAL };
  // S06 : un groupe dont deux fichiers sont cochés ajoutera des versions ; sans ce droit, refus avant toute écriture.
  const importable = (name: string) => selected.has(name) && !scan.files.find((f) => f.fileName === name)?.problem;
  const needsVersion = groups.some((g) => g.files.filter(importable).length > 1);
  if (needsVersion && start.version === 'no') return { ...report, refused: VERSION_REFUSAL };
  const first = await motives(projectId, scan, typeKey);
  if (!first) return { ...report, refused: SCAN_REFUSAL };
  const createdIds = new Set<string>();
  /** Fichiers cochés qui ont gagné un document de même titre depuis la lecture : non importés (détail pour l'écran). */
  const gained = new Map<string, { ref: string; title: string }>();
  /** S06 : premier fichier importable de chaque groupe, celui qui crée le document sous le titre du groupe. */
  const creators = new Map<string, VersionChoice>();
  for (const g of groups) {
    const c = g.files.find(importable);
    if (c) creators.set(c, g);
  }
  for (const f of scan.files) {
    if (!selected.has(f.fileName) || f.problem) continue;
    const problem = motiveOf(first, f.fileName);
    if (problem) return { ...report, refused: changedRefusal(f.fileName, problem) };
    const creatorOf = creators.get(f.fileName);
    const match = creatorOf ? (groupGainedOf(first, scan, creatorOf, createdIds) ?? gainedOf(first, f, createdIds)) : gainedOf(first, f, createdIds);
    if (match) gained.set(f.fileName, match);
  }
  const files = scan.files.filter((f) => selected.has(f.fileName) && !f.problem && !gained.has(f.fileName));
  if (!isCurrent()) return { ...report, refused: LEFT_REFUSAL };

  /** Avant un fichier suivant : la raison d'arrêter, celle de ne pas importer ce seul fichier, ou `null`. */
  const recheck = async (file: DocumentCandidate, creating: VersionChoice | null, adding: boolean): Promise<{ text: string; account?: true } | { skip: { ref: string; title: string } } | null> => {
    if (!isCurrent()) return { text: LEFT_STOP };
    const now = await situation(projectId);
    if (!now) return { text: READ_STOP };
    if (now.accountId !== start.accountId) return { text: ACCOUNT_STOP, account: true };
    if (now.record !== 'yes') return { text: RECORD_STOP };
    if (now.create === 'no') return { text: CREATE_STOP };
    if (adding && now.version === 'no') return { text: VERSION_STOP };
    let match: { ref: string; title: string } | null = null;
    if (now.accountId !== undefined) {
      // Mode équipe : le motif peut changer avec les droits (compte devenu partiel, SEC-4).
      if (now.scan === 'no') return { text: SCAN_STOP };
      const current = await motives(projectId, scan, typeKey);
      if (!current) return { text: SCAN_STOP };
      const problem = motiveOf(current, file.fileName);
      if (problem) return { text: motiveStop(file.fileName, problem) };
      // Version ajoutée au document de ce lot : aucun titre n'est créé, pas de correspondance à chercher.
      if (!adding) match = (creating ? groupGainedOf(current, scan, creating, createdIds) : null) ?? gainedOf(current, file, createdIds);
    }
    // Dernier contrôle juste avant l'appel : l'écran a pu être quitté pendant ces lectures (compte choisi dans « Membres »).
    if (!isCurrent()) return { text: LEFT_STOP };
    return match ? { skip: match } : null;
  };

  // S06 : ordre de passage — celui du dossier, chaque groupe de versions placé d'un bloc, à son premier fichier.
  const groupOf = new Map<string, VersionChoice>();
  for (const g of groups) for (const name of g.files) groupOf.set(name, g);
  const byName = new Map(scan.files.map((f) => [f.fileName, f]));
  const sequence: DocumentCandidate[] = [];
  const placed = new Set<string>();
  for (const f of scan.files) {
    for (const name of groupOf.get(f.fileName)?.files ?? [f.fileName]) {
      const c = byName.get(name);
      if (c && !placed.has(name)) {
        placed.add(name);
        sequence.push(c);
      }
    }
  }
  /** Document créé par le premier fichier importé de chaque groupe, ou échec qui arrête le groupe. */
  const docOf = new Map<VersionChoice, { itemId: string } | 'failed' | 'gained'>();

  let stop: { text: string; account?: true; skipped: string } | null = null;
  let index = 0;
  for (const f of sequence) {
    if (!selected.has(f.fileName) || f.problem) {
      report.rows.push({ fileName: f.fileName, outcome: 'skipped', message: f.problem ?? (f.match ? ALREADY_PRESENT : 'Non sélectionné') });
      if (!f.problem && f.match) report.matches.push({ fileName: f.fileName, ref: f.match.ref, title: f.match.title, gained: false });
      continue;
    }
    const group = groupOf.get(f.fileName);
    const target = group ? docOf.get(group) : undefined;
    if (target === 'failed' || target === 'gained') {
      report.rows.push({ fileName: f.fileName, outcome: 'skipped', message: target === 'failed' ? VERSION_SKIP : GAINED_SKIP });
      continue;
    }
    const won = gained.get(f.fileName);
    if (won) {
      // S06 : le document du groupe n'est pas créé ; ses autres fichiers ne deviennent pas un second document de ce titre.
      if (group) docOf.set(group, 'gained');
      report.rows.push({ fileName: f.fileName, outcome: 'skipped', message: GAINED_SKIP });
      report.matches.push({ fileName: f.fileName, ref: won.ref, title: won.title, gained: true });
      continue;
    }
    if (!stop && index > 0) {
      const reason = await recheck(f, group && !target ? group : null, !!target);
      if (reason && 'skip' in reason) {
        if (group) docOf.set(group, 'gained');
        report.rows.push({ fileName: f.fileName, outcome: 'skipped', message: GAINED_SKIP });
        report.matches.push({ fileName: f.fileName, ref: reason.skip.ref, title: reason.skip.title, gained: true });
        continue;
      }
      if (reason) stop = { ...reason, skipped: 'Non importé : import arrêté.' };
    }
    if (stop) {
      report.rows.push({ fileName: f.fileName, outcome: 'skipped', message: stop.skipped });
      continue;
    }
    index++;
    onProgress(`Import du fichier ${index} sur ${files.length} : ${f.fileName}`);
    try {
      if (target) {
        await call('documents.importVersion', { documentId: target.itemId, sourcePath: f.path, note: `Importé du dossier « ${folderName(scan.directory)} » : fichier « ${f.fileName} ».` });
        report.rows.push({ fileName: f.fileName, outcome: 'updated', itemId: target.itemId });
        continue;
      }
      const doc = await call('documents.importFile', {
        projectId,
        typeKey,
        sourcePath: f.path,
        title: group ? group.title : f.title,
        origin: { kind: 'import', importId: scan.batchId, sourceLabel: `${f.fileName} (dossier « ${folderName(scan.directory)} »)` },
      });
      createdIds.add(doc.item.id);
      if (group) docOf.set(group, { itemId: doc.item.id });
      report.rows.push({ fileName: f.fileName, outcome: 'created', itemId: doc.item.id });
      report.created.push({ fileName: f.fileName, itemId: doc.item.id, ref: doc.item.ref, title: doc.item.title });
    } catch (e) {
      const err = toApiError(e);
      if (group) docOf.set(group, 'failed');
      report.rows.push({ fileName: f.fileName, outcome: 'error', message: err.message });
      // Refus `account_changed` : arrêt ; le lot ne sera enregistré que si le compte relu à la fin est celui du clic.
      if (isAccountChanged(err)) stop = { text: ACCOUNT_STOP, skipped: 'Non importé : import arrêté.' };
      else if (err.code === 'FORBIDDEN') stop = { text: `Import arrêté après un refus : ${err.message}`, skipped: 'Non importé : import arrêté après un refus.' };
    }
  }
  report.interrupted = stop?.text ?? null;
  if (stop?.account) {
    report.batchError = new ApiError('CONFLICT', ACCOUNT_BATCH);
    return report;
  }
  const end = await situation(projectId);
  if (!end) {
    report.batchError = new ApiError('INTERNAL', READ_LOST);
    return report;
  }
  if (end.accountId !== start.accountId) {
    report.interrupted ??= ACCOUNT_STOP;
    report.batchError = new ApiError('CONFLICT', ACCOUNT_BATCH);
    return report;
  }
  if (end.record !== 'yes') {
    report.batchError = new ApiError('FORBIDDEN', RECORD_LOST);
    return report;
  }
  try {
    report.batch = await call('imports.recordDocuments', { projectId, batchId: scan.batchId, directory: scan.directory, typeKey, results: report.rows });
  } catch (e) {
    report.batchError = toApiError(e);
  }
  return report;
}

function folderName(directory: string): string {
  return directory.split(/[\\/]/).filter(Boolean).pop() ?? directory;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} Mo`;
}

export function DocumentsImport({ ctx, onFinished }: { ctx: ProjectContext; onFinished: () => void }) {
  const [directory, setDirectory] = useState('');
  const [scan, setScan] = useState<DocumentScan | null>(null);
  const [typeKey, setTypeKey] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  /** S06 : versions d'un même document retenues (proposées à la lecture du dossier, corrigées par Claire). */
  const [groups, setGroups] = useState<VersionChoice[]>([]);
  const [progress, setProgress] = useState<string | null>(null);
  const [result, setResult] = useState<ImportBatchDetail | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  /** Import commencé sans lot enregistré (SEC-2b) : compte rendu de ce qui a été fait ; bouton d'import désactivé. */
  const [incomplete, setIncomplete] = useState<FolderImportReport | null>(null);
  /** Refus reçu en cours d'import, lot enregistré malgré tout : rappelé au-dessus du compte rendu. */
  const [interrupted, setInterrupted] = useState<string | null>(null);
  /** Documents déjà présents rapprochés au clic : montrés au seul compte du clic, absents du lot enregistré. */
  const [matches, setMatches] = useState<FolderImportReport['matches']>([]);
  /** Un import en cours : un second clic (même avant le rendu suivant) ne relance rien. */
  const running = useRef(false);
  /** Écran quitté : l'import en cours cesse d'appeler le noyau avant le fichier suivant (R1, R4). */
  const [generations] = useState(loadGenerations);
  useEffect(() => () => generations.cancel(), [generations]);
  /** Imports arrêtés écran quitté, documents laissés sans lot : rappelés au seul compte du clic (limite SEC-2b). */
  const [reminder, setReminder] = useState<{ accountId: string | undefined; reports: FolderImportReport[] } | null>(null);
  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const status = await call('access.status');
        const accountId = status.team ? status.currentAccount?.id : undefined;
        if (status.team && !accountId) return;
        const reports = unrecordedFor(ctx.project.id, accountId);
        if (live && reports.length) setReminder({ accountId, reports });
      } catch {
        // Lecture du compte en échec : pas de rappel (il n'est jamais montré sans compte confirmé).
      }
    })();
    return () => {
      live = false;
    };
  }, [ctx.project.id]);

  const analyse = async (dir: string, type: string | null) => {
    setError(null);
    try {
      const s = await call('imports.scanDocuments', { projectId: ctx.project.id, directory: dir, ...(type ? { typeKey: type } : {}) });
      setScan(s);
      setTypeKey(s.typeKey);
      setSelected(defaultSelection(s));
      setGroups(defaultGroups(s));
      setIncomplete(null);
    } catch (e) {
      setError(toApiError(e));
    }
  };

  const browse = async () => {
    try {
      const dir = await call('shell.chooseDirectory', { title: 'Dossier des documents existants' });
      if (!dir) return;
      setDirectory(dir);
      await analyse(dir, typeKey);
    } catch (e) {
      setError(toApiError(e));
    }
  };

  const run = async () => {
    if (!scan || !typeKey || running.current || incomplete) return;
    running.current = true;
    const isCurrent = generations.start();
    setError(null);
    setProgress('Vérification des droits…');
    try {
      const report = await importFolder(ctx.project.id, scan, typeKey, selected, setProgress, isCurrent, groups);
      if (!isCurrent()) {
        // Écran quitté : des documents créés sans lot seraient muets ; ils sont rappelés à la réouverture.
        rememberUnrecorded(ctx.project.id, report);
        return;
      }
      if (report.refused) setError(new ApiError('FORBIDDEN', report.refused));
      else if (report.batch) {
        setInterrupted(report.interrupted);
        setMatches(report.matches);
        setResult(report.batch);
      } else setIncomplete(report);
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setProgress(null);
      running.current = false;
    }
  };

  if (result) {
    return (
      <section className="imports-card" aria-labelledby="imports-docs-done">
        <h2 id="imports-docs-done">Compte rendu de l’import de documents</h2>
        <p role="status">
          {plural(result.counts.created, 'document importé', 'documents importés')}, {result.counts.updated > 0 && `${plural(result.counts.updated, 'version ajoutée', 'versions ajoutées')}, `}
          {plural(result.counts.skipped, 'ignoré', 'ignorés')}, {plural(result.counts.error, 'en erreur', 'en erreur')}.
        </p>
        {interrupted && <ErrorBanner error={{ message: interrupted }} />}
        <MatchesNote matches={matches} />
        <BatchReport batch={result} />
        <div className="imports-actions">
          <Button onClick={() => ctx.showTab('documents')}>Voir les documents</Button>
          <Button onClick={onFinished}>Fermer</Button>
        </div>
      </section>
    );
  }

  if (incomplete) return <IncompleteReport report={incomplete} error={error} ctx={ctx} onRescan={() => scan && void analyse(scan.directory, typeKey)} onFinished={onFinished} />;

  return (
    <section className="imports-card" aria-labelledby="imports-docs-title">
      <h2 id="imports-docs-title">Importer des documents existants</h2>
      <p className="small muted">Chaque fichier devient un document du projet (version 1), géré par le module Documents. Les sous-dossiers ne sont pas parcourus.</p>
      {reminder && (
        <UnrecordedReminder
          reports={reminder.reports}
          onDismiss={() => {
            forgetUnrecorded(ctx.project.id, reminder.accountId, reminder.reports);
            setReminder(null);
          }}
        />
      )}
      <ErrorBanner error={error} />
      <FormField label="Dossier" htmlFor="imports-docs-dir" required>
        <div className="input-row">
          <input id="imports-docs-dir" value={directory} onChange={(e) => setDirectory(e.target.value)} placeholder="Chemin du dossier" />
          <Button onClick={() => void browse()} disabled={!!progress}>
            Parcourir…
          </Button>
          <Button onClick={() => void analyse(directory, typeKey)} disabled={!directory.trim() || !!progress}>
            Lister les fichiers
          </Button>
        </div>
      </FormField>
      {scan && (
        <>
          {scan.types.length > 1 && (
            <FormField label="Type de document" htmlFor="imports-docs-type">
              <select id="imports-docs-type" value={typeKey ?? ''} disabled={!!progress} onChange={(e) => void analyse(scan.directory, e.target.value)}>
                {scan.types.map((t) => (
                  <option key={t.key} value={t.key}>
                    {t.label}
                  </option>
                ))}
              </select>
            </FormField>
          )}
          {scan.files.length === 0 ? (
            <p className="muted">Ce dossier ne contient aucun fichier.</p>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <caption className="sr-only">Fichiers du dossier</caption>
                <thead>
                  <tr>
                    <th scope="col">Importer</th>
                    <th scope="col">Fichier</th>
                    <th scope="col">Taille</th>
                    <th scope="col">Titre proposé</th>
                    <th scope="col">Remarque</th>
                  </tr>
                </thead>
                <tbody>
                  {scan.files.map((f) => (
                    <tr key={f.fileName} data-file={f.fileName}>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={`Importer ${f.fileName}`}
                          checked={selected.has(f.fileName)}
                          disabled={!!f.problem || !!progress}
                          onChange={(e) => {
                            const next = new Set(selected);
                            if (e.target.checked) next.add(f.fileName);
                            else next.delete(f.fileName);
                            setSelected(next);
                          }}
                        />
                      </td>
                      <td>{f.fileName}</td>
                      <td className="nowrap">{formatSize(f.size)}</td>
                      <td>{versionLabel(groups, f.fileName) ?? f.title}</td>
                      <td className="small">
                        {f.problem ?? (f.match ? `Un document porte déjà ce titre : ${f.match.ref} (non coché par défaut)` : '')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {(groups.length > 0 || (scan.versionGroups ?? []).length > 0) && (
            <VersionGroups
              scan={scan}
              groups={groups}
              disabled={!!progress}
              onMove={(fileName, delta) => setGroups(moveFile(groups, fileName, delta))}
              onSeparate={(fileName) => setGroups(separateFile(groups, fileName))}
              onReset={() => setGroups(defaultGroups(scan))}
            />
          )}
          <div className="imports-actions">
            <Button variant="primary" disabled={selected.size === 0 || !!progress || !!incomplete} onClick={() => void run()}>
              {importLabel(selectionCounts(selected, groups))}
            </Button>
            {/* Pendant l'import, « Annuler » est désactivé (R4) : l'écran ne se ferme pas sur un import en cours. */}
            <Button onClick={onFinished} disabled={!!progress}>
              Annuler
            </Button>
            {progress && <Spinner label={progress} />}
          </div>
        </>
      )}
    </section>
  );
}

function extensionOf(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  return dot > 0 ? fileName.slice(dot).toLowerCase() : 'sans extension';
}

/** Libellé du bouton : documents créés, et versions ajoutées s'il y en a (sans elles, libellé d'avant S06). */
function importLabel(c: { documents: number; versions: number }): string {
  const docs = `Importer ${plural(c.documents, 'document', 'documents')}`;
  return c.versions > 0 ? `${docs} et ${plural(c.versions, 'version ajoutée', 'versions ajoutées')}` : docs;
}

/** Colonne « Titre proposé » d'un fichier d'un groupe : « Version N de « titre » ». */
function versionLabel(groups: readonly VersionChoice[], fileName: string): string | null {
  for (const g of groups) {
    const i = g.files.indexOf(fileName);
    if (i >= 0) return `Version ${i + 1} de « ${g.title} »`;
  }
  return null;
}

/**
 * S06 : versions d'un même document proposées. Chaque groupe montre son titre, l'ordre des versions, les remarques (conflit de
 * date, nom ambigu, document de même titre) ; Claire monte, descend ou sépare un fichier, ou rétablit les groupes proposés.
 */
function VersionGroups({
  scan,
  groups,
  disabled,
  onMove,
  onSeparate,
  onReset,
}: {
  scan: DocumentScan;
  groups: readonly VersionChoice[];
  disabled: boolean;
  onMove: (fileName: string, delta: -1 | 1) => void;
  onSeparate: (fileName: string) => void;
  onReset: () => void;
}) {
  return (
    <section aria-labelledby="imports-docs-versions" data-testid="imports-docs-versions">
      <h3 id="imports-docs-versions">Versions d’un même document</h3>
      <p className="small muted">
        Ces fichiers portent le même nom, à la marque de version près : chaque groupe devient un seul document, dont ils sont les versions dans l’ordre ci-dessous (nom, puis date du fichier).
        Vérifiez l’ordre ; séparez un fichier pour en faire un document à part.
      </p>
      {groups.length === 0 && <p className="small">Tous les fichiers ont été séparés : chacun deviendra un document.</p>}
      {groups.map((g) => {
        const match = (scan.versionGroups ?? []).find((x) => x.files[0] === g.id)?.match ?? null;
        const notes = groupNotes(scan, g);
        // Deux groupes peuvent porter le même titre (extensions différentes) : l'extension les distingue.
        const label = `« ${g.title} » (${extensionOf(g.id)})`;
        return (
          <div key={g.id} className="imports-card" data-version-group={g.title}>
            <strong>Document {label}</strong>
            {match && <p className="small">Un document porte déjà ce titre : {match.ref} (fichiers non cochés par défaut).</p>}
            {notes.length > 0 && (
              <div className="banner banner-warning" role="note" data-testid="imports-docs-version-notes">
                <ul>
                  {notes.map((n) => (
                    <li key={n}>{n}</li>
                  ))}
                </ul>
              </div>
            )}
            <ol aria-label={`Versions de ${label}`}>
              {g.files.map((name, i) => (
                <li key={name} data-version-file={name}>
                  {name}{' '}
                  <Button size="sm" disabled={disabled || i === 0} onClick={() => onMove(name, -1)} aria-label={`Monter ${name}`}>
                    Monter
                  </Button>{' '}
                  <Button size="sm" disabled={disabled || i === g.files.length - 1} onClick={() => onMove(name, 1)} aria-label={`Descendre ${name}`}>
                    Descendre
                  </Button>{' '}
                  <Button size="sm" disabled={disabled} onClick={() => onSeparate(name)} aria-label={`Séparer ${name}`}>
                    Séparer
                  </Button>
                </li>
              ))}
            </ol>
          </div>
        );
      })}
      <Button size="sm" disabled={disabled} onClick={onReset}>
        Rétablir les groupes proposés
      </Button>
    </section>
  );
}

/**
 * Détail des fichiers non importés parce qu'un document de même titre existe : vu par le compte qui fait l'import (le
 * rapprochement ne porte que sur les documents qu'il lit), jamais enregistré dans le lot.
 */
function MatchesNote({ matches }: { matches: FolderImportReport['matches'] }) {
  if (matches.length === 0) return null;
  return (
    <div className="small muted" data-testid="imports-docs-matches">
      <p>Fichiers non importés parce qu’un document de même titre existe dans le projet (détail affiché à votre compte seulement, non enregistré dans le lot) :</p>
      <ul aria-label="Documents déjà présents">
        {matches.map((m) => (
          <li key={m.fileName}>
            {m.fileName} : {m.ref} « {m.title} »{m.gained ? ' (créé depuis la lecture du dossier)' : ''}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Rappel d'imports arrêtés écran quitté (SEC-2b, limite) : documents créés par ce compte, restés sans lot. */
function UnrecordedReminder({ reports, onDismiss }: { reports: FolderImportReport[]; onDismiss: () => void }) {
  const created = reports.flatMap((r) => r.created);
  return (
    <div className="banner banner-error" role="alert" data-testid="imports-docs-unrecorded">
      <strong>
        {created.length > 1
          ? `Un import précédent s’est arrêté après que l’écran a été quitté : ${created.length} documents ont été créés et restent dans le projet, sans lot d’import qui les rattache :`
          : 'Un import précédent s’est arrêté après que l’écran a été quitté : 1 document a été créé et reste dans le projet, sans lot d’import qui le rattache :'}
      </strong>
      <ul aria-label="Documents créés sans lot">
        {created.map((c) => (
          <li key={c.itemId}>
            {c.ref} « {c.title} » (fichier {c.fileName})
          </li>
        ))}
      </ul>
      {[...new Set(reports.map((r) => r.batchError?.message).filter(Boolean))].map((m) => (
        <div key={m}>{m}</div>
      ))}
      <Button onClick={onDismiss}>J’ai pris note</Button>
    </div>
  );
}

/**
 * Compte rendu d'un import commencé dont le lot n'a pas été enregistré (SEC-2b) : il dit ce qui a été fait — les
 * documents créés restent dans le projet, sans lot qui les rattache — et ce qui ne l'a pas été. Pas de relance sur la
 * même lecture : « Relister les fichiers » relit le dossier (nouveau lot ; les documents créés y sont reconnus).
 */
function IncompleteReport({
  report,
  error,
  ctx,
  onRescan,
  onFinished,
}: {
  report: FolderImportReport;
  error: ApiError | null;
  ctx: ProjectContext;
  onRescan: () => void;
  onFinished: () => void;
}) {
  const errors = report.rows.filter((r) => r.outcome === 'error');
  return (
    <section className="imports-card" aria-labelledby="imports-docs-incomplete" data-testid="imports-docs-incomplete">
      <h2 id="imports-docs-incomplete">Compte rendu de l’import de documents : lot non enregistré</h2>
      <div className="banner banner-error" role="alert">
        <strong>{report.batchError?.message ?? 'Le lot d’import n’a pas été enregistré.'}</strong>
        {report.interrupted && <div>{report.interrupted}</div>}
      </div>
      {/* Échec de « Relister les fichiers » : affiché ici (il était muet). */}
      <ErrorBanner error={error} />
      <MatchesNote matches={report.matches} />
      {report.created.length > 0 ? (
        <>
          <p role="status" data-testid="imports-docs-created-count">
            {report.created.length > 1
              ? `${report.created.length} documents ont été créés et restent dans le projet, sans lot d’import qui les rattache :`
              : '1 document a été créé et reste dans le projet, sans lot d’import qui le rattache :'}
          </p>
          <ul aria-label="Documents créés" data-testid="imports-docs-created">
            {report.created.map((c) => (
              <li key={c.itemId} data-item-ref={c.ref}>
                {c.ref} « {c.title} » (fichier {c.fileName})
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p role="status" data-testid="imports-docs-created-count">
          Aucun document n’a été créé.
        </p>
      )}
      {errors.length > 0 && (
        <>
          <p>{plural(errors.length, 'fichier non importé', 'fichiers non importés')} :</p>
          <ul aria-label="Fichiers non importés">
            {errors.map((r) => (
              <li key={r.fileName}>
                {r.fileName} : {r.message}
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="imports-actions">
        {report.created.length > 0 && <Button onClick={() => ctx.showTab('documents')}>Voir les documents</Button>}
        <Button onClick={onRescan}>Relister les fichiers</Button>
        <Button onClick={onFinished}>Fermer</Button>
      </div>
    </section>
  );
}
