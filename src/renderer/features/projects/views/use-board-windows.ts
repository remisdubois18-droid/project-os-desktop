/**
 * Fenêtres du tableau Kanban (RCI-10) : laquelle est ouverte, et sur quelle colonne ou quelle carte. Un seul état, refermé en entier
 * quand le projet ou le tableau change : la vue est réutilisée de l'un à l'autre (K-LIBRE, leçon 6).
 */
import { useEffect } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import { useGroupedState } from '../../../components/use-grouped-state';
import type { TemplateLayerOpen } from './KanbanTemplatesDialog';

export interface BoardWindows {
  /** Étiquettes d'une carte ; `labelsProject` : celles du projet, sans carte. */
  labelsFor: Item | null;
  labelsProject: boolean;
  /** Limite de cartes d'une colonne. */
  limitFor: string | null;
  /** « Colonnes », « Éléments archivés », règles, automatismes, suivi du statut. */
  panel: boolean;
  archive: boolean;
  rules: boolean;
  automations: boolean;
  status: boolean;
  /** Modèles de carte : la liste, ou une création dans une colonne. */
  templates: TemplateLayerOpen;
  /** Copier, garder comme modèle, imprimer ou exporter le tableau. */
  board: 'copy' | 'model' | 'print' | 'export' | null;
  /** Archiver ou déplacer toutes les cartes d'une colonne. */
  bulk: { kind: 'archive' | 'move'; columnId: string } | null;
  /** Affichage du tableau et mesures (D-551, D-553). */
  display: boolean;
  flow: boolean;
  /** Tableaux du projet (D-606). */
  boards: boolean;
  /** Couleur, consigne et minimum d'une colonne. */
  lookFor: string | null;
  /** Fenêtre ouverte depuis le menu d'une carte (D-554). */
  card: { kind: 'edit' | 'move' | 'cover'; itemId: string } | null;
  insertAt: { anchorId: string; side: 'before' | 'after' } | null;
}

const CLOSED: BoardWindows = {
  labelsFor: null,
  labelsProject: false,
  limitFor: null,
  panel: false,
  archive: false,
  rules: false,
  automations: false,
  status: false,
  templates: null,
  board: null,
  bulk: null,
  display: false,
  flow: false,
  boards: false,
  lookFor: null,
  card: null,
  insertAt: null,
};

export type ShowWindow = (change: Partial<BoardWindows>) => void;

export function useBoardWindows(projectId: string, viewKey: string): { open: BoardWindows; show: ShowWindow } {
  const [open, show] = useGroupedState(CLOSED);
  useEffect(() => show(CLOSED), [show, projectId, viewKey]);
  return { open, show };
}
