/**
 * CONTRAT PARTAGÉ — Pont exposé par le preload à l'interface (`window.projectOs`).
 * L'interface n'a accès à rien d'autre : ni Node, ni système de fichiers, ni Electron.
 */
import type { ApiResponse } from './api';
import type { ChangeNotice, WorkspaceInfo, WorkspaceOpening } from './entities';

export interface AppEventMap {
  /** Lot de changements validés (après commit). */
  'data.changed': ChangeNotice[];
  /** Espace ouvert, fermé ou renommé. */
  'workspace.changed': WorkspaceInfo | null;
  /** Progression d'une ouverture qui met l'espace à jour (EC-25) ; `null` à la fin, réussie ou non. */
  'workspace.opening': WorkspaceOpening | null;
}
export type AppEventName = keyof AppEventMap;

/**
 * Options d'un appel direct, transportées **hors des paramètres**.
 * `batch` (audit du 2026-12-11, DATA-01, D-314) : numéro du lot atomique rendu par `batch.begin` ; l'appel écrit dans ce
 * lot, validé ou annulé en entier. Absent : appel ordinaire (il attend la fin d'un lot ouvert).
 */
export interface InvokeOptions {
  batch?: string;
}

export interface ProjectOsBridge {
  invoke(method: string, params?: unknown, options?: InvokeOptions): Promise<ApiResponse>;
  on<E extends AppEventName>(event: E, listener: (payload: AppEventMap[E]) => void): () => void;
  platform: string;
}

export const IPC_INVOKE_CHANNEL = 'pos:invoke';
export const IPC_EVENT_CHANNEL = 'pos:event';
