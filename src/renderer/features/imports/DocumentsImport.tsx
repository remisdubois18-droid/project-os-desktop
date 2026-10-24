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
 * Limite (non atomique, comme `permissionFor`) : un changement reçu pendant l'appel d'un fichier laisse ce fichier
 * créé ; au plus un document par changement reste alors sans lot. Ce n'est pas une protection : le noyau contrôle
 * chaque appel (`documents.importFile` relève de SD, demande D-SEC-1).
 */
import { useEffect, useRef, useState } from 'react';
import type { DocumentScan, ImportBatchDetail } from '../../../core/contracts/api/imports';
import { ApiError, call, isAccountChanged, toApiError } from '../../api/client';
import { loadGenerations, permissionFor, type Permission } from '../../components/permissions';
import { plural } from '../../components/text';
import { Button, ErrorBanner, FormField, Spinner } from '../../components/ui';
import type { ProjectContext } from '../types';
import { BatchReport } from './BatchReport';

/** Ligne du lot telle que l'écran la transmet à `imports.recordDocuments`. */
export interface FolderRow {
  fileName: string;
  outcome: 'created' | 'skipped' | 'error';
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
}

const RECORD_METHOD = 'imports.recordDocuments';
const CREATE_METHOD = 'documents.importFile';
const SCAN_METHOD = 'imports.scanDocuments';
const NOTHING = 'Aucun document n’a été créé.';
const RECORD_REFUSAL = `Import refusé : votre compte n’a pas la permission « Enregistrer des documents importés » sur ce projet, le lot ne pourrait pas être tracé. ${NOTHING}`;
const CREATE_REFUSAL = `Import refusé : votre compte n’a pas la permission « Importer un document » sur ce projet. ${NOTHING}`;
const SCAN_REFUSAL = `Import refusé : le dossier n’a pas pu être relu avant l’import. ${NOTHING}`;
const LEFT_REFUSAL = `Import non commencé : l’écran d’import a été quitté. ${NOTHING}`;
const changedRefusal = (fileName: string, problem: string) =>
  `Import refusé : depuis la lecture du dossier, « ${fileName} » ne peut plus être importé (${problem}). ${NOTHING} Relisez le dossier.`;
const NEXT = 'les fichiers suivants n’ont pas été importés.';
const ACCOUNT_STOP = `Import arrêté : le compte de ce poste a changé pendant l’import ; ${NEXT}`;
const LEFT_STOP = `Import arrêté : l’écran d’import a été quitté ; ${NEXT}`;
const RECORD_STOP = `Import arrêté : votre compte n’a plus la permission « Enregistrer des documents importés » sur ce projet ; ${NEXT}`;
const CREATE_STOP = `Import arrêté : votre compte n’a plus la permission « Importer un document » sur ce projet ; ${NEXT}`;
const SCAN_STOP = `Import arrêté : le dossier n’a pas pu être relu ; ${NEXT}`;
const motiveStop = (fileName: string, problem: string) => `Import arrêté : « ${fileName} » ne peut plus être importé (${problem}) ; ${NEXT}`;
const ACCOUNT_BATCH = 'Le lot d’import n’a pas été enregistré : le compte de ce poste a changé pendant l’import (un lot n’est jamais enregistré au nom d’un autre compte).';
const RECORD_LOST = 'Le lot d’import n’a pas été enregistré : votre compte n’a plus la permission « Enregistrer des documents importés » sur ce projet.';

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

/** Sélection par défaut de l'écran : fichiers sans motif et sans document de même titre (jamais un doublon coché). */
export function defaultSelection(scan: DocumentScan): Set<string> {
  return new Set(scan.files.filter((f) => !f.problem && !f.match).map((f) => f.fileName));
}

/** Compte et droits du moment, lus sans trace. `accountId` : `undefined` en mode individuel. Échec : tout refusé. */
interface Situation {
  accountId: string | null | undefined;
  record: Permission;
  create: Permission;
  scan: Permission;
}

