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

/** Donne le focus à l'élément d'identifiant `id` (jamais perdu sur `body`) ; attend le rendu suivant si l'élément n'existe pas encore. */
export function focusId(id: string | null): void {
  if (id === null) return;
  const go = (): boolean => {
    const el = document.getElementById(id);
    el?.focus();
    return !!el;
  };
  if (!go()) requestAnimationFrame(() => void go());
}
