/** Créer ou refaire la clé de secours à imprimer (D-485, question 4) : la feuille se montre, s'imprime et se recopie dans `SheetDialog`. */
import { useId, useState } from 'react';
import type { ApiResult } from '../../../core/contracts/api';
import { tied } from '../../../core/domain/spacing';
import { call, toApiError } from '../../api/client';
import { useToast } from '../toast';
import { ProjectKeysNotice } from './ProjectKeys';
import { SheetDialog } from './SheetDialog';
import { OLD_SHEET_TRUTH, RECOVERY_PDF_WARNING, RECOVERY_UNDERSTAND, sheetDay } from './texts';

const FORGOTTEN = tied(
  'Mot de passe oublié : ouvrez l’Espace de travail dans Project OS, cliquez « Mot de passe oublié ? », puis « J’ai ma clé de secours ». Recopiez les mots dans l’ordre et choisissez un nouveau mot de passe.',
);
const LOST_COMPUTER = tied(
  'Ordinateur perdu : dans Project OS, choisissez « Restaurer une sauvegarde », puis « Mot de passe oublié ? ». Cette feuille ouvre les sauvegardes faites après sa création.',
);

type Sheet = ApiResult<'workspace.recoveryPrepare'>;

export function RecoverySheetDialog({ replacing, onClose, onRenewed }: { replacing: boolean; onClose: () => void; onRenewed?: () => void }) {
  const id = useId();
  const toast = useToast();
  const [renew, setRenew] = useState(false);

  const confirm = async (sheet: Sheet, password: string) => {
    await call('workspace.recoveryConfirm', { mark: sheet.mark });
    toast.success(`Clé de secours ${replacing ? 'refaite' : 'créée'} : feuille ${sheet.mark}. Rangez-la en lieu sûr.`);
    if (!replacing || !renew) return;
    try {
      await call('workspace.setPassword', { current: password, password, renewKey: true });
      toast.success('Clé des données renouvelée.');
      onRenewed?.();
    } catch (err) {
      toast.error('La nouvelle feuille est valable, mais la clé des données n’a pas été renouvelée', [toApiError(err).message]);
    }
  };

  return (
    <SheetDialog<Sheet>
      title={replacing ? 'Refaire la clé de secours' : 'Créer une clé de secours à imprimer'}
      understand={RECOVERY_UNDERSTAND}
      asksPassword
      keepsPassword={renew}
      choices={replacing && <RenewChoice id={`${id}-renew`} checked={renew} onChange={setRenew} />}
      prepare={(password) => call('workspace.recoveryPrepare', { password })}
      pdfWarning={RECOVERY_PDF_WARNING}
      printRoot="cle-de-secours"
      sheetTitle="Clé de secours Project OS"
      facts={(sheet) => [
        ['Espace de travail', sheet.workspaceName],
        ['Date', sheetDay(sheet.createdAt)],
        ['Repère', sheet.mark],
      ]}
      howTo={
        <>
          <p>{FORGOTTEN}</p>
          <p>{LOST_COMPUTER}</p>
          <p>Cette feuille ouvre tout l’Espace de travail et ses sauvegardes : rangez-la comme la clé d’un coffre, loin d’elles.</p>
        </>
      }
      checkNote="Recopiez ces trois mots depuis la feuille que vous tenez. La clé de secours ne servira qu’une fois cette étape finie."
      confirmLabel={replacing ? 'Refaire la clé de secours' : 'Créer la clé de secours'}
      confirm={confirm}
      abandoned={replacing ? 'Feuille non enregistrée : l’ancienne reste valable. Si vous avez imprimé la nouvelle, jetez-la.' : 'Clé de secours non créée. Si vous avez imprimé la feuille, jetez-la.'}
      onClose={onClose}
    />
  );
}

/** Case « Renouveler aussi la clé des données », avec la vérité sur l'ancienne feuille. */
export function RenewChoice({ id, checked, onChange }: { id: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div data-recovery-renew>
      <p id={`${id}-why`}>{OLD_SHEET_TRUTH}</p>
      <label className="checkbox" htmlFor={id}>
        <input id={id} type="checkbox" checked={checked} aria-describedby={`${id}-why`} onChange={(e) => onChange(e.target.checked)} /> Renouveler aussi la clé des données (plus long), si l’ancienne feuille a pu
        être vue ou perdue
      </label>
      {checked && <ProjectKeysNotice />}
    </div>
  );
}
