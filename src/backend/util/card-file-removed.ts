/**
 * Pièce jointe retirée de sa carte : ce que les autres modules enlèvent avec elle, dans la même transaction. Un module s'y inscrit à
 * l'ouverture de la session (`onSessionOpen`) et n'écrit que dans ses propres tables.
 */
import type { WorkspaceSession } from '../workspace/session';

export const cardFileFollowers = (session: WorkspaceSession): Map<string, (fileId: string, itemId: string) => void> => session.service('cardfiles.followers', () => new Map<string, (fileId: string, itemId: string) => void>());
