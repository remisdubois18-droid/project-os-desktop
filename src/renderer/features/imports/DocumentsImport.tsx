/**
 * Import de documents existants (UC-06) : un dossier choisi par l'humain → liste des fichiers (rapprochement par titre
 * avec les documents du projet) → sélection → import fichier par fichier par le module Documents
 * (`documents.importFile`) → lot tracé (`imports.recordDocuments`) et compte rendu.
 *
 * Au clic, le dossier est relu (`imports.scanDocuments`) : un fichier coché qui porte désormais un motif (lot non enregistrable)
 * fait refuser l'import sans rien créer. L'import s'arrête avant le fichier suivant si l'écran a été quitté (génération
 * `loadGenerations`, comme les chargements d'écran). « Annuler » est désactivé pendant l'import. Le compte rendu nomme les documents
 * déjà créés (ils restent), sans jamais dire que rien n'a été fait. Après un import, le bouton reste désactivé : un second import
 * passe par une nouvelle lecture du dossier (nouveau lot ; les documents créés y sont reconnus par leur titre, non cochés).
 * Un fichier coché qui, au clic, a gagné depuis la lecture un document de même titre (créé
 * entre-temps, hors de cet import) n'est pas importé : ligne « ignoré » du lot (R4 résiduel).
 * Le lot ne cite jamais le document rapproché (relecture 3) : une ligne « ignoré » porte un message neutre, sans
 * référence ni titre (« Déjà présent dans le projet. », ou « le dossier ou le projet a changé depuis la lecture » pour
 * une correspondance gagnée). La référence et le titre ne sont montrés qu'à l'écran (`report.matches`, jamais transmis au
 * noyau). Reste (noyau, hors zone) : le nom du fichier, enregistré dans la ligne, laisse deviner le titre d'un document
 * « déjà présent ».
 * Limite (non atomique) : si le lot n'est pas enregistré, **tous** les documents déjà créés par cet import restent sans lot. Écran encore ouvert : le compte rendu les nomme. Écran
 * quitté : l'import est retenu en mémoire de la fenêtre et rappelé à la réouverture de l'écran d'import du même projet ; ce
 * rappel est perdu à la fermeture de l'application et n'apparaît pas dans l'historique des imports. Ce n'est pas une
 * protection : le noyau contrôle chaque appel. C'est un instantané du clic. « J'ai pris note » n'oublie que les rappels
 * affichés.
 */
import { useEffect, useRef, useState } from 'react';
import type { DocumentCandidate, DocumentScan, ImportBatchDetail } from '../../../core/contracts/api/imports';
import { normalizeLabel } from '../../../core/imports/convert';
import { versionOrderNotes } from '../../../core/imports/plan';
import { ApiError, call, toApiError } from '../../api/client';
import { loadGenerations } from '../../api/load-generations';
import { plural } from '../../components/text';
import { useLockGuard } from '../../components/leave-guard';
import { Button, ErrorBanner, FormField, Spinner } from '../../components/ui';
import type { ProjectContext } from '../types';
import { BatchReport } from './BatchReport';
import { formatSize } from '../../../core/domain/text';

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
  /** Import arrêté en cours de route (refus, écran quitté) : la raison affichée. */
  interrupted: string | null;
  batch: ImportBatchDetail | null;
  /** Lot non enregistré (refus ou erreur) alors que l'import a commencé. */
  batchError: ApiError | null;
  /**
   * Fichiers non importés parce qu'un document de même titre existe : référence et titre, montrés à l'écran, **jamais**
   * écrits dans le lot. `gained` : correspondance apparue depuis la lecture du dossier.
   */
  matches: { fileName: string; ref: string; title: string; gained: boolean }[];
}

/**
 * Imports arrêtés écran quitté avec des documents créés sans lot (SEC-2b, limite) : retenus en mémoire de la fenêtre,
 * par projet, et rappelés à la réouverture de l'écran. Perdus à la fermeture de l'application.
 */
const unrecorded = new Map<string, FolderImportReport[]>();

/** Retient un import arrêté écran quitté s'il laisse des documents sans lot. */
export function rememberUnrecorded(projectId: string, report: FolderImportReport): void {
  if (report.batch || report.created.length === 0) return;
  unrecorded.set(projectId, [...(unrecorded.get(projectId) ?? []), report]);
}

