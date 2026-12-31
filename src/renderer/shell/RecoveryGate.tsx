/**
 * Clé de secours dans l'espace ouvert (D-485, question 4) :
 * - espace ouvert avec la feuille : un nouveau mot de passe est demandé aussitôt ; y renoncer referme l'espace, l'ancien reste valable ;
 * - clé de secours modifiée hors de l'application : elle a été refusée et remise, et cela se dit ;
 * - espace qui vient d'être créé : la feuille est proposée en une phrase, « Plus tard » la retire.
 */
import { useId, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { WORKSPACE_PASSWORD_MIN, workspacePasswordProblem } from '../../core/domain/workspace-password';
import { call, toApiError } from '../api/client';
import { useQuery } from '../api/hooks';
import { PasswordStrength } from '../components/password-strength';
import { offerRecovery, useRecoveryOffer } from '../components/recovery/offer';
import '../components/recovery/recovery.css';
import { RecoverySheetDialog } from '../components/recovery/RecoverySheetDialog';
import { useToast } from '../components/toast';
import { Button, FormField, Modal } from '../components/ui';

export function RecoveryGate({ workspaceId, offerHere }: { workspaceId: string; offerHere: boolean }) {
  // Lu à l'ouverture, puis après une réponse : rien d'autre ne le change ici.
  const status = useQuery(() => call('workspace.recoveryStatus'), [workspaceId], () => false);
  const [seen, setSeen] = useState(false);
  const s = status.data;
  return (
    <>
      {s?.openedWithSheet && createPortal(<NewPasswordDialog usedMark={s.usedMark} validMark={s.sheet?.mark ?? null} onDone={status.reload} />, document.body)}
      {s?.restored && !seen && (
        <div className="banner banner-warning" role="alert" data-recovery-restored>
          <p>
            <strong>La clé de secours de cet Espace de travail avait été modifiée hors de l’application, ou son enregistrement avait été coupé.</strong>{' '}
            {s.sheet ? `Cette modification a été refusée : votre feuille ${s.sheet.mark} reste la bonne.` : 'Cette modification a été refusée : cet Espace de travail n’a pas de clé de secours.'} Si cela vous
            surprend, demandez qui a accès au dossier de l’Espace de travail.
          </p>
          <Button size="sm" onClick={() => setSeen(true)}>
            J’ai compris
          </Button>
        </div>
      )}
      <Offer workspaceId={workspaceId} shown={offerHere && s !== undefined && s.sheet === null && !s.openedWithSheet} />
    </>
  );
}

function Offer({ workspaceId, shown }: { workspaceId: string; shown: boolean }) {
  const offered = useRecoveryOffer(workspaceId);
  const [creating, setCreating] = useState(false);
  if (creating) {
    return createPortal(
      <RecoverySheetDialog
        replacing={false}
        onClose={() => {
          setCreating(false);
          offerRecovery(null);
        }}
      />,
      document.body,
    );
  }
  if (!offered || !shown) return null;
  return (
    <div className="banner banner-info recovery-offer" role="note" data-recovery-offer>
      Mot de passe oublié un jour ? Une clé de secours imprimée rouvrira votre Espace de travail.{' '}
      <Button size="sm" onClick={() => setCreating(true)}>
        Créer la clé de secours…
      </Button>{' '}
      <Button size="sm" variant="ghost" onClick={() => offerRecovery(null)}>
        Plus tard
      </Button>
    </div>
  );
}

function NewPasswordDialog({ usedMark, validMark, onDone }: { usedMark: string | null; validMark: string | null; onDone: () => void }) {
  const id = useId();
  const toast = useToast();
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const problem = workspacePasswordProblem(password) ?? (password === password2 ? null : 'Les deux saisies du nouveau mot de passe ne sont pas identiques.');
    setFailure(problem);
    if (problem) return;
    setBusy(true);
    call('workspace.recoverySetPassword', { password })
      .then(() => {
        if (usedMark === validMark) toast.success('Nouveau mot de passe choisi. Votre clé de secours reste valable : remettez-la en lieu sûr.');
        else toast.info(`Nouveau mot de passe choisi. La feuille ${usedMark ?? ''} est périmée : détruisez-la. ${validMark ? `La bonne est la feuille ${validMark}.` : 'Vous pouvez en créer une dans Paramètres, « Protection et mots de passe ».'}`);
        onDone();
      })
      .catch((err: unknown) => setFailure(toApiError(err).message))
      .finally(() => setBusy(false));
  };
  const giveUp = () => {
    setBusy(true);
    call('workspace.close').catch((err: unknown) => {
      setFailure(toApiError(err).message);
      setBusy(false);
    });
  };

  return (
    <Modal
      title="Choisissez un nouveau mot de passe"
      // Ni Échap ni un clic à côté ne referment l'espace sans le dire : la personne vient de recopier toute sa feuille.
      onClose={() => setFailure('Choisissez un nouveau mot de passe, ou cliquez « Renoncer et fermer l’Espace de travail ».')}
      footer={
        <>
          <Button onClick={giveUp} disabled={busy}>
            Renoncer et fermer l’Espace de travail
          </Button>
          <Button variant="primary" type="submit" form={`${id}-form`} disabled={busy || !password || !password2}>
            Choisir ce mot de passe
          </Button>
        </>
      }
    >
      <p>Votre clé de secours a ouvert l’Espace de travail. Choisissez un nouveau mot de passe : il remplacera l’ancien. Si vous renoncez, rien n’est changé.</p>
      <form id={`${id}-form`} onSubmit={submit} data-typing-ignored data-recovery-new-password>
        <FormField label="Nouveau mot de passe" htmlFor={`${id}-1`} required hint="Notez-le en lieu sûr.">
          <input id={`${id}-1`} type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={WORKSPACE_PASSWORD_MIN} />
        </FormField>
        <PasswordStrength value={password} />
        <FormField label="Confirmer le mot de passe" htmlFor={`${id}-2`} required>
          <input id={`${id}-2`} type="password" autoComplete="new-password" value={password2} onChange={(e) => setPassword2(e.target.value)} required minLength={WORKSPACE_PASSWORD_MIN} />
        </FormField>
        {failure && (
          <p className="banner banner-error" role="alert">
            {failure}
          </p>
        )}
      </form>
    </Modal>
  );
}
