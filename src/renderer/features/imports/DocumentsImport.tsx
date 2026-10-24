/**
 * Import de documents existants (UC-06) : un dossier choisi par l'humain → liste des fichiers (rapprochement par titre
 * avec les documents du projet) → sélection → import fichier par fichier par le module Documents
 * (`documents.importFile`) → lot tracé (`imports.recordDocuments`) et compte rendu.
 *
 * Tranche SEC-2b (REV-DO-3 c « un dossier = ligne Import », e « boutons absents ») : l'import d'un dossier n'est proposé
 * (`folderImportAllowed`) et ne commence (`importFolder`) que si le compte peut enregistrer le lot **et** créer des
 * documents — lecture des droits sans trace (`permissionFor`) ; sinon refus clair, rien n'est créé. Un refus qui arrive
 * malgré tout en cours d'import arrête l'import ; le compte rendu nomme alors les documents déjà créés (ils restent),
 * sans jamais dire que rien n'a été fait. Après un import, le bouton reste désactivé : un second import passe par une
 * nouvelle lecture du dossier (nouveau lot ; les documents créés y sont reconnus par leur titre, non cochés). Ce n'est
 * pas une protection : le noyau contrôle chaque appel (`documents.importFile` relève de SD, demande D-SEC-1).
 */
import { useRef, useState } from 'react';
import type { DocumentScan, ImportBatchDetail } from '../../../core/contracts/api/imports';
import { ApiError, call, toApiError } from '../../api/client';
import { permissionFor, type Permission } from '../../components/permissions';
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
  /** Refus reçu en cours d'import : l'import s'est arrêté là. */
  interrupted: string | null;
  batch: ImportBatchDetail | null;
  /** Lot non enregistré (refus ou erreur) alors que l'import a commencé. */
  batchError: ApiError | null;
}