async function situation(projectId: string): Promise<Situation> {
  try {
    const status = await call('access.status');
    if (!status.team) return { accountId: undefined, record: 'yes', create: 'yes', scan: 'yes' };
    const mine = await call('access.myPermissions', { projectId });
    const of = (method: string): Permission => {
      const decision = mine.capabilities.find((c) => c.method === method)?.decision;
      return decision === 'always' || decision === 'granted' ? 'yes' : decision === 'partial' ? 'partial' : 'no';
    };
    return { accountId: status.currentAccount?.id ?? null, record: of(RECORD_METHOD), create: of(CREATE_METHOD), scan: of(SCAN_METHOD) };
  } catch {
    return { accountId: null, record: 'no', create: 'no', scan: 'no' };
  }
}

/** Motifs actuels des fichiers du dossier (relecture sans trace) ; `null` si la relecture échoue. */
async function motives(projectId: string, scan: DocumentScan, typeKey: string): Promise<Map<string, string | null> | null> {
  try {
    const fresh = await call('imports.scanDocuments', { projectId, directory: scan.directory, typeKey });
    return new Map(fresh.files.map((f) => [f.fileName, f.problem]));
  } catch {
    return null;
  }
}

/** Motif actuel d'un fichier ; un fichier disparu du dossier en a un. */
function motiveOf(current: Map<string, string | null>, fileName: string): string | null {
  return current.has(fileName) ? current.get(fileName)! : 'fichier absent du dossier';
}

/**
 * Enchaînement de l'écran.
 * 1. Au clic : compte et droits (lot, création, relecture du dossier) lus sans trace, puis dossier relu ; un droit
 *    absent ou un fichier coché qui porte désormais un motif → refus, aucun appel d'écriture.
 * 2. Chaque fichier coché sans motif (un fichier à motif n'est jamais importé, même coché) part par
 *    `documents.importFile` avec la provenance du lot. Avant chaque fichier suivant : écran toujours ouvert
 *    (`isCurrent`), même compte, deux droits, motif du fichier relus ; sinon arrêt, fichiers suivants « ignorés ». Un
 *    refus `FORBIDDEN` ou `account_changed` sur un fichier arrête aussi l'import.
 * 3. Le lot : jamais si le compte a changé (il serait enregistré au nom d'un autre compte) ; droit du lot relu avant
 *    l'appel (sans lui, l'appel n'est pas fait, aucun refus inscrit). Écran quitté : la boucle s'arrête, le lot des
 *    fichiers déjà créés est enregistré (même compte, droit relu) pour qu'ils restent tracés.
 */
