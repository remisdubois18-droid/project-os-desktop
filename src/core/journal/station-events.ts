/**
 * Événement d'historique propre au poste (sauvegardes, espace, application, profil, coffre) : jamais dans un fichier de
 * projet. Audit du 2026-12-11 (D-312) : repris de `core/sync/journal.ts`, retiré avec le travail en équipe ; les préfixes
 * `sync.` et `access.` restent reconnus pour l'historique d'un espace plus ancien.
 */
export function isStationEvent(action: string): boolean {
  return (
    ['sync.', 'backup.', 'workspace.', 'app.', 'profile.', 'shell.', 'security.', 'access.'].some((p) => action.startsWith(p))
  );
}
