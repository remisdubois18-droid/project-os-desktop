/**
 * Où vit le schéma ouvert dans l'éditeur (D-687) : un document du projet, ou un modèle du Studio. L'éditeur est le même ; seuls changent la
 * lecture, l'enregistrement et les mots. Un modèle n'a pas de versions : sa révision en tient lieu, pour ne pas écraser un changement plus récent.
 */
import type { DraftKind } from '../../../core/contracts/api/ui';
import { WHITEBOARD_KIND, type AnyDiagramModel } from '../../../core/diagrams';
import { call } from '../../api/client';
import { askConfirm } from '../../components/confirm-dialog';
import { confirmOlderDraft, type DraftCopy } from '../../components/draft-copy';
import type { ProjectContext } from '../types';
import { openLatestValid, type OpenCall, type OpenedDiagram } from './open-latest-valid';

export interface SavedDiagram {
  title: string;
  version: number;
  versionId: string;
}

export interface DiagramPlace {
  draftKind: DraftKind;
  isTemplate: boolean;
  open(id: string): Promise<OpenedDiagram & { mayWrite: boolean }>;
  save(id: string, base: { baseVersion: number; baseVersionId: string }, content: AnyDiagramModel): Promise<SavedDiagram>;
  /** Phrase dite après un enregistrement. */
  saved(version: number, content: AnyDiagramModel): string;
  confirmDraft(kept: DraftCopy, latest: number): Promise<boolean>;
}

const PROJECT_DOCUMENT: DiagramPlace = {
  draftKind: 'document',
  isTemplate: false,
  open: async (id) => ({ ...(await openLatestValid(call as unknown as OpenCall, id)), mayWrite: true }),
  save: async (documentId, base, content) => {
    const detail = await call('documents.saveDiagramVersion', { documentId, ...base, content });
    const { version, id } = detail.versions[detail.versions.length - 1]!;
    return { title: detail.item.title, version, versionId: id };
  },
  saved: (version, content) => `Version ${version} du ${content.kind === WHITEBOARD_KIND ? 'tableau blanc' : 'schéma'} enregistrée`,
  confirmDraft: confirmOlderDraft,
};

const STUDIO_TEMPLATE: DiagramPlace = {
  draftKind: 'diagram',
  isTemplate: true,
  open: async (id) => {
    const t = await call('documents.readDiagramTemplate', { id });
    return { read: { documentId: id, versionId: '', version: t.rev, latestVersion: t.rev, latestVersionId: '', title: t.title, content: t.content, outline: t.outline }, skipped: [], newerFormat: null, mayWrite: !t.archived };
  },
  save: async (id, base, content) => {
    const t = await call('documents.updateDiagramTemplate', { id, content, rev: base.baseVersion });
    return { title: t.title, version: t.rev, versionId: '' };
  },
  saved: () => 'Modèle enregistré',
  confirmDraft: async (kept, latest) =>
    kept.baseVersion >= latest ||
    askConfirm({
      title: 'Reprendre ce brouillon ?',
      message: 'Le modèle a changé depuis. Une fois enregistré, votre brouillon le remplacera, sans ces changements.',
      confirmLabel: 'Reprendre mon brouillon',
      cancelLabel: 'Garder l’écran actuel',
      danger: false,
    }),
};

/** Sans projet, l'éditeur est ouvert depuis le Studio. */
export const placeOf = (ctx: ProjectContext | null): DiagramPlace => (ctx ? PROJECT_DOCUMENT : STUDIO_TEMPLATE);
