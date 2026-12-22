/**
 * État des modèles de carte (T5b, UC-16, UC-37) : lecture des modèles (`board.getTemplates`) et écritures (archiver, restaurer).
 * Copie reçue : aucun appel. Un modèle est un repère du projet (D-66) : rien d'ici n'est lu par un calcul du projet.
 */
import type { BoardTemplateRecord } from '../../../../core/contracts/api/boards';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';

export interface TemplatesState {
  /** Modèles du projet (actifs et archivés) ; `null` : pas lus (copie, chargement ou échec). */
  templates: BoardTemplateRecord[] | null;
  loading: boolean;
  failed: boolean;
  archive(template: Pick<BoardTemplateRecord, 'id' | 'typeKey'>): Promise<void>;
  restore(template: Pick<BoardTemplateRecord, 'id' | 'typeKey'>): Promise<void>;
}

export function useTemplatesState(projectId: string, skip: boolean): TemplatesState {
  const list = useQuery(
    async (): Promise<BoardTemplateRecord[] | null> => {
      if (skip) return null;
      return (await call('board.getTemplates', { projectId })).templates;
    },
    [projectId, skip],
    (notices) => notices.some((n) => n.projectId === projectId),
  );
  return {
    templates: skip ? null : (list.data ?? null),
    loading: !skip && list.loading && list.data === undefined,
    failed: !skip && list.error !== null,
    archive: async (t) => void (await call('board.archiveTemplate', { projectId, id: t.id, typeKey: t.typeKey })),
    restore: async (t) => void (await call('board.restoreTemplate', { projectId, id: t.id, typeKey: t.typeKey })),
  };
}
