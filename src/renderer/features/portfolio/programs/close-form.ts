/** Fermer une fenêtre de saisie du Portefeuille (D-578) : une saisie non enregistrée ne part pas sans question. */
import { askConfirm } from '../../../components/confirm-dialog';
import { LEAVE_FORM_MESSAGE } from '../../../components/leave-guard';

export function closeForm(dirty: boolean, close: () => void): void {
  if (!dirty) return close();
  void askConfirm({ title: 'Quitter sans enregistrer ?', message: LEAVE_FORM_MESSAGE, confirmLabel: 'Quitter sans enregistrer', cancelLabel: 'Continuer la saisie' }).then((ok) => {
    if (ok) close();
  });
}
