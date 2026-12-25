/**
 * « Ouvrir un export chiffré » (UC-03, UC-22, UC-30 ; REV-DE-2, SEC-01, D-302) : relit un export que Project OS a écrit chiffré (données de
 * l'Espace de travail, Journal, « Tout ce qui la concerne »).
 *
 * - Le mot de passe est éprouvé d'abord : la fenêtre dit ce que le fichier contient, rien n'est écrit.
 * - La copie en clair ne vient qu'après le même avertissement qu'un export en clair, là où la personne le choisit.
 * - Méthode `backup.openEncryptedExport`, appelable **sans Espace de travail ouvert** : la fenêtre n'en lit rien.
 */
import { useState, type FormEvent } from 'react';
import type { EncryptedExportContent, EncryptedExportRead } from '../../../core/contracts/api/backup';
import { formatSize } from '../../../core/domain/text';
import { call, toApiError, type ApiError } from '../../api/client';
import { Button, ErrorBanner, Modal } from '../../components/ui';
import { ENCRYPTED_EXPORT_ANCHOR } from '../../shell/navigation';
import { EXPORT_EXTENSION, OperationProgress, cancelledMessage, isCancelled, useBackupProgress } from './common';

export const EXPORT_OPEN_TITLE = 'Ouvrir un export chiffré';

const CONTENTS: Record<EncryptedExportContent, { what: string; file: string; extension: string; opens: string }> = {
  data: { what: 'les données de l’Espace de travail', file: 'Document JSON', extension: 'json', opens: 'un logiciel qui lit le JSON, ou un éditeur de texte' },
  journal: { what: 'le Journal', file: 'Tableau CSV', extension: 'csv', opens: 'un tableur' },
  person: { what: 'tout ce qui concerne une personne', file: 'Page web', extension: 'html', opens: 'un navigateur' },
};

const lastSegment = (path: string) => path.split(/[\\/]/).pop() ?? path;

/** « Ce fichier contient le Journal (12 Ko). En clair, il s'ouvre dans un tableur. » */
export function exportOpenSummary(r: EncryptedExportRead): string {
  const c = CONTENTS[r.content];
  return `Ce fichier contient ${c.what} (${formatSize(r.size)}). En clair, il s’ouvre avec ${c.opens}.`;
}

/** Nom proposé pour la copie : jamais celui du fichier chiffré, même quand celui-ci finit par « .csv ». */
export function exportCopySaveRequest(path: string, content: EncryptedExportContent) {
  const c = CONTENTS[content];
  const base = lastSegment(path).replace(/\.(posexport|csv)$/i, '') || 'export';
  return { title: 'Enregistrer la copie en clair', defaultPath: `${base} (en clair).${c.extension}`, filters: [{ name: c.file, extensions: [c.extension] }] };
}

