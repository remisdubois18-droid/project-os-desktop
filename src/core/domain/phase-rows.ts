/**
 * Lignes d'étapes d'un projet (ARB-R-22, SM-07) : ce que la méthode attend de `project_phases`, calculé en mémoire.
 * Fonction pure, sans lecture ni écriture : la lecture (étapes, clôture, portefeuille) s'en sert pour rendre les lignes
 * manquantes sans rien écrire ; seuls les gestes d'écriture (création, décision, plan, rôle, migration, réception d'un
 * fichier du projet) appliquent `inserts` et `moves` à la base.
 */
import type { PhaseStatus } from '../contracts/entities';

export interface PhaseRowData {
  project_id: string;
  phase_key: string;
  position: number;
  status: PhaseStatus;
  entered_at: string | null;
  exited_at: string | null;
  planned_end: string | null;
}

export interface PhaseRowsPlan {
  /** Lignes effectives (lues, repositionnées, ajoutées), par position. Les lignes absentes de la méthode sont conservées. */
  rows: PhaseRowData[];
  inserts: PhaseRowData[];
  moves: { phase_key: string; position: number }[];
  /** Étape courante à poser quand le projet n'avait aucune ligne ; `undefined` : ne rien changer. */
  currentPhase: string | undefined;
}

/**
 * @param keys clés des étapes de la méthode, dans l'ordre
 * @param stored lignes lues
 * @param enteredAt instant d'entrée de la première étape d'un projet sans ligne
 */
export function planPhaseRows(projectId: string, keys: readonly string[], stored: readonly PhaseRowData[], enteredAt: string): PhaseRowsPlan {
  if (keys.length === 0) return { rows: stored.map((r) => ({ ...r })), inserts: [], moves: [], currentPhase: undefined };
  const rows = stored.map((r) => ({ ...r }));
  const inserts: PhaseRowData[] = [];
  const moves: { phase_key: string; position: number }[] = [];
  const fresh = rows.length === 0;
  keys.forEach((key, i) => {
    const row = rows.find((r) => r.phase_key === key);
    if (!row) {
      inserts.push({
        project_id: projectId,
        phase_key: key,
        position: i,
        status: fresh && i === 0 ? 'active' : 'pending',
        entered_at: fresh && i === 0 ? enteredAt : null,
        exited_at: null,
        planned_end: null,
      });
    } else if (row.position !== i) {
      moves.push({ phase_key: key, position: i });
      row.position = i;
    }
  });
  const all = [...rows, ...inserts].sort((a, b) => a.position - b.position);
  return { rows: all, inserts, moves, currentPhase: fresh ? keys[0] : undefined };
}
