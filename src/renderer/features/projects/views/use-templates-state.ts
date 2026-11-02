/**
 * État des modèles de carte (T5b, UC-16, UC-37) : droits lus **sans trace** (`permissionFor`, jamais un appel pour voir : un refus serait
 * inscrit au Journal d'un compte limité), lecture des modèles (`board.getTemplates`, lecture entière du projet exigée) et écritures
 * (archiver, restaurer). Un compte à lecture partielle ne lit ni le nom ni le nombre des modèles : aucun appel, aucune mention. Copie
 * reçue : aucun appel. Un modèle est un repère du projet (D-66) : rien d'ici n'est lu par un calcul du projet.
 */
import type { BoardTemplateRecord } from '../../../../core/contracts/api/boards';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { permissionFor } from '../../../components/permissions';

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

const NONE: TemplateRights = { ready: false, read: false, save: false, manage: false, create: false, place: false, readLabels: false, attachLabels: false, addEntries: false };

/** Droits des modèles, lus sans trace ; relus quand les comptes ou les droits changent. Rien n'est lu quand `skip` est vrai (copie reçue). */
export function useTemplateRights(projectId: string, skip: boolean): TemplateRights {
  const q = useQuery(
    async (): Promise<TemplateRights> => {
      if (skip) return { ...NONE, ready: true };
      const methods = ['board.getTemplates', 'board.saveTemplate', 'board.archiveTemplate', 'board.restoreTemplate', 'items.create', 'board.placeCard', 'label.get', 'label.attach', 'checklist.add'] as const;
      const [read, save, archive, restore, create, place, readLabels, attachLabels, addEntries] = await Promise.all(methods.map((m) => permissionFor(m, projectId)));
      const yes = (p: string | undefined): boolean => p === 'yes';
      return { ready: true, read: yes(read), save: yes(save), manage: yes(archive) && yes(restore), create: yes(create), place: yes(place), readLabels: yes(readLabels), attachLabels: yes(attachLabels), addEntries: yes(addEntries) };
    },
    [projectId, skip],
    (notices) => notices.some((n) => n.entityKind.startsWith('access')),
  );
  return q.data ?? NONE;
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