export async function importFolder(
  projectId: string,
  scan: DocumentScan,
  typeKey: string,
  selected: ReadonlySet<string>,
  onProgress: (text: string) => void = () => undefined,
  isCurrent: () => boolean = () => true,
): Promise<FolderImportReport> {
  const report: FolderImportReport = { refused: null, rows: [], created: [], interrupted: null, batch: null, batchError: null };
  const start = await situation(projectId);
  if (start.record !== 'yes') return { ...report, refused: RECORD_REFUSAL };
  if (start.create === 'no') return { ...report, refused: CREATE_REFUSAL };
  if (start.scan === 'no') return { ...report, refused: SCAN_REFUSAL };
  const files = scan.files.filter((f) => selected.has(f.fileName) && !f.problem);
  const first = await motives(projectId, scan, typeKey);
  if (!first) return { ...report, refused: SCAN_REFUSAL };
  for (const f of files) {
    const problem = motiveOf(first, f.fileName);
    if (problem) return { ...report, refused: changedRefusal(f.fileName, problem) };
  }
  if (!isCurrent()) return { ...report, refused: LEFT_REFUSAL };

  /** Avant un fichier suivant : la raison d'arrêter, ou `null`. */
  const recheck = async (fileName: string): Promise<{ text: string; account?: true } | null> => {
    if (!isCurrent()) return { text: LEFT_STOP };
    const now = await situation(projectId);
    if (now.accountId !== start.accountId) return { text: ACCOUNT_STOP, account: true };
    if (now.record !== 'yes') return { text: RECORD_STOP };
    if (now.create === 'no') return { text: CREATE_STOP };
    if (now.accountId !== undefined) {
      // Mode équipe : le motif peut changer avec les droits (compte devenu partiel, SEC-4).
      if (now.scan === 'no') return { text: SCAN_STOP };
      const current = await motives(projectId, scan, typeKey);
      if (!current) return { text: SCAN_STOP };
      const problem = motiveOf(current, fileName);
      if (problem) return { text: motiveStop(fileName, problem) };
    }
    return isCurrent() ? null : { text: LEFT_STOP };
  };

  let stop: { text: string; account?: true; skipped: string } | null = null;
  let index = 0;
  for (const f of scan.files) {
    if (!selected.has(f.fileName) || f.problem) {
      report.rows.push({ fileName: f.fileName, outcome: 'skipped', message: f.problem ?? (f.match ? `Déjà présent : ${f.match.ref} « ${f.match.title} »` : 'Non sélectionné') });
      continue;
    }
    if (!stop && index > 0) {
      const reason = await recheck(f.fileName);
      if (reason) stop = { ...reason, skipped: 'Non importé : import arrêté.' };
    }
    if (stop) {
      report.rows.push({ fileName: f.fileName, outcome: 'skipped', message: stop.skipped });
      continue;
    }
    index++;
    onProgress(`Import du fichier ${index} sur ${files.length} : ${f.fileName}`);
    try {
      const doc = await call('documents.importFile', {
        projectId,
        typeKey,
        sourcePath: f.path,
        title: f.title,
        origin: { kind: 'import', importId: scan.batchId, sourceLabel: `${f.fileName} (dossier « ${folderName(scan.directory)} »)` },
      });
      report.rows.push({ fileName: f.fileName, outcome: 'created', itemId: doc.item.id });
      report.created.push({ fileName: f.fileName, itemId: doc.item.id, ref: doc.item.ref, title: doc.item.title });
    } catch (e) {
      const err = toApiError(e);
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
  const [progress, setProgress] = useState<string | null>(null);
  const [result, setResult] = useState<ImportBatchDetail | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  /** Import commencé sans lot enregistré (SEC-2b) : compte rendu de ce qui a été fait ; bouton d'import désactivé. */
  const [incomplete, setIncomplete] = useState<FolderImportReport | null>(null);
  /** Refus reçu en cours d'import, lot enregistré malgré tout : rappelé au-dessus du compte rendu. */
  const [interrupted, setInterrupted] = useState<string | null>(null);
  /** Un import en cours : un second clic (même avant le rendu suivant) ne relance rien. */
  const running = useRef(false);
  /** Écran quitté : l'import en cours cesse d'appeler le noyau avant le fichier suivant (R1, R4). */
  const [generations] = useState(loadGenerations);
  useEffect(() => () => generations.cancel(), [generations]);

  const analyse = async (dir: string, type: string | null) => {
    setError(null);
    try {
      const s = await call('imports.scanDocuments', { projectId: ctx.project.id, directory: dir, ...(type ? { typeKey: type } : {}) });
      setScan(s);
      setTypeKey(s.typeKey);
      setSelected(defaultSelection(s));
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
      const report = await importFolder(ctx.project.id, scan, typeKey, selected, setProgress, isCurrent);
      if (!isCurrent()) return;
      if (report.refused) setError(new ApiError('FORBIDDEN', report.refused));
      else if (report.batch) {
        setInterrupted(report.interrupted);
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
          {plural(result.counts.created, 'document importé', 'documents importés')}, {plural(result.counts.skipped, 'ignoré', 'ignorés')}, {plural(result.counts.error, 'en erreur', 'en erreur')}.
        </p>
        {interrupted && <ErrorBanner error={{ message: interrupted }} />}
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
                      <td>{f.title}</td>
                      <td className="small">
                        {f.problem ?? (f.match ? `Un document porte déjà ce titre : ${f.match.ref} (non coché par défaut)` : '')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="imports-actions">
            <Button variant="primary" disabled={selected.size === 0 || !!progress || !!incomplete} onClick={() => void run()}>
              {`Importer ${plural(selected.size, 'document', 'documents')}`}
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
