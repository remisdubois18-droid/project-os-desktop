/**
 * Horloge d'un essai qui demande un aperçu puis envoie : elle avance normalement, mais part du début d'une minute.
 * L'accord d'un envoi vaut pour la minute de son aperçu : à l'heure réelle, l'essai rougit quand la minute change entre
 * les deux gestes.
 */
export function debutDeMinute(): () => Date {
  const retard = Date.now() % 60_000;
  return () => new Date(Date.now() - retard);
}
