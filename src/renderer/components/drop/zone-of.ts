/** L'endroit qui prendra ce fichier déposé, s'il y en a un (D-930) : le champ de texte au milieu le lui laisse. */
export const DIALOGS = '[role="dialog"], [role="alertdialog"]';

export function takesDroppedFiles(event: DragEvent): boolean {
  const at = event.target instanceof Node ? (event.target instanceof Element ? event.target : event.target.parentElement) : null;
  const zone = at?.closest('[data-drop-zone="active"]');
  return !!zone && zone.closest(DIALOGS) === at!.closest(DIALOGS) && !!event.dataTransfer?.types.includes('Files');
}
