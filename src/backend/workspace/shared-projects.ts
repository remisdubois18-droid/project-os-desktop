/**
 * Avec quelle équipe un projet est partagé sur cet ordinateur (D-538). Hors du module « team » : un module n'en importe pas un autre. Lit la base
 * seule. Un projet reçu, ou partagé d'ici, a une portée ouverte ; un partage arrêté la ferme.
 */
import type { Db } from '../db/sqlite';

/** `null` : pas d'équipe, ou projet gardé pour soi. */
export function teamOfProject(db: Db, projectId: string): string | null {
  return (
    db.get<{ id: string }>("SELECT t.team_id AS id FROM team_self t WHERE t.status = 'active' AND EXISTS (SELECT 1 FROM team_scopes s WHERE s.of_project = ? AND s.closed_at IS NULL)", projectId)?.id ?? null
  );
}

/** Partagé aujourd'hui, ou l'a été : repris, il réunit ce que chacun a écrit entre-temps. */
export const wasShared = (db: Db, projectId: string): boolean => db.get('SELECT 1 AS x FROM team_scopes WHERE of_project = ?', projectId) !== undefined;

/** Cet ordinateur est dans une équipe : ses modèles publiés s'échangent. */
export const hasTeam = (db: Db): boolean => db.get("SELECT 1 AS x FROM team_self WHERE status = 'active'") !== undefined;
