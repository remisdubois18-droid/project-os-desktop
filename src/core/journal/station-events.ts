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

/**
 * Événement du portefeuille noté sur un projet : demande d'origine, arbitrage, programme ou direction, note de priorité (D-543). Le
 * portefeuille appartient à l'espace, pas au projet : ces lignes restent au Journal d'ici et ne partent avec aucun projet.
 */
export const isPortfolioEvent = (action: string): boolean => action.startsWith('portfolio.');
