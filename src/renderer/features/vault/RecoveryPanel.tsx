/** Clé de secours à imprimer, dans le panneau « Chiffrement de l'espace » (D-485, question 4) : la créer, la refaire, la retirer. */
import { useId, useState, type FormEvent } from 'react';
import { call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { exceptProjectContent } from '../../api/refresh';
import { maySpaceExit } from '../../components/before-close';
import { afterLeaveGuards } from '../../components/leave-guard';
import { reopenWithRecovery } from '../../components/recovery/offer';
import { RecoverySheetDialog, RenewChoice } from '../../components/recovery/RecoverySheetDialog';
import { MoreHelp } from '../../components/MoreHelp';
import { sheetDay } from '../../components/recovery/texts';
import { useToast } from '../../components/toast';
import { Badge, Button, FormField, Modal } from '../../components/ui';

export function RecoveryPanel({ passwordSet, onRenewed }: { passwordSet: boolean; onRenewed: () => void }) {
  const status = useQuery(() => call('workspace.recoveryStatus'), [], exceptProjectContent);
  const [open, setOpen] = useState<'create' | 'remove' | null>(null);
  const sheet = status.data?.sheet ?? null;
  const toast = useToast();
  /** Mot de passe oublié alors que l'espace est ouvert : il se ferme et l'accueil demande les mots de la feuille. */
  const closeAndUseSheet = () =>
    afterLeaveGuards(() => {
      void (async () => {
        if (!(await maySpaceExit())) return;
        try {
          const workspace = await call('workspace.current');
          if (workspace && sheet) reopenWithRecovery({ directory: workspace.directory, sheet });
          await call('workspace.close');
        } catch (e) {
          reopenWithRecovery(null);
          toast.error('Impossible de fermer l’Espace de travail', [toApiError(e).message]);
        }
      })();
    });
  const close = () => {
    setOpen(null);
    status.reload();
  };
  return (
    <div data-recovery-panel>
      <h3>Clé de secours à imprimer</h3>
      {status.error && (
        <p className="banner banner-error" role="alert">
          {status.error.message}
        </p>
      )}
      {status.data &&
        (sheet ? (
          <>
            <p>
              <Badge tone="ok">Clé de secours créée</Badge> Feuille {sheet.mark}, du {sheetDay(sheet.createdAt)}.
            </p>
            <p className="muted">Elle rouvre l’Espace de travail si le mot de passe est oublié, et les sauvegardes faites avec elle. Changer le mot de passe ne la périme pas.</p>
            <div className="recovery-actions">
              <Button onClick={() => setOpen('create')}>Refaire la feuille…</Button>
              <Button onClick={() => setOpen('remove')}>Retirer la clé de secours…</Button>
            </div>
            <MoreHelp label="Mot de passe oublié ?">
              <p>Avec la feuille, vous choisissez un nouveau mot de passe. L’Espace de travail se ferme, puis l’accueil vous demande les mots.</p>
              <Button size="sm" onClick={closeAndUseSheet}>
                Fermer l’Espace de travail et utiliser la feuille
              </Button>
            </MoreHelp>
          </>
        ) : passwordSet ? (
          <>
            <p className="muted">Une feuille imprimée rouvre l’Espace de travail si vous oubliez son mot de passe, et vos prochaines sauvegardes. Sans elle, chaque sauvegarde demande son mot de passe.</p>
            <Button onClick={() => setOpen('create')}>Créer la clé de secours…</Button>
          </>
        ) : (
          <p className="muted">Choisissez d’abord un mot de passe ci-dessous : la clé de secours sert à rouvrir l’Espace de travail quand il est oublié.</p>
        ))}
      {open === 'create' && <RecoverySheetDialog replacing={sheet !== null} onClose={close} onRenewed={onRenewed} />}
      {open === 'remove' && <RemoveDialog onClose={close} onRenewed={onRenewed} />}
    </div>
  );
}

function RemoveDialog({ onClose, onRenewed }: { onClose: () => void; onRenewed: () => void }) {
  const id = useId();
  const toast = useToast();
  const [password, setPassword] = useState('');
  const [renew, setRenew] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setFailure(null);
    setBusy(true);
    try {
      await call('workspace.recoveryRemove', { password });
    } catch (err) {
      setFailure(toApiError(err).message);
      setBusy(false);
      return;
    }
    toast.success('Clé de secours retirée. Détruisez la feuille.');
    if (renew) {
      try {
        await call('workspace.setPassword', { current: password, password, renewKey: true });
        toast.success('Clé des données renouvelée.');
        onRenewed();
      } catch (err) {
        toast.error('La clé de secours est retirée, mais la clé des données n’a pas été renouvelée', [toApiError(err).message]);
      }
    }
    onClose();
  };

  return (
    <Modal
      title="Retirer la clé de secours"
      onClose={busy ? () => undefined : onClose}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            Annuler
          </Button>
          <Button variant="danger" type="submit" form={`${id}-form`} disabled={busy || !password}>
            Retirer
          </Button>
        </>
      }
    >
      <p>La feuille n’ouvrira plus cet Espace de travail. Un mot de passe oublié ne pourra plus être remplacé.</p>
      <form id={`${id}-form`} onSubmit={(e) => void submit(e)} data-typing-ignored>
        <FormField label="Mot de passe de l’Espace de travail" htmlFor={`${id}-password`} required error={failure ?? undefined}>
          <input id={`${id}-password`} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </FormField>
        <RenewChoice id={`${id}-renew`} checked={renew} onChange={setRenew} />
      </form>
    </Modal>
  );
}
