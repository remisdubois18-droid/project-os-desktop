/** Geste fait dans une fenêtre ouverte par l'éditeur (nom d'un modèle, plusieurs notes) : il ne doit rien changer au dessin, derrière. */
export const isInDialog = (target: EventTarget): boolean => Boolean((target as Partial<HTMLElement>).closest?.('[role="dialog"]'));
