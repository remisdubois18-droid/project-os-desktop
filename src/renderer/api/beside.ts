/** Fenêtre « à côté » (D-1393) : ce que son préchargement lui donne. Partout ailleurs, `besideBridge()` est nul. */
import type { ApiMethod } from '../../core/contracts/api';
import type { Project, ProjectDetail } from '../../core/contracts/entities';
import { shownBeside } from '../../core/domain/project-writable';

export interface BesideBridge {
  /** Projet demandé à l'ouverture. */
  projectId: string;
  /** Un autre projet demandé depuis la fenêtre principale. */
  onShow(listener: (projectId: string) => void): () => void;
  /** Ouvre ce projet dans la fenêtre principale, sur la même rubrique. */
  openInMain(projectId: string, tab?: string): void;
}

export const besideBridge = (): BesideBridge | null => (globalThis as { projectOsBesideView?: BesideBridge }).projectOsBesideView ?? null;

/** Tout projet lu par la fenêtre « à côté » est en lecture : chaque écran retire ses gestes de lui-même. */
export function asShownBeside(method: ApiMethod, data: unknown): unknown {
  if (method === 'projects.list') return (data as Project[]).map(shownBeside);
  if (method !== 'projects.get') return data;
  const detail = data as ProjectDetail;
  return { ...detail, project: shownBeside(detail.project) };
}