const RECORD_METHOD = 'imports.recordDocuments';
const CREATE_METHOD = 'documents.importFile';
const RECORD_REFUSAL = 'Import refusé : votre compte n’a pas la permission « Enregistrer des documents importés » sur ce projet, le lot ne pourrait pas être tracé. Aucun document n’a été créé.';
const CREATE_REFUSAL = 'Import refusé : votre compte n’a pas la permission « Importer un document » sur ce projet. Aucun document n’a été créé.';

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
 * Enchaînement de l'écran : droits vérifiés d'abord (refus → rien n'est appelé en écriture), puis chaque fichier coché
 * par `documents.importFile` avec la provenance du lot, puis le lot. Un refus (`FORBIDDEN`) sur un fichier arrête
 * l'import ; les fichiers suivants sont « ignorés ». Avant d'enregistrer le lot, le droit est relu (le compte a pu
 * changer) : sans lui, l'appel n'est pas fait (aucun refus inscrit) et le compte rendu le dit.
 */
export async function importFolder(
  projectId: string,
  scan: DocumentScan,
  typeKey: string,
  selected: ReadonlySet<string>,
  onProgress: (text: string) => void = () => undefined,
): Promise<FolderImportReport> {
  const report: FolderImportReport = { refused: null, rows: [], created: [], interrupted: null, batch: null, batchError: null };
  const [record, create] = await Promise.all([right(RECORD_METHOD, projectId), right(CREATE_METHOD, projectId)]);
  if (record !== 'yes') return { ...report, refused: RECORD_REFUSAL };
  if (create === 'no') return { ...report, refused: CREATE_REFUSAL };
  const files = scan.files.filter((f) => selected.has(f.fileName));
  for (const f of scan.files) {
    if (!selected.has(f.fileName)) {
      report.rows.push({ fileName: f.fileName, outcome: 'skipped', message: f.problem ?? (f.match ? `Déjà présent : ${f.match.ref} « ${f.match.title} »` : 'Non sélectionné') });
      continue;
    }
    if (report.interrupted) {
      report.rows.push({ fileName: f.fileName, outcome: 'skipped', message: 'Non importé : import arrêté après un refus.' });
      continue;
    }
    onProgress(`Import du fichier ${files.indexOf(f) + 1} sur ${files.length} : ${f.fileName}`);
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
      if (err.code === 'FORBIDDEN') report.interrupted = err.message;
    }
  }
  if ((await right(RECORD_METHOD, projectId)) !== 'yes') {
    report.batchError = new ApiError('FORBIDDEN', 'Le lot d’import n’a pas été enregistré : votre compte n’a plus la permission « Enregistrer des documents importés » sur ce projet.');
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

  const analyse = async (dir: string, type: string | null) => {
    setError(null);
    try {
      const s = await call('imports.scanDocuments', { projectId: ctx.project.id, directory: dir, ...(type ? { typeKey: type } : {}) });
      setScan(s);
      setTypeKey(s.typeKey);
      setSelected(new Set(s.files.filter((f) => !f.problem && !f.match).map((f) => f.fileName)));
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
    setError(null);
    setProgress('Vérification des droits…');
    try {
      const report = await importFolder(ctx.project.id, scan, typeKey, selected, setProgress);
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
        {interrupted && <ErrorBanner error={{ message: `Import arrêté après un refus : ${interrupted}` }} />}
        <BatchReport batch={result} />
        <div className="imports-actions">
          <Button onClick={() => ctx.showTab('documents')}>Voir les documents</Button>
          <Button onClick={onFinished}>Fermer</Button>
        </div>
      </section>
    );
  }

  if (incomplete) return <IncompleteReport report={incomplete} ctx={ctx} onRescan={() => scan && void analyse(scan.directory, typeKey)} onFinished={onFinished} />;

  return (
    <section className="imports-card" aria-labelledby="imports-docs-title">
      <h2 id="imports-docs-title">Importer des documents existants</h2>
      <p className="small muted">Chaque fichier devient un document du projet (version 1), géré par le module Documents. Les sous-dossiers ne sont pas parcourus.</p>
      <ErrorBanner error={error} />
      <FormField label="Dossier" htmlFor="imports-docs-dir" required>
        <div className="input-row">
          <input id="imports-docs-dir" value={directory} onChange={(e) => setDirectory(e.target.value)} placeholder="Chemin du dossier" />
          <Button onClick={() => void browse()}>Parcourir…</Button>
          <Button onClick={() => void analyse(directory, typeKey)} disabled={!directory.trim()}>
            Lister les fichiers
          </Button>
        </div>
      </FormField>
      {scan && (
        <>
          {scan.types.length > 1 && (
            <FormField label="Type de document" htmlFor="imports-docs-type">
              <select id="imports-docs-type" value={typeKey ?? ''} onChange={(e) => void analyse(scan.directory, e.target.value)}>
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
                          disabled={!!f.problem}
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
            <Button onClick={onFinished}>Annuler</Button>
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
function IncompleteReport({ report, ctx, onRescan, onFinished }: { report: FolderImportReport; ctx: ProjectContext; onRescan: () => void; onFinished: () => void }) {
  const errors = report.rows.filter((r) => r.outcome === 'error');
  return (
    <section className="imports-card" aria-labelledby="imports-docs-incomplete" data-testid="imports-docs-incomplete">
      <h2 id="imports-docs-incomplete">Compte rendu de l’import de documents : lot non enregistré</h2>
      <div className="banner banner-error" role="alert">
        <strong>{report.batchError?.message ?? 'Le lot d’import n’a pas été enregistré.'}</strong>
        {report.interrupted && <div>Import arrêté après un refus : {report.interrupted}</div>}
      </div>
      {report.created.length > 0 ? (
        <>
          <p role="status" data-testid="imports-docs-created-count">
            {report.created.length > 1
              ? `${report.created.length} documents ont été créés avant ce refus et restent dans le projet, sans lot d’import qui les rattache :`
              : '1 document a été créé avant ce refus et reste dans le projet, sans lot d’import qui le rattache :'}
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
