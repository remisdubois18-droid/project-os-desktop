/**
 * Dernier message et dernière annulation du lissage, par projet (BAO-26, étape 4) : gardés hors du composant, pour que « Annuler » reste offert
 * quand la personne va voir l'onglet « Charge » puis revient (l'onglet est démonté entre-temps). Mémoire de la fenêtre seulement : une relance
 * l'oublie, comme le Gantt et le calendrier.
 */
import type { GanttUndo } from '../projects/gantt/gantt-write';

export interface LevelingMessage {
  text: string;
  undo: GanttUndo | null;
}

const EMPTY: LevelingMessage = { text: '', undo: null };
const byProject = new Map<string, LevelingMessage>();

export const readLevelingMessage = (projectId: string): LevelingMessage => byProject.get(projectId) ?? EMPTY;
export const keepLevelingMessage = (projectId: string, m: LevelingMessage): void => {
  byProject.set(projectId, m);
};
