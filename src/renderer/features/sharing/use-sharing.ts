/**
 * Données de l'écran « Partage de projets » (F2) : une requête par bloc, rechargée après chaque écriture validée (`useQuery`).
 * Aucune règle ici : tout vient du backend (`projectfile.*`, `profile.nameStatus`, `documents.getFolder`, `access.status`).
 */
import type { DocumentsFolderState } from '../../../core/contracts/api/documents';
import type { NameStatus } from '../../../core/contracts/api/core';
import type { ProjectFileList } from '../../../core/contracts/api/projectfile';
import type { ProjectSummary } from '../../../core/contracts/entities';
import { call } from '../../api/client';
import { useQuery, type QueryState } from '../../api/hooks';

export interface SharingData {
  /** Espace d'équipe : les deux gestes sont remplacés par une phrase, le nom est celui du compte. */
  team: QueryState<boolean>;
  folder: QueryState<DocumentsFolderState>;
  /** Liste du dossier réservé ; jamais demandée en espace d'équipe (le backend la refuse). */
  list: QueryState<ProjectFileList | null>;
  projects: QueryState<ProjectSummary[]>;
  name: QueryState<NameStatus>;
}

export function useSharing(): SharingData {
  const team = useQuery(async () => (await call('access.status')).team, []);
  const isTeam = team.data === true;
  const folder = useQuery(() => call('documents.getFolder', {}), []);
  // Un dossier réglé ou changé (rubrique voisine) relance la liste : elle dépend du réglage lu au moment de l'appel.
  const list = useQuery(async () => (isTeam || team.data === undefined ? null : await call('projectfile.list', {})), [isTeam, team.data === undefined, folder.data?.folder ?? null]);
  const projects = useQuery(() => call('projects.list', { status: ['active', 'closed', 'archived'] }), []);
  const name = useQuery(() => call('profile.nameStatus', {}), []);
  return { team, folder, list, projects, name };
}

/**
 * Donne le focus à l'élément d'identifiant `id` (jamais perdu sur `body`). L'élément peut n'exister qu'après le rendu qui suit l'appel :
 * quelques images sont attendues (une demi-seconde au plus) avant de renoncer.
 */
export function focusId(id: string | null): void {
  if (id === null) return;
  let frames = 0;
  const go = (): void => {
    const el = document.getElementById(id);
    if (el) {
      el.focus();
      // Une fenêtre qui se ferme rend parfois le focus à son déclencheur (déjà retiré de la page) juste après : le focus tombe
      // alors sur le corps du document. On le reprend une fois, deux images plus tard, seulement s'il est perdu (jamais volé
      // à un autre élément que la personne a choisi).
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          const now = document.activeElement;
          if ((now === null || now === document.body) && el.isConnected) el.focus();
        }),
      );
    } else if (++frames < 30) requestAnimationFrame(go);
  };
  go();
}
