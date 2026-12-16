/**
 * « Fichiers à vérifier » (D-372, DATA-N01) : en tête de l'espace ouvert quand une pièce conservée (version de document,
 * modèle, enregistrement, fichier importé, extension, pièce de carte ou de réunion) a été trouvée absente ou modifiée à
 * l'ouverture. Le reste de l'espace s'utilise normalement ; chaque pièce se remplace depuis une sauvegarde ou par un fichier,
 * accepté seulement si son empreinte est celle enregistrée.
 */
import { useId, useState, type FormEvent } from 'react';
import type { FileToCheck } from '../../../core/contracts/api/backup';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { FileChoice } from '../../components/file-choice';
import { Button, ErrorBanner, FormField, formatDateTime } from '../../components/ui';
import { useToast } from '../../components/toast';
import { BACKUP_FILTERS } from './common';
import './files-to-check.css';

const KIND_LABEL: Record<FileToCheck['kind'], string> = {
  document: 'Document',
  template: 'Modèle de document',
  recording: 'Enregistrement',
  import: 'Fichier importé',
  extension: 'Extension',
  card: 'Pièce jointe d’une carte',
  meeting: 'Pièce jointe d’une réunion',
  other: 'Fichier',
};

export const problemLabel = (p: FileToCheck['problem']): string => (p === 'missing' ? 'pièce absente' : p === 'unreadable' ? 'pièce illisible (accès refusé ou fichier retenu par un autre programme)' : 'pièce endommagée');

/** Nom lisible d'une pièce : genre, référence, titre, version, projet. */
export function pieceName(f: FileToCheck): string {
  const ref = f.reference ? `${f.reference} ` : '';
  const version = f.version ? `, version ${f.version}` : '';
  const project = f.project ? ` (projet « ${f.project} »)` : '';
  return `${KIND_LABEL[f.kind]} ${ref}« ${f.title} »${version}${project}`;
}

function ReplaceForm({ file, from, onDone, onCancel }: { file: FileToCheck; from: 'backup' | 'file'; onDone: (remaining: FileToCheck[]) => void; onCancel: () => void }) {
  const [source, setSource] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const toast = useToast();
  const sourceId = useId();
  const passwordId = useId();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!source) return;
    setBusy(true);
    setError(null);
    call('backup.replaceDamagedFile', { path: file.path, from, source, ...(from === 'backup' && password ? { password } : {}) })
      .then((r) => {
        toast.success(`Pièce remplacée : ${r.replaced.title}`);
        onDone(r.remaining);
      })
      .catch((err) => setError(toApiError(err)))
      .finally(() => setBusy(false));
  };
  return (
    <form className="files-to-check-form" onSubmit={submit} aria-label={from === 'backup' ? 'Remplacer depuis une sauvegarde' : 'Remplacer par un fichier'}>
      <FormField label={from === 'backup' ? 'Sauvegarde qui contient la pièce' : 'Fichier de remplacement'} htmlFor={sourceId} required>
        <FileChoice
          id={sourceId}
          value={source}
          choose={() =>
            call('shell.chooseFile', from === 'backup' ? { title: 'Choisir la sauvegarde qui contient la pièce', filters: BACKUP_FILTERS } : { title: 'Choisir le fichier de remplacement' })
          }
          onChosen={setSource}
          onError={setError}
          disabled={busy}
        />
      </FormField>
      {from === 'backup' && (
        <FormField label="Mot de passe de la sauvegarde" htmlFor={passwordId} hint="Inutile pour une sauvegarde automatique de cet espace.">
          <input id={passwordId} type="password" autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)} />
        </FormField>
      )}
      <p className="muted">La pièce n’est remplacée que si son empreinte est exactement celle enregistrée ; sinon rien ne change.</p>
      <ErrorBanner error={error} />
      <div className="input-row">
        <Button variant="primary" type="submit" disabled={busy || !source}>
          Remplacer la pièce
        </Button>
        <Button onClick={onCancel} disabled={busy}>
          Annuler
        </Button>
      </div>
    </form>
  );
}

export function FilesToCheckPanel() {
  const query = useQuery(() => call('backup.filesToCheck'), []);
  const [files, setFiles] = useState<FileToCheck[] | null>(null);
  const [open, setOpen] = useState<{ path: string; from: 'backup' | 'file' } | null>(null);
  const list = files ?? query.data ?? [];
  if (list.length === 0) return null;
  return (
    <section className="banner banner-warning files-to-check" aria-labelledby="files-to-check-title" data-testid="files-to-check">
      <h2 id="files-to-check-title">Fichiers à vérifier</h2>
      <p>
        L’espace est ouvert, mais {list.length === 1 ? 'une pièce conservée ne correspond plus' : `${list.length} pièces conservées ne correspondent plus`} à ce qui
        a été enregistré (fichier absent, modifié, illisible ou mis en quarantaine par un antivirus). Le reste de votre travail est
        intact. Remplacez chaque pièce depuis une sauvegarde, ou par une copie du fichier d’origine : elle n’est acceptée que si
        son empreinte est exactement celle enregistrée.
        {list.some((f) => f.kind !== 'card' && f.kind !== 'meeting')
          ? ' D’ici là, un document, modèle, enregistrement, fichier importé ou extension signalé ne s’ouvre pas, et la sauvegarde de l’espace est refusée, pour ne jamais enregistrer une pièce abîmée comme bonne.'
          : ''}
      </p>
      <ul className="files-to-check-list">
        {list.map((f) => (
          <li key={f.path} data-file-to-check={f.path}>
            <div>
              <strong>{pieceName(f)}</strong> : {problemLabel(f.problem)}
              {f.date ? <span className="muted"> — enregistrée le {formatDateTime(f.date)}</span> : null}
            </div>
            <div className="input-row">
              <Button onClick={() => setOpen({ path: f.path, from: 'backup' })} aria-label={`Remplacer depuis une sauvegarde : ${f.title}`}>
                Remplacer depuis une sauvegarde…
              </Button>
              <Button onClick={() => setOpen({ path: f.path, from: 'file' })} aria-label={`Remplacer par un fichier : ${f.title}`}>
                Remplacer par un fichier…
              </Button>
            </div>
            {open?.path === f.path && (
              <ReplaceForm
                key={open.from}
                file={f}
                from={open.from}
                onDone={(remaining) => {
                  setOpen(null);
                  setFiles(remaining);
                }}
                onCancel={() => setOpen(null)}
              />
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
