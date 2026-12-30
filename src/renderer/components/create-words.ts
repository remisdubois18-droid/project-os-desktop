/**
 * Titre d'une fenêtre qui ajoute un élément de la méthode (D-1292) : le même partout, tiré du nom du type (« Ajouter : Risque »),
 * comme son bouton « + Risque ». Le nom d'un type n'a pas de genre connu : ni « Nouveau » ni « Nouvelle ».
 */
export const createTitle = (typeLabel: string): string => `Ajouter : ${typeLabel}`;
