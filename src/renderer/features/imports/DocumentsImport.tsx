/**
 * Import de documents existants (UC-06) : un dossier choisi par l'humain → liste des fichiers (rapprochement par titre
 * avec les documents du projet) → sélection → import fichier par fichier par le module Documents
 * (`documents.importFile`) → lot tracé (`imports.recordDocuments`) et compte rendu.
 */
import { useState } from 'react';
import type { DocumentScan, ImportBatchDetail } from '../../../core/contracts/api/imports';
import { call, toApiError, type ApiError } from '../../api/client';
import { plural } from '../../components/text';
import { Button, ErrorBanner, FormField, Spinner } from '../../components/ui';
import type { ProjectContext } from '../types';
import { BatchReport } from './BatchReport';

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

  const analyse = async (dir: string, type: string | null) => {
    setError(null);
    try {
      const s = await call('imports.scanDocuments', { projectId: ctx.project.id, directory: dir, ...(type ? { typeKey: type } : {}) });
      setScan(s);
      setTypeKey(s.typeKey);
      setSelected(new Set(s.files.filter((f) => !f.problem && !f.match).map((f) => f.fileName)));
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
    if (!scan || !typeKey) return;
    const files = scan.files.filter((f) => selected.has(f.fileName));
    const results: { fileName: string; outcome: 'created' | 'skipped' | 'error'; itemId?: string; message?: string }[] = [];
    setError(null);
    for (const f of scan.files) {
      if (!selected.has(f.fileName)) {
        results.push({ fileName: f.fileName, outcome: 'skipped', message: f.problem ?? (f.match ? `Déjà présent : ${f.match.ref} « ${f.match.title} »` : 'Non sélectionné') });
        continue;
      }
      setProgress(`Import du fichier ${files.indexOf(f) + 1} sur ${files.length} : ${f.fileName}`);
      try {
        const doc = await call('documents.importFile', {
          projectId: ctx.project.id,
          typeKey,
          sourcePath: f.path,
          title: f.title,
          origin: { kind: 'import', importId: scan.batchId, sourceLabel: `${f.fileName} (dossier « ${folderName(scan.directory)} »)` },
        });
        results.push({ fileName: f.fileName, outcome: 'created', itemId: doc.item.id });
      } catch (e) {
        results.push({ fileName: f.fileName, outcome: 'error', message: toApiError(e).message });
      }
    }
    try {
      setResult(await call('imports.recordDocuments', { projectId: ctx.project.id, batchId: scan.batchId, directory: scan.directory, typeKey, results }));
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setProgress(null);
    }
  };

  if (result) {
    return (
      <section className="imports-card" aria-labelledby="imports-docs-done">
        <h2 id="imports-docs-done">Compte rendu de l’import de documents</h2>
        <p role="status">
          {plural(result.counts.created, 'document importé', 'documents importés')}, {plural(result.counts.skipped, 'ignoré', 'ignorés')}, {plural(result.counts.error, 'en erreur', 'en erreur')}.
        </p>
        <BatchReport batch={result} />
        <div className="imports-actions">
          <Button onClick={() => ctx.showTab('documents')}>Voir les documents</Button>
          <Button onClick={onFinished}>Fermer</Button>
        </div>
      </section>
    );
  }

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
            <Button variant="primary" disabled={selected.size === 0 || !!progress} onClick={() => void run()}>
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