/** Imports retenus pour ce projet. */
export function unrecordedFor(projectId: string): FolderImportReport[] {
  return unrecorded.get(projectId) ?? [];
}

/** La personne a pris note des rappels affichés (`shown`, comparés par identité) ; un rappel retenu depuis reste à montrer. */
export function forgetUnrecorded(projectId: string, shown: readonly FolderImportReport[]): void {
  const rest = unrecordedFor(projectId).filter((r) => !shown.includes(r));
  if (rest.length) unrecorded.set(projectId, rest);
  else unrecorded.delete(projectId);
}

const NOTHING = 'Aucun document n’a été créé.';
const SCAN_REFUSAL = `Import refusé : le dossier n’a pas pu être relu avant l’import. ${NOTHING}`;
const LEFT_REFUSAL = `Import non commencé : l’écran d’import a été quitté. ${NOTHING}`;
const changedRefusal = (fileName: string, problem: string) =>
  `Import refusé : depuis la lecture du dossier, « ${fileName} » ne peut plus être importé (${problem}). ${NOTHING} Relisez le dossier.`;
/** S06 : la création ou une version précédente du document a échoué ; les versions suivantes ne sont pas ajoutées ailleurs. */
export const VERSION_SKIP = 'Non importé : la version précédente de ce document n’a pas pu être importée.';
const LEFT_STOP = 'Import arrêté : l’écran d’import a été quitté ; les fichiers suivants n’ont pas été importés.';
/**
 * Messages des lignes « ignoré » enregistrées dans le lot : neutres, sans référence ni titre du document rapproché.
 * Le détail reste à l'écran (`report.matches`).
 */
export const ALREADY_PRESENT = 'Déjà présent dans le projet.';
export const GAINED_SKIP = 'Non importé : le dossier ou le projet a changé depuis la lecture ; relisez le dossier.';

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

type DocMatch = { itemId: string; ref: string; title: string };
/** Motifs et correspondances des fichiers ; S06 : `groups`, correspondance actuelle du titre de chaque groupe proposé. */
type Fresh = Map<string, Pick<DocumentCandidate, 'problem' | 'match'>> & { groups?: Map<string, DocMatch | null> };

/** Motifs et correspondances actuels des fichiers du dossier ; `null` si la relecture échoue. */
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
 * Document de même titre apparu depuis la lecture du dossier (R4 résiduel) : le fichier n'en avait pas à la lecture et en
 * a un maintenant.
 */
function gainedOf(current: Fresh, file: DocumentCandidate) {
  const match = current.get(file.fileName)?.match ?? null;
  return !file.match && match ? match : null;
}

/**
 * S06 : document du titre d'un groupe apparu depuis la lecture du dossier (le document serait créé sous ce titre, pas sous
 * celui du fichier) ; même règle que `gainedOf`.
 */
function groupGainedOf(current: Fresh, scan: DocumentScan, group: VersionChoice): DocMatch | null {
  const key = normalizeLabel(group.title);
  const was = (scan.versionGroups ?? []).find((g) => normalizeLabel(g.title) === key)?.match ?? null;
  const now = current.groups?.get(key) ?? null;
  return !was && now ? now : null;
}

