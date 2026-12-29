/**
 * « Fichiers à vérifier » (D-372, DATA-N01) : en tête de l'espace ouvert quand une pièce conservée (version de document,
 * modèle, enregistrement, fichier importé, extension, pièce de carte ou de réunion) a été trouvée absente ou modifiée à
 * l'ouverture. Le reste de l'espace s'utilise normalement ; chaque pièce se remplace depuis une sauvegarde ou par un fichier,
 * accepté seulement si son empreinte est celle enregistrée.
 */
import { useEffect, useId, useState, type FormEvent } from 'react';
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
  card: 'Pièce jointe d’un élément',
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
        <FormField label="Mot de passe de la sauvegarde" htmlFor={passwordId} hint="Inutile pour une sauvegarde automatique de cet Espace de travail.">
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

/**
 * « Je n'ai aucune copie » (F2, DATA-R01) : la pièce est déclarée perdue, elle n'est plus exigée par la sauvegarde. Si une
 * sauvegarde programmée est réglée, elle est lancée aussitôt : une sauvegarde de tout le reste en deux gestes.
 */
function DeclareLostForm({ file, onDone, onCancel }: { file: FileToCheck; onDone: (remaining: FileToCheck[]) => void; onCancel: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const toast = useToast();
  const schedule = useQuery(() => call('backup.scheduleGet'), []);
  const scheduled = schedule.data?.settings != null;
  const declare = () => {
    setBusy(true);
    setError(null);
    call('backup.declareFileLost', { path: file.path })
      .then(async (r) => {
        // Absente ou modifiée, une autre pièce n'empêche plus la sauvegarde : elle la rend incomplète (D-1032).
        const blocked = r.remaining.some((f) => !f.declarable && f.kind !== 'card' && f.kind !== 'meeting');
        if (!scheduled || blocked) {
          toast.success(
            blocked
              ? `Pièce déclarée perdue : ${r.declared.title}. D’autres pièces bloquent encore la sauvegarde.`
              : `Pièce déclarée perdue : ${r.declared.title}. Les prochaines sauvegardes ne la réclameront plus.`,
          );
          onDone(r.remaining);
          return;
        }
        const before = schedule.data?.lastSuccessAt ?? null;
        onDone(r.remaining);
        try {
          const v = await call('backup.scheduleRunNow');
          if (v.lastSuccessAt && v.lastSuccessAt !== before && !v.lastError) toast.success(`Pièce déclarée perdue : ${r.declared.title}. Sauvegarde programmée faite${v.lastFileName ? ` : ${v.lastFileName}` : ''}.`);
          else toast.error(`Pièce déclarée perdue : ${r.declared.title}. La sauvegarde programmée n’a pas pu se faire`, [v.lastError?.message ?? v.statusMessage ?? 'Relancez-la depuis la rubrique Sauvegarde.']);
        } catch (err) {
          toast.error(`Pièce déclarée perdue : ${r.declared.title}. La sauvegarde programmée n’a pas pu se faire`, [toApiError(err).message]);
        }
      })
      .catch((err) => {
        const e = toApiError(err);
        // Pièce remise à sa place entre-temps, conforme : elle sort de la liste sans être déclarée perdue.
        if ((e.details as { recovered?: unknown } | undefined)?.recovered) {
          toast.success(e.message);
          void call('backup.filesToCheck').then(onDone, () => onDone([]));
          return;
        }
        setError(e);
        setBusy(false);
      });
  };
  return (
    <div className="files-to-check-form" role="group" aria-label="Je n’ai aucune copie de cette pièce">
      <p>
        Si aucune sauvegarde ni aucune copie ne contient cette pièce, déclarez-la perdue : les sauvegardes ne la
        réclameront plus et ne seront plus dites incomplètes à cause d’elle. Rien n’est effacé, la pièce reste citée {file.kind === 'document' ? 'dans l’historique du document' : 'dans l’Espace de travail'} mais
        ne pourra plus être ouverte. Ce choix est inscrit au Journal. Si une sauvegarde plus ancienne la contient encore,
        remplacez-la plutôt depuis cette sauvegarde.
      </p>
      <ErrorBanner error={error} />
      <div className="input-row">
        <Button variant="danger" onClick={declare} disabled={busy || schedule.loading}>
          {scheduled ? 'Déclarer la pièce perdue et sauvegarder le reste' : 'Déclarer la pièce perdue'}
        </Button>
        <Button onClick={onCancel} disabled={busy}>
          Annuler
        </Button>
      </div>
    </div>
  );
}

/** Événement de la fenêtre émis après « Vérifier les fichiers » : le bandeau relit sa liste. */
const FILES_CHECKED_EVENT = 'pos:files-checked';

/**
 * D-379 (DATA-N05) : les empreintes des fichiers conservés sont relues en arrière-plan après l'ouverture. Tant qu'il en reste,
 * l'avancement est relu toutes les deux secondes ; la liste est relue quand elle a changé.
 */
function useFileCheckProgress(onListChanged: () => void): { pending: number; total: number; interrupted?: boolean; unchecked?: number } | null {
  const [progress, setProgress] = useState<{ pending: number; total: number; generation: number; interrupted?: boolean; unchecked?: number } | null>(null);
  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let generation: number | null = null;
    const poll = () => {
      call('backup.filesCheckProgress')
        .then((p) => {
          if (stopped) return;
          setProgress(p);
          if (generation !== null && p.generation !== generation) onListChanged();
          generation = p.generation;
          if (p.pending > 0) timer = setTimeout(poll, 2000);
        })
        .catch(() => undefined);
    };
    poll();
    const again = () => {
      onListChanged();
      if (timer) clearTimeout(timer);
      poll();
    };
    window.addEventListener(FILES_CHECKED_EVENT, again);
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      window.removeEventListener(FILES_CHECKED_EVENT, again);
    };
  }, []);
  return progress;
}

