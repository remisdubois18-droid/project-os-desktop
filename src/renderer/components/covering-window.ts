/**
 * Une fenêtre couvre-t-elle la page ? Les touches de la page (Ctrl + Z, f, x, Échap) se taisent alors. Une fiche posée à côté de la page
 * (`is-aside`, D-1385) ne couvre rien : seules les touches tapées dans la fiche sont pour elle. Sans React.
 */
export const COVERING = '[role="dialog"]:not(.is-aside > .modal)';

export const pageCovered = (): boolean => document.querySelector(COVERING) !== null;

/** Touche tapée ici : pour une fenêtre, ou pour la page ? */
export const keyForWindow = (target: EventTarget | null): boolean => pageCovered() || (target instanceof Element && target.closest('[role="dialog"]') !== null);
