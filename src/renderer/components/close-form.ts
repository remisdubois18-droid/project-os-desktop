/** Fermer une fenêtre de saisie (D-578) : une saisie non enregistrée ne part pas sans question. */
import { askLeaveForm } from './leave-guard';

export function closeForm(dirty: boolean, close: () => void): void {
  if (!dirty) return close();
  void askLeaveForm().then((ok) => {
    if (ok) close();
  });
}