export function FilesToCheckPanel() {
  const query = useQuery(() => call('backup.filesToCheck'), []);
  const [files, setFiles] = useState<FileToCheck[] | null>(null);
  const [open, setOpen] = useState<{ path: string; from: 'backup' | 'file' | 'lost' } | null>(null);
  const progress = useFileCheckProgress(() => {
    setFiles(null);
    query.reload();
  });
  const list = files ?? query.data ?? [];
  // RCD-17 (audit du 21/12/2026) : contrôle interrompu par une erreur, jamais montré comme terminé ; « Relancer » le refait.
  const interrupted = progress?.interrupted ? <FileCheckInterrupted unchecked={progress.unchecked ?? 0} /> : null;
  if (list.length === 0) {
    if (interrupted) return interrupted;
    return progress && progress.pending > 0 ? (
      <p className="muted small files-check-progress" role="status" data-testid="files-check-progress">
        Vérification des fichiers conservés en arrière-plan : {progress.total - progress.pending} sur {progress.total}.
      </p>
    ) : null;
  }
  return (
    <section className="banner banner-warning files-to-check" aria-labelledby="files-to-check-title" data-testid="files-to-check">
      <h2 id="files-to-check-title">Fichiers à vérifier</h2>
      {interrupted}
      <p>
        L’Espace de travail est ouvert, mais {list.length === 1 ? 'une pièce conservée ne correspond plus' : `${list.length} pièces conservées ne correspondent plus`} à ce qui
        a été enregistré (fichier absent, modifié, illisible ou mis en quarantaine par un antivirus). Le reste de votre travail est
        intact. Remplacez chaque pièce depuis une sauvegarde, ou par une copie du fichier d’origine : elle n’est acceptée que si
        son empreinte est exactement celle enregistrée.
        {list.some((f) => f.kind !== 'card' && f.kind !== 'meeting')
          ? ' D’ici là, un document, modèle, enregistrement, fichier importé ou extension signalé ne s’ouvre pas. Vos sauvegardes se font sans les pièces absentes ou modifiées et sont dites incomplètes ; une pièce illisible, ou remplacée par un lien, les empêche. Sans aucune copie, choisissez « Je n’ai aucune copie ».'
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
              {f.declarable && (
                <Button onClick={() => setOpen({ path: f.path, from: 'lost' })} aria-label={`Je n’ai aucune copie : ${f.title}`}>
                  Je n’ai aucune copie…
                </Button>
              )}
            </div>
            {open?.path === f.path && open.from === 'lost' && (
              <DeclareLostForm
                file={f}
                onDone={(remaining) => {
                  setOpen(null);
                  setFiles(remaining);
                }}
                onCancel={() => setOpen(null)}
              />
            )}
            {open?.path === f.path && open.from !== 'lost' && (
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

/**
 * « Vérifier les fichiers » (D-379, DATA-N05), page Sauvegarde : relit maintenant l'empreinte de tous les fichiers conservés de
 * l'espace ouvert, sans la mémoire du poste. Un écart rejoint « Fichiers à vérifier ».
 */
/** Phrase et bouton d'un contrôle des fichiers interrompu (RCD-17). */
export function fileCheckInterruptedText(unchecked: number): string {
  return `Le contrôle des fichiers conservés s’est interrompu sur une erreur : ${unchecked > 1 ? `${unchecked} fichiers n’ont` : unchecked === 1 ? 'un fichier n’a' : 'des fichiers n’ont'} pas été relus.`;
}

function FileCheckInterrupted({ unchecked }: { unchecked: number }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const relaunch = () => {
    setBusy(true);
    setError(null);
    call('backup.verifyFiles')
      .then(() => window.dispatchEvent(new Event(FILES_CHECKED_EVENT)))
      .catch((err) => setError(toApiError(err)))
      .finally(() => setBusy(false));
  };
  return (
    <div className="banner banner-warning" role="status" data-testid="files-check-interrupted">
      <p>
        {fileCheckInterruptedText(unchecked)}{' '}
        <Button size="sm" disabled={busy} onClick={relaunch}>
          {busy ? 'Contrôle en cours…' : 'Relancer'}
        </Button>
      </p>
      <ErrorBanner error={error} />
    </div>
  );
}

export function VerifyFilesCard({ disabled }: { disabled: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [result, setResult] = useState<{ checked: number; problems: number } | null>(null);
  const verify = () => {
    setBusy(true);
    setError(null);
    setResult(null);
    call('backup.verifyFiles')
      .then((r) => {
        setResult(r);
        window.dispatchEvent(new Event(FILES_CHECKED_EVENT));
      })
      .catch((err) => setError(toApiError(err)))
      .finally(() => setBusy(false));
  };
  return (
    <section className="card backup-card" aria-labelledby="backup-verify-files">
      <h2 id="backup-verify-files">Vérifier les fichiers de l’Espace de travail</h2>
      <p className="muted">
        Relit chaque document, modèle, enregistrement et pièce jointe conservés et compare son empreinte à celle enregistrée. À
        l’ouverture, ce contrôle se fait en arrière-plan ; une sauvegarde le refait toujours en entier.
      </p>
      <Button disabled={disabled || busy} onClick={verify}>
        {busy ? 'Vérification…' : 'Vérifier les fichiers'}
      </Button>
      <ErrorBanner error={error} />
      {result && (
        <p role="status" data-testid="verify-files-result">
          {result.checked === 0
            ? 'Aucun fichier conservé à vérifier.'
            : `${result.checked} ${result.checked > 1 ? 'fichiers vérifiés' : 'fichier vérifié'} : ${
                result.problems === 0 ? 'tous conformes.' : `${result.problems} à vérifier, voir « Fichiers à vérifier » en tête de l’Espace de travail.`
              }`}
        </p>
      )}
    </section>
  );
}
