/**
 * CONTRAT PARTAGÉ — Pont exposé par le preload à l'interface (`window.projectOs`).
 * L'interface n'a accès à rien d'autre : ni Node, ni système de fichiers, ni Electron.
 */
import type { ApiResponse } from './api';
import type { ChangeNotice, WorkspaceInfo } from './entities';

export interface AppEventMap {
  /** Lot de changements validés (après commit). */
  'data.changed': ChangeNotice[];
  /** Espace ouvert, fermé ou renommé. */
  'workspace.changed': WorkspaceInfo | null;
}
export type AppEventName = keyof AppEventMap;

export interface ProjectOsBridge {
  invoke(method: string, params?: unknown): Promise<ApiResponse>;
  on<E extends AppEventName>(event: E, listener: (payload: AppEventMap[E]) => void): () => void;
  platform: string;
}

export const IPC_INVOKE_CHANNEL = 'pos:invoke';
export const IPC_EVENT_CHANNEL = 'pos:event';
