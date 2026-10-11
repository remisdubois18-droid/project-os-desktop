/** Écran « Sauvegarde et restauration » (UC-03) : sauvegarder, vérifier, restaurer, exporter. */
import { useState } from 'react';
import type { BackupInfo, BackupInspection } from '../../../core/contracts/api/backup';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, EmptyState, ErrorBanner, formatDateTime } from '../../components/ui';
import { useToast } from '../../components/toast';
import { RestoreBackupDialog } from './RestoreBackupDialog';
import { BACKUP_FILTERS, InspectionSummary, OperationProgress, SummaryLine, defaultBackupName, formatBytes, isCancelled, useBackupProgress } from './common';
import './backup.css';

type Result = { kind: 'created'; info: BackupInfo } | { kind: 'inspected'; info: BackupInspection } | { kind: 'exported'; path: string; size: number; replaced: boolean };

export function BackupPage() {
  const ws = useQuery(() => call('workspace.current'), []);
  const autos = useQuery(() => call('backup.listAutomatic'), [], (n) => n.some((x) => x.entityKind === 'workspace'));
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [restore, setRestore] = useState<{ path: string | null } | null>(null);
  // EC-61 bis : anonymisation des autres comptes à l'export (décochée par défaut = export complet).
  const [anonymize, setAnonymize] = useState(false);
  // Suivi permanent : une opération lancée avant l'affichage de l'écran (navigation) reste visible et annulable.
  const progress = useBackupProgress(true);
  const running = !!busy || !!progress;

  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    setError(null);
    try {
      await fn();
    } catch (e) {
      if (isCancelled(e)) toast.info('Opération annulée : aucun fichier partiel n’a été conservé.');
      else setError(toApiError(e));
    } finally {
      setBusy(null);
    }
  };

  const create = () =>
    run('Sauvegarde en cours…', async () => {
      const destination = await call('shell.chooseSaveFile', {
        title: 'Enregistrer la sauvegarde de l’espace',
        defaultPath: defaultBackupName(ws.data?.name ?? 'Espace'),
        filters: BACKUP_FILTERS,
      });
      if (!destination) return;
      const info = await call('backup.create', { destination });
      setResult({ kind: 'created', info });
      toast.success('Sauvegarde créée et vérifiée');
    });

  const inspect = (path?: string) =>
    run('Vérification en cours…', async () => {
      const chosen = path ?? (await call('shell.chooseFile', { title: 'Choisir une sauvegarde à vérifier', filters: BACKUP_FILTERS }));
      if (!chosen) return;
      setResult(null);
      const info = await call('backup.inspect', { path: chosen });
      setResult({ kind: 'inspected', info });
    });

  const exportData = () =>
    run('Export en cours…', async () => {
      // Destination choisie par la fenêtre du système (R-41) : `replaceConfirmed` dit si la personne a confirmé le
      // remplacement d'un fichier existant ; il est passé en `overwrite` au service, qui seul écrit.
      const target = await call('shell.chooseSaveTarget', {
        title: 'Exporter les données de l’espace (JSON)',
        defaultPath: defaultBackupName(ws.data?.name ?? 'Espace', 'json', 'export'),
        filters: [{ name: 'Export JSON', extensions: ['json'] }],
      });
      if (!target) return;
      // EC-61 bis : case d'anonymisation décochée par défaut (export complet) ; cochée, les autres comptes
      // sont remplacés par des pseudonymes stables « Personne N » dans le fichier produit.
      const r = await call('backup.exportData', { destination: target.path, overwrite: target.replaceConfirmed, privacy: { anonymizeOthers: anonymize } });
      setResult({ kind: 'exported', path: r.path, size: r.size, replaced: r.replaced });
      toast.success(`Données exportées${r.anonymized ? ' (autres comptes anonymisés)' : ''}${r.replaced ? ' : fichier existant remplacé' : ''}`);
    });

  return (
    <div className="page backup-page">
      <header className="page-header">
        <div>
          <h1>Sauvegarde et restauration</h1>
          <p className="muted">
            Une sauvegarde est un fichier unique (.posbackup) contenant la base, les fichiers de l’espace et leurs empreintes de
            contrôle. Une restauration crée toujours un nouvel espace : elle ne remplace jamais un espace existant.
          </p>
        </div>
      </header>

      {running && <OperationProgress key={busy ?? progress?.startedAt} label={busy ?? progress?.phase ?? 'Opération en cours'} progress={progress} />}
      <ErrorBanner error={error} title={error ? 'L’opération n’a pas abouti' : undefined} />

      {result && (
        <section className="card backup-result" aria-labelledby="backup-result-title" role="status">
          {result.kind === 'created' && (
            <>
              <h2 id="backup-result-title">Sauvegarde créée et vérifiée</h2>
              <p className="backup-path">{result.info.path}</p>
              <p>
                {formatBytes(result.info.size)} · <SummaryLine summary={result.info.summary} />
              </p>
            </>
          )}
          {result.kind === 'inspected' && (
            <>
              <h2 id="backup-result-title">Sauvegarde valide</h2>
              <InspectionSummary info={result.info} />
              <Button size="sm" variant="primary" onClick={() => setRestore({ path: result.info.path })}>
                Restaurer cette sauvegarde…
              </Button>
            </>
          )}
          {result.kind === 'exported' && (
            <>
              <h2 id="backup-result-title">Données exportées</h2>
              <p className="backup-path">{result.path}</p>
              <p>
                {formatBytes(result.size)} · format JSON documenté « project-os/export » v1{result.replaced ? ' · fichier existant remplacé' : ''}
              </p>
            </>
          )}
        </section>
      )}

      <div className="backup-grid">
        <section className="card backup-card" aria-labelledby="backup-save">
          <h2 id="backup-save">Sauvegarder cet espace</h2>
          <p className="muted">Instantané cohérent de toutes les données, relu et vérifié avant d’être enregistré.</p>
          <p className="muted small">
            Comme l’export, la sauvegarde contient les données de tous les comptes : à remettre seulement à une
            personne ayant le droit de tout lire.
          </p>
          <Button variant="primary" disabled={running} onClick={() => void create()}>
            Créer une sauvegarde…
          </Button>
        </section>
        <section className="card backup-card" aria-labelledby="backup-check">
          <h2 id="backup-check">Vérifier une sauvegarde</h2>
          <p className="muted">Contrôle le format, les empreintes, la base et la compatibilité, sans rien modifier.</p>
          <Button disabled={running} onClick={() => void inspect()}>
            Vérifier une sauvegarde…
          </Button>
        </section>
        <section className="card backup-card" aria-labelledby="backup-restore">
          <h2 id="backup-restore">Restaurer une sauvegarde</h2>
          <p className="muted">Crée un nouvel espace dans un dossier vide. L’espace ouvert n’est pas modifié.</p>
          <Button disabled={running} onClick={() => setRestore({ path: null })}>
            Restaurer une sauvegarde…
          </Button>
        </section>
        <section className="card backup-card" aria-labelledby="backup-export">
          <h2 id="backup-export">Exporter les données</h2>
          <p className="muted">Fichier JSON lisible : méthodes, projets, objets, liens, propositions et historique.</p>
          <p className="muted small">
            L’export contient toutes les données de l’espace, y compris celles des autres comptes (historique,
            opérations de synchronisation, transcriptions) : à remettre seulement à une personne ayant le droit de
            tout lire.
          </p>
          <label className="checkbox">
            <input type="checkbox" checked={anonymize} onChange={(e) => setAnonymize(e.target.checked)} disabled={running} /> Anonymiser les
            données des autres comptes (recommandé pour transmettre l’export)
          </label>
          <p className="muted small">Cochée : noms et identifiants des autres comptes remplacés par « Personne 1 », « Personne 2 »… ; votre nom reste. Décochée : export complet.</p>
          <Button disabled={running} onClick={() => void exportData()}>
            Exporter les données (JSON)…
          </Button>
        </section>
      </div>

      <section className="card backup-autos" aria-labelledby="backup-autos-title">
        <h2 id="backup-autos-title">Sauvegardes automatiques</h2>
        <p className="muted small">
          Créées avant chaque mise à jour de structure de l’espace, dans le dossier <code>files/backup/auto</code> de l’espace
          (exclues des sauvegardes manuelles).
        </p>
        <ErrorBanner error={autos.error} />
        {autos.data && autos.data.length === 0 && <EmptyState title="Aucune sauvegarde automatique">Aucune mise à jour de structure n’a encore eu lieu.</EmptyState>}
        {autos.data && autos.data.length > 0 && (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Version du logiciel</th>
                  <th scope="col">Mises à jour prévues</th>
                  <th scope="col">Taille</th>
                  <th scope="col">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {autos.data.map((a) => (
                  <tr key={a.path}>
                    <td className="nowrap">{formatDateTime(a.createdAt)}</td>
                    <td>{a.valid ? a.appVersion : <Badge tone="warning">Illisible</Badge>}</td>
                    <td>{a.valid ? a.pendingMigrations.join(', ') : a.error}</td>
                    <td className="nowrap">{formatBytes(a.size)}</td>
                    <td className="nowrap">
                      <Button size="sm" onClick={() => void inspect(a.path)} aria-label={`Vérifier la sauvegarde automatique du ${formatDateTime(a.createdAt)}`}>
                        Vérifier
                      </Button>{' '}
                      <Button size="sm" onClick={() => setRestore({ path: a.path })} aria-label={`Restaurer la sauvegarde automatique du ${formatDateTime(a.createdAt)}`}>
                        Restaurer…
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {restore && <RestoreBackupDialog initialPath={restore.path} onClose={() => setRestore(null)} />}
    </div>
  );
}