/** Fenêtre « Ouvrir un export chiffré », avec ou sans Espace de travail ouvert. */
export function EncryptedExportOpenDialog({ onClose }: { onClose: () => void }) {
  const [path, setPath] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [seen, setSeen] = useState<EncryptedExportRead | null>(null);
  const progress = useBackupProgress(running);

  const run = async (work: () => Promise<void>) => {
    setRunning(true);
    setError(null);
    setNotice(null);
    try {
      await work();
    } catch (e) {
      if (isCancelled(e)) setNotice(cancelledMessage(e));
      else setError(toApiError(e));
    } finally {
      setRunning(false);
    }
  };

  const choose = () =>
    run(async () => {
      // « .csv » : nom que les versions antérieures donnaient à l'export chiffré du Journal.
      const chosen = await call('shell.chooseFile', { title: 'Choisir l’export chiffré', filters: [{ name: 'Export chiffré Project OS', extensions: [EXPORT_EXTENSION, 'csv'] }] });
      if (!chosen) return;
      setPath(chosen);
      setPassword('');
      setSeen(null);
    });

  const open = (e: FormEvent) => {
    e.preventDefault();
    if (path && password && !running) void run(async () => setSeen(await call('backup.openEncryptedExport', { path, password })));
  };

  const save = (from: EncryptedExportRead) =>
    run(async () => {
      const target = await call('shell.chooseSaveTarget', exportCopySaveRequest(from.path, from.content));
      if (!target) return;
      const r = await call('backup.openEncryptedExport', { path: from.path, password, destination: target.path, overwrite: target.replaceConfirmed });
      setPassword('');
      setSeen(null);
      setNotice(`Copie en clair enregistrée : ${r.output?.path ?? target.path}`);
    });

  return (
    <Modal
      title={EXPORT_OPEN_TITLE}
      onClose={() => {
        if (!running) onClose();
      }}
      footer={
        <>
          <Button onClick={onClose} disabled={running}>
            Fermer
          </Button>
          {seen ? (
            <Button variant="danger" disabled={running} onClick={() => void save(seen)}>
              Enregistrer en clair…
            </Button>
          ) : (
            <Button variant="primary" type="submit" form="export-open-form" disabled={running || !path || !password}>
              Ouvrir
            </Button>
          )}
        </>
      }
    >
      <form id="export-open-form" onSubmit={open} data-testid="export-open">
        <p className="muted small">Pour un export chiffré des données, du Journal ou de « Tout ce qui la concerne ». Aucun Espace de travail n’est modifié.</p>
        <ErrorBanner error={error} title={error ? 'L’export n’a pas été ouvert' : undefined} />
        <div className="form-field">
          <Button onClick={() => void choose()} disabled={running}>
            Choisir le fichier…
          </Button>{' '}
          <span data-testid="export-open-file">{path ? lastSegment(path) : 'Aucun fichier choisi'}</span>
        </div>
        {!seen && (
          <div className="form-field">
            <label htmlFor="export-open-pw">Mot de passe de l’export</label>
            <input id="export-open-pw" type="password" autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)} disabled={running} />
          </div>
        )}
        {seen && <ClearCopyWarning seen={seen} />}
        {running && <OperationProgress label={EXPORT_OPEN_TITLE} progress={progress} />}
        {notice && (
          <p className="banner banner-info" role="status">
            {notice}
          </p>
        )}
      </form>
    </Modal>
  );
}

/** Ce que le fichier contient, puis l'avertissement des exports en clair, avant le bouton qui écrit. */
export function ClearCopyWarning({ seen }: { seen: EncryptedExportRead }) {
  return (
    <div className="banner banner-warning" role="status" data-testid="export-open-seen">
      <p>
        <strong>{exportOpenSummary(seen)}</strong>
      </p>
      <p>La copie en clair sera lisible par quiconque l’obtient : aucun mot de passe ne la protège.</p>
      <p className="small">
        Si l’application s’arrête brutalement pendant l’écriture, un fichier dont le nom finit par « .project-os-tmp » peut rester dans le dossier choisi :
        supprimez-le.
      </p>
    </div>
  );
}

/** Bouton qui ouvre la fenêtre : accueil sans Espace de travail, et carte ci-dessous. */
export function EncryptedExportOpenButton({ busy = false }: { busy?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button disabled={busy} onClick={() => setOpen(true)}>
        {EXPORT_OPEN_TITLE}…
      </Button>
      {open && <EncryptedExportOpenDialog onClose={() => setOpen(false)} />}
    </>
  );
}

/** Carte de l'écran « Sauvegarde et restauration ». */
export function EncryptedExportOpenCard({ busy }: { busy: boolean }) {
  return (
    <section className="card backup-card" aria-labelledby={ENCRYPTED_EXPORT_ANCHOR} data-anchor={ENCRYPTED_EXPORT_ANCHOR}>
      <h2 id={ENCRYPTED_EXPORT_ANCHOR}>{EXPORT_OPEN_TITLE}</h2>
      <p className="muted">Relit un export chiffré (.posexport) avec son mot de passe : données, Journal ou « Tout ce qui la concerne ». Vous pouvez en enregistrer une copie en clair.</p>
      <EncryptedExportOpenButton busy={busy} />
    </section>
  );
}
