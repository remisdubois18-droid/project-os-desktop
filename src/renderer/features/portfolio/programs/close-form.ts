/** Fermer une fenêtre de saisie du Portefeuille (D-578) : une saisie non enregistrée ne part pas sans question. */
import { askLeaveForm } from '../../../components/leave-guard';

export function closeForm(dirty: boolean, close: () => void): void {
  if (!dirty) return close();
  void askLeaveForm().then((ok) => {
    if (ok) close();
  });
}
