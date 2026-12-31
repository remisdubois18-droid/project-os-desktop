/**
 * Récupérer un Espace de travail dont la base est abîmée (D-1403) : ce qui se lit encore passe dans un dossier neuf, l'original ne bouge pas.
 * Proposé seulement sous un refus d'ouverture qui le dit ; la sauvegarde, elle, rend tout : elle est rappelée d'abord.
 */
import { useEffect, useId, useState, type FormEvent } from 'react';
import type { SalvagedThing, SalvageResult } from '../../../core/contracts/api/backup';
import type { RecoverySheet } from '../../../core/domain/recovery-key';
import { call, joinPath, toApiError, type ApiError } from '../../api/client';
import { emptyRecoveryWords, recoveryWordsComplete, RecoveryWordsInput, unknownWordsOf } from '../../components/recovery/RecoveryWordsInput';
import { sheetDay } from '../../components/recovery/texts';
import { MoreHelp } from '../../components/MoreHelp';
import { plural } from '../../components/text';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import { OperationProgress, cancelledMessage, isCancelled, useBackupProgress } from './common';
import { SyncedFolderNotice, useSyncedFolderCheck } from './SyncedFolderNotice';

const detailsOf = (e: ApiError) => e.details as { passwordSet?: unknown; wrongPassword?: unknown; recoverySheet?: RecoverySheet } | undefined;
const nameOf = (t: SalvagedThing): string => [t.ref, t.name && `« ${t.name} »`, t.project && `(${t.project})`].filter(Boolean).join(' ') || 'Sans nom';
const fileName = (name: string): string => name.replace(/[<>:"/\\|?*]/g, ' ');

function Names({ label, things, testId }: { label: string; things: SalvageResult['lost']; testId: string }) {
  if (things.count === 0) return null;
  const more = things.count - things.names.length;
  return (
    <MoreHelp label={label} testId={testId}>
      <ul>
        {things.names.map((t, i) => (
          <li key={i}>{nameOf(t)}</li>
        ))}
        {more > 0 && <li>{more > 1 ? `et ${more} autres` : 'et 1 autre'}</li>}
      </ul>
    </MoreHelp>
  );
}

/** Ce qui est revenu, ce qui a été refait, ce qui manque. */
export function SalvagedWorkspace({ done }: { done: SalvageResult }) {
  const { lost, rebuilt, files } = done;
  const missing = done.others.filter((o) => o.count !== null);
  const unsure = done.others.filter((o) => o.count === null);
  const whole = lost.count + done.others.length + done.unplaced + done.unlinked + done.methods.length + files.unread.length === 0 && !done.filesKeyLost;
  return (
    <>
      <div role="status">
        <p>
          L’Espace de travail « {done.workspace.name} » a été récupéré dans :
          <br />
          <span className="backup-path">{done.directory}</span>
        </p>
        <p>
          Il contient {plural(done.summary.projects, 'projet', 'projets')} et {plural(done.summary.items, 'élément', 'éléments')}.{whole && <strong> Aucune perte n’a été trouvée.</strong>}
        </p>
      </div>
      {rebuilt.count > 0 && (
        <>
          <p>
            {rebuilt.count > 1
              ? `${rebuilt.count} projets ou éléments ne se lisaient plus : ils ont été refaits d’après l’historique.`
              : 'Un projet ou un élément ne se lisait plus : il a été refait d’après l’historique.'}
          </p>
          <Names label="Voir lesquels" things={rebuilt} testId="salvage-rebuilt" />
        </>
      )}
      {!whole && (
        <div className="banner banner-warning" data-salvage-missing>
          <p>
            <strong>Ce qui manque ou reste à vérifier</strong>
          </p>
          <ul>
            {lost.count > 0 && (
              <li>
                {lost.count > 1 ? `${lost.count} projets ou éléments sont perdus.` : 'Un projet ou un élément est perdu.'}
                <Names label="Voir lesquels" things={lost} testId="salvage-lost" />
              </li>
            )}
            {missing.length > 0 && <li>Lignes perdues : {missing.map((o) => `${o.label} (${o.count})`).join(', ')}.</li>}
            {unsure.length > 0 && <li>Le fichier abîmé ne dit plus s’il y avait autre chose ici : {unsure.map((o) => o.label).join(', ')}.</li>}
            {done.unplaced > 0 && (
              <li>{done.unplaced > 1 ? `${done.unplaced} lignes lues ont été laissées de côté : rien ne dit où elles allaient.` : 'Une ligne lue a été laissée de côté : rien ne dit où elle allait.'}</li>
            )}
            {done.unlinked > 0 && (
              <li>{done.unlinked > 1 ? `${done.unlinked} liens menaient à une information perdue : ils ont été retirés.` : 'Un lien menait à une information perdue : il a été retiré.'}</li>
            )}
            {done.methods.map((m) => (
              <li key={m.project}>
                La méthode du projet « {m.project} » est perdue. « {m.instead} » la remplace.
              </li>
            ))}
            {files.unread.length > 0 && (
              <li>
                {files.unread.length > 1 ? `${files.unread.length} fichiers ou dossiers ne se lisent plus sur le disque :` : 'Un fichier ou un dossier ne se lit plus sur le disque :'}
                <ul>
                  {files.unread.slice(0, 20).map((f) => (
                    <li key={f}>
                      <span className="backup-path">{f}</span>
                    </li>
                  ))}
                  {files.unread.length > 20 && <li>et {files.unread.length - 20} de plus</li>}
                </ul>
              </li>
            )}
            {done.filesKeyLost && <li>La clé des fichiers que l’application garde chiffrés est perdue : ces fichiers ne s’ouvriront plus. Une sauvegarde peut les rendre, depuis « Fichiers à vérifier ».</li>}
          </ul>
        </div>
      )}
      {done.team && <p>Cet Espace de travail ne fait plus partie de l’équipe, pour ne rien abîmer chez vos collègues. Pour y revenir, demandez un code d’invitation à un administrateur de l’équipe.</p>}
      {done.projectFolders && <p>Les projets qui ont leur propre dossier y restent rangés. N’utilisez plus que cet Espace de travail : l’ancien écrirait dans les mêmes dossiers.</p>}
      {done.leftovers && (
        <div className="banner banner-warning" role="status" data-restore-leftovers>
          <p>Un dossier de préparation est resté à côté. Il peut contenir une copie de vos données. Si aucune récupération n’est en cours, supprimez-le :</p>
          <ul>
            {done.leftovers.map((d) => (
              <li key={d}>
                <span className="backup-path">{d}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="muted">L’Espace de travail abîmé n’a pas été modifié. Gardez-le jusqu’à ce que vous ayez vérifié celui-ci. La récupération est inscrite dans le Journal.</p>
    </>
  );
}

export function SalvageDialog({ source, name, onRestore, onClose }: { source: string; name: string; onRestore: () => void; onClose: () => void }) {
  const dirId = useId();
  const pwId = useId();
  const [directory, setDirectory] = useState('');
  const [password, setPassword] = useState<string | null>(null);
  const [sheet, setSheet] = useState<RecoverySheet | null>(null);
  /** Mots de la clé de secours, à la place du mot de passe ; `null` : mot de passe. */
  const [words, setWords] = useState<string[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [cancelled, setCancelled] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [done, setDone] = useState<SalvageResult | null>(null);
  const progress = useBackupProgress(!!busy);
  const synced = useSyncedFolderCheck(directory);

  useEffect(() => {
    let left = false;
    call('workspace.suggestDirectory', { name: `${name} (récupéré)` }).then(
      (d) => !left && setDirectory((now) => now || d),
      () => undefined, // Le champ reste vide : le dossier se choisit.
    );
    return () => {
      left = true;
    };
  }, [name]);

  const close = () => {
    if (busy) void call('backup.cancel');
    onClose();
  };
  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    setError(null);
    setCancelled(null);
    try {
      await fn();
    } catch (e) {
      if (isCancelled(e)) setCancelled(cancelledMessage(e));
      else setError(toApiError(e));
    } finally {
      setBusy(null);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    void run('Récupération en cours…', async () => {
      try {
        setDone(await call('backup.salvage', { path: source, directory: directory.trim(), ...(words ? { passphrase: words.join(' ') } : password ? { password } : {}) }));
      } catch (x) {
        const err = toApiError(x);
        const d = detailsOf(err);
        if (err.code !== 'WORKSPACE_KEY_NEEDED' || d?.passwordSet === false || words) throw x;
        if (d?.recoverySheet) setSheet(d.recoverySheet);
        // Premier essai sans mot de passe : le champ paraît, sans message d'erreur.
        if (password === null) setPassword('');
        else throw x;
      }
    });
  };
  const chooseDirectory = () =>
    run('Choix du dossier…', async () => {
      const parent = await call('shell.chooseDirectory', { title: 'Dossier dans lequel créer l’Espace de travail récupéré', purpose: 'workspaceLocation' });
      if (parent) setDirectory(joinPath(parent, fileName(`${name} (récupéré)`)));
    });
  const open = () =>
    run('Ouverture de l’Espace de travail récupéré…', async () => {
      if (!done) return;
      if (words) await call('workspace.openWithRecovery', { directory: done.directory, passphrase: words.join(' ') });
      else await call('workspace.open', { directory: done.directory, ...(password ? { password } : {}) });
      onClose();
    });

  if (done) {
    return (
      <Modal
        title="Espace de travail récupéré"
        onClose={close}
        footer={
          <>
            <Button onClick={close}>Fermer</Button>
            <Button variant="primary" onClick={() => void open()} disabled={!!busy}>
              Ouvrir l’Espace de travail récupéré
            </Button>
          </>
        }
      >
        <SalvagedWorkspace done={done} />
        {words && <p>Votre clé de secours ouvrira cet Espace de travail. Vous choisirez aussitôt un nouveau mot de passe.</p>}
        {busy && <OperationProgress key={busy} label={busy} progress={progress} />}
        <ErrorBanner error={error} />
      </Modal>
    );
  }
  const ready = directory.trim() !== '' && (words ? recoveryWordsComplete(words) : password !== '');
  return (
    <Modal
      title="Récupérer ce qui se lit encore"
      onClose={close}
      footer={
        <>
          <Button onClick={close}>Fermer</Button>
          <Button variant="primary" type="submit" form="salvage-form" disabled={!!busy || !ready}>
            Récupérer
          </Button>
        </>
      }
    >
      <p>
        Une sauvegarde récente rend tout : si vous en avez une, <button type="button" className="link-button" onClick={onRestore} disabled={!!busy}>restaurez-la</button> plutôt.
      </p>
      <p>Sinon, Project OS relit l’Espace de travail « {name} » morceau par morceau et range ce qui se lit dans un nouvel Espace de travail. Il vous dit ensuite ce qui manque. L’original n’est pas modifié.</p>
      <form id="salvage-form" onSubmit={submit} className="backup-restore-form">
        <FormField label="Dossier du nouvel Espace de travail" htmlFor={dirId} required hint="Dossier inexistant ou vide.">
          <div className="input-row">
            <input id={dirId} value={directory} onChange={(e) => setDirectory(e.target.value)} required />
            <Button onClick={() => void chooseDirectory()} disabled={!!busy}>
              Parcourir…
            </Button>
          </div>
        </FormField>
        <SyncedFolderNotice check={synced} disabled={!!busy} onUse={setDirectory} />
        {password !== null && !words && (
          <>
            <FormField label="Mot de passe de l’Espace de travail" htmlFor={pwId} required>
              <input id={pwId} type="password" autoComplete="off" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} required />
            </FormField>
            {sheet && (
              <MoreHelp label="Mot de passe oublié ?" testId="salvage-password-forgotten">
                <p>
                  Votre clé de secours imprimée convient aussi : feuille <strong>{sheet.mark}</strong>, du {sheetDay(sheet.createdAt)}.
                </p>
                <Button size="sm" onClick={() => (setError(null), setWords(emptyRecoveryWords()))} disabled={!!busy}>
                  J’ai ma clé de secours
                </Button>
              </MoreHelp>
            )}
          </>
        )}
        {words && (
          <>
            <RecoveryWordsInput words={words} onChange={(w) => (setWords(w), setError(null))} unknown={unknownWordsOf(error)} disabled={!!busy} />
            <Button size="sm" onClick={() => (setError(null), setWords(null))} disabled={!!busy}>
              Revenir au mot de passe
            </Button>
          </>
        )}
      </form>
      {busy && <OperationProgress key={busy} label={busy} progress={progress} />}
      {cancelled && (
        <p className="banner banner-warning" role="status">
          {cancelled}
        </p>
      )}
      <ErrorBanner error={error} title={error ? 'Récupération impossible' : undefined} />
    </Modal>
  );
}