/**
 * Enchaînement de l'écran.
 * 1. Au clic : dossier relu ; une lecture en échec ou un fichier coché qui porte désormais un motif → refus, aucun appel
 *    d'écriture. Un fichier coché qui a gagné depuis la lecture un document de même titre n'est pas importé (ligne « ignoré »).
 * 2. Chaque fichier coché sans motif (un fichier à motif n'est jamais importé, même coché) part par
 *    `documents.importFile` avec la provenance du lot. S06 : les fichiers d'un groupe de versions (`groups`, montré à l'écran)
 *    se suivent dans l'ordre choisi ; le premier coché crée le document, sous le titre du groupe, les suivants lui sont
 *    ajoutés par `documents.importVersion` (ligne « version ajoutée » du lot). Un échec dans le groupe arrête le groupe : les
 *    versions suivantes sont « ignorées », jamais rangées ailleurs ni dans un autre ordre. Écran quitté ou refus
 *    `FORBIDDEN` : arrêt avant le fichier suivant, les autres sont « ignorés ».
 * 3. Le lot : enregistré aussi pour un import arrêté, pour que les fichiers déjà créés restent tracés ; s'il échoue écran quitté,
 *    l'écran retient l'import pour le rappeler (`rememberUnrecorded`).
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
  const report: FolderImportReport = { refused: null, rows: [], created: [], interrupted: null, batch: null, batchError: null, matches: [] };
  const importable = (name: string) => selected.has(name) && !scan.files.find((f) => f.fileName === name)?.problem;
  const first = await motives(projectId, scan, typeKey);
  if (!first) return { ...report, refused: SCAN_REFUSAL };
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
    const match = creatorOf ? (groupGainedOf(first, scan, creatorOf) ?? gainedOf(first, f)) : gainedOf(first, f);
    if (match) gained.set(f.fileName, match);
  }
  const files = scan.files.filter((f) => selected.has(f.fileName) && !f.problem && !gained.has(f.fileName));
  if (!isCurrent()) return { ...report, refused: LEFT_REFUSAL };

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

  let stop: { text: string; skipped: string } | null = null;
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
    if (!stop && !isCurrent()) stop = { text: LEFT_STOP, skipped: 'Non importé : import arrêté.' };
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
      if (group) docOf.set(group, { itemId: doc.item.id });
      report.rows.push({ fileName: f.fileName, outcome: 'created', itemId: doc.item.id });
      report.created.push({ fileName: f.fileName, itemId: doc.item.id, ref: doc.item.ref, title: doc.item.title });
    } catch (e) {
      const err = toApiError(e);
      if (group) docOf.set(group, 'failed');
      report.rows.push({ fileName: f.fileName, outcome: 'error', message: err.message });
      if (err.code === 'FORBIDDEN') stop = { text: `Import arrêté après un refus : ${err.message}`, skipped: 'Non importé : import arrêté après un refus.' };
    }
  }
  report.interrupted = stop?.text ?? null;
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
  /** Documents déjà présents rapprochés au clic : montrés à l'écran, absents du lot enregistré. */
  const [matches, setMatches] = useState<FolderImportReport['matches']>([]);
  /** Un import en cours : un second clic (même avant le rendu suivant) ne relance rien. */
  const running = useRef(false);
  // Verrouillage de l'espace (FDP-04) : fichiers cochés et versions regroupées par des boutons, qu'une copie ne rendrait pas.
  useLockGuard(scan !== null && result === null, 'refuse');
  /** Écran quitté : l'import en cours cesse d'appeler le noyau avant le fichier suivant (R1, R4). */
  const [generations] = useState(loadGenerations);
  useEffect(() => () => generations.cancel(), [generations]);
  /** Imports arrêtés écran quitté, documents laissés sans lot : rappelés à la réouverture (limite SEC-2b). */
  const [reminder, setReminder] = useState<FolderImportReport[]>([]);
  useEffect(() => setReminder(unrecordedFor(ctx.project.id)), [ctx.project.id]);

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
      const dir = await call('shell.chooseDirectory', { title: 'Dossier des documents existants', purpose: 'importDocuments' });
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
    setProgress('Relecture du dossier…');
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
        <h2 id="imports-docs-done" data-screen-title>Compte rendu de l’import de documents</h2>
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
      <h2 id="imports-docs-title" data-screen-title>Importer des documents existants</h2>
      <p className="small muted">Chaque fichier devient un document du projet (version 1), géré par le module Documents. Les sous-dossiers ne sont pas parcourus.</p>
      {reminder.length > 0 && (
        <UnrecordedReminder
          reports={reminder}
          onDismiss={() => {
            forgetUnrecorded(ctx.project.id, reminder);
            setReminder([]);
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
 * Détail des fichiers non importés parce qu'un document de même titre existe, jamais enregistré dans le lot.
 */
function MatchesNote({ matches }: { matches: FolderImportReport['matches'] }) {
  if (matches.length === 0) return null;
  return (
    <div className="small muted" data-testid="imports-docs-matches">
      <p>Fichiers non importés parce qu’un document de même titre existe dans le projet (détail non enregistré dans le lot) :</p>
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

/** Rappel d'imports arrêtés écran quitté (SEC-2b, limite) : documents créés, restés sans lot. */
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
      <h2 id="imports-docs-incomplete" data-screen-title>Compte rendu de l’import de documents : lot non enregistré</h2>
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
