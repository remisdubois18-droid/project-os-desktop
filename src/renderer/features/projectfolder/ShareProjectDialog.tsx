/**
 * « Partager ce projet… » (D-485) : mot de passe du projet choisi, changé ou retiré, et « Changer la clé du projet ». Le mot de passe ne vit
 * que dans l'état de cette fenêtre : effacé dès qu'il a servi, à sa fermeture et quand l'Espace de travail se verrouille.
 */
import { useId, useState, type FormEvent } from 'react';
import type { ProjectCopyState } from '../../../core/contracts/project-copy';
import { newPasswordBlocker } from '../../../core/domain/workspace-password';
import { call, toApiError, type ApiError } from '../../api/client';
import { useLockGuard } from '../../components/leave-guard';
import { PasswordStrength } from '../../components/password-strength';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import * as T from './share-texts';

const Lines = ({ lines }: { lines: readonly string[] }) => lines.map((line) => <p key={line}>{line}</p>);

export function ShareProjectDialog({ projectId, hasPassword, onClose, onDone }: { projectId: string; hasPassword: boolean; onClose: () => void; onDone: () => void }) {
  const id = useId();
  /** `true` : on change la clé ; sinon, seulement le mot de passe. */
  const [changingKey, setChangingKey] = useState(false);
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [done, setDone] = useState<string[] | null>(null);

  const forget = () => {
    setPassword('');
    setAgain('');
  };
  // Verrouillage : le mot de passe quitte l'écran avant tout, et rien ne retient le verrouillage.
  useLockGuard(password !== '' || again !== '', 'save', () => {
    forget();
    return Promise.resolve(true);
  });

  const run = async (gesture: T.ShareGesture, work: () => Promise<ProjectCopyState>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      setDone(T.doneLines(gesture, await work()));
      forget();
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
      onDone();
    }
  };
  const close = () => {
    if (!busy) onClose();
  };
  const show = (key: boolean) => {
    forget();
    setError(null);
    setChangingKey(key);
  };

  const without = changingKey && password === '' && again === '';
  const blocker = without ? null : newPasswordBlocker(password, again, 'projet');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (blocker !== null) return;
    if (changingKey) void run(without ? 'key' : 'keyWithPassword', () => call('projectcopy.changeKey', { projectId, password: without ? null : password }));
    else void run('set', () => call('projectcopy.setPassword', { projectId, password }));
  };

  if (done) {
    return (
      <Modal
        title={changingKey ? T.KEY_TITLE : T.SHARE_TITLE}
        onClose={close}
        footer={
          <Button variant="primary" data-autofocus onClick={close}>
            Fermer
          </Button>
        }
      >
        <div role="status" data-testid="share-project-done">
          <Lines lines={done} />
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      title={changingKey ? T.KEY_TITLE : T.SHARE_TITLE}
      onClose={close}
      footer={
        <>
          <Button onClick={() => (changingKey ? show(false) : close())} disabled={busy}>
            {changingKey ? 'Retour' : 'Annuler'}
          </Button>
          {!changingKey && hasPassword && (
            <Button disabled={busy} onClick={() => void run('removed', () => call('projectcopy.setPassword', { projectId, password: null }))}>
              Retirer le mot de passe
            </Button>
          )}
          <Button type="submit" form={`${id}-form`} variant={changingKey ? 'danger' : 'primary'} disabled={busy || blocker !== null} aria-describedby={blocker ? `${id}-why` : undefined}>
            {changingKey ? 'Changer la clé du projet' : hasPassword ? 'Changer le mot de passe' : 'Mettre ce mot de passe'}
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} />
      <Lines lines={changingKey ? T.KEY_LINES : [T.SHARE_LEAD, hasPassword ? T.PASSWORD_STATE.yes : T.PASSWORD_STATE.no, T.CLEAR_FILES, hasPassword ? T.NOT_TAKEN_BACK.yes : T.NOT_TAKEN_BACK.no]} />
      <form id={`${id}-form`} onSubmit={submit}>
        {changingKey && <p>{T.KEY_PASSWORD}</p>}
        <FormField label="Nouveau mot de passe du projet" htmlFor={`${id}-pw`}>
          <input id={`${id}-pw`} type="password" autoComplete="new-password" data-autofocus={changingKey ? undefined : true} value={password} disabled={busy} onChange={(e) => setPassword(e.target.value)} aria-describedby={`${id}-strength`} />
        </FormField>
        <PasswordStrength id={`${id}-strength`} value={password} problemShown={blocker !== null} />
        <FormField label="Confirmation" htmlFor={`${id}-pw2`}>
          <input id={`${id}-pw2`} type="password" autoComplete="new-password" value={again} disabled={busy} onChange={(e) => setAgain(e.target.value)} />
        </FormField>
        {blocker && (
          <p className="hint" id={`${id}-why`}>
            {blocker}
          </p>
        )}
      </form>
      {!changingKey && (
        <>
          <p>{T.KEY_LEAD}</p>
          <p>
            <Button size="sm" disabled={busy} onClick={() => show(true)}>
              {T.CHANGE_KEY}
            </Button>
          </p>
        </>
      )}
    </Modal>
  );
}
