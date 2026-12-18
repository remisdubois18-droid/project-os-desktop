/**
 * État des modèles de carte (T5b, UC-16, UC-37) : droits (tous accordés en V1, D-428), lecture des modèles
 * (`board.getTemplates`) et écritures (archiver, restaurer). Copie reçue : aucun appel. Un modèle est un repère du projet (D-66) : rien d'ici n'est lu par un calcul du projet.
 */
import type { BoardTemplateRecord } from '../../../../core/contracts/api/boards';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';

export interface TemplateRights {
  ready: boolean;
  /** Lire les modèles (`board.getTemplates`) : lecture entière du projet. */
  read: boolean;
  /** Enregistrer un modèle : droit de créer une carte (acquis, jamais « selon l'élément »). */
  save: boolean;
  /** Archiver et restaurer. */
  manage: boolean;
  /** Créer une carte (`items.create`). */
  create: boolean;
  /** Ranger une carte dans une colonne autre que la première. */
  place: boolean;
  /** Lire les étiquettes, en poser, ajouter des cases : pour créer une carte depuis un modèle. */
  readLabels: boolean;
  attachLabels: boolean;
  addEntries: boolean;
}

const ALL: TemplateRights = { ready: true, read: true, save: true, manage: true, create: true, place: true, readLabels: true, attachLabels: true, addEntries: true };
const NONE: TemplateRights = { ready: false, read: false, save: false, manage: false, create: false, place: false, readLabels: false, attachLabels: false, addEntries: false };

/** Droits des modèles : tous accordés (V1 sans comptes ni droits, D-428), aucun quand `skip` est vrai (copie reçue). */
export function useTemplateRights(_projectId: string, skip: boolean): TemplateRights {
  return skip ? { ...NONE, ready: true } : ALL;
}

export interface TemplatesState {
  rights: TemplateRights;
  /** Modèles du projet (actifs et archivés) ; `null` : pas lus (droit absent, chargement ou échec). */
  templates: BoardTemplateRecord[] | null;
  loading: boolean;
  failed: boolean;
  archive(template: Pick<BoardTemplateRecord, 'id' | 'typeKey'>): Promise<void>;
  restore(template: Pick<BoardTemplateRecord, 'id' | 'typeKey'>): Promise<void>;
}

export function useTemplatesState(projectId: string, skip: boolean): TemplatesState {
  const rights = useTemplateRights(projectId, skip);
  const wanted = !skip && rights.read;
  const list = useQuery(
    async (): Promise<BoardTemplateRecord[] | null> => {
      if (!wanted) return null;
      return (await call('board.getTemplates', { projectId })).templates;
    },
    [projectId, wanted],
    (notices) => notices.some((n) => n.projectId === projectId),
  );
  return {
    rights,
    templates: wanted ? (list.data ?? null) : null,
    loading: !rights.ready || (wanted && list.loading && list.data === undefined),
    failed: wanted && list.error !== null,
    archive: async (t) => void (await call('board.archiveTemplate', { projectId, id: t.id, typeKey: t.typeKey })),
    restore: async (t) => void (await call('board.restoreTemplate', { projectId, id: t.id, typeKey: t.typeKey })),
  };
}
