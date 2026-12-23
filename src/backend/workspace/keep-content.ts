/** Ranger un contenu dans le magasin chiffré, ou l'en retirer, avec le geste qui le cite (D-500). */
import { PosError } from '../../core/contracts/errors';
import { keptContentsOf, removeUnusedContent, type TakenContent } from './kept-contents';
import type { WorkspaceSession } from './session';
import { afterGesture } from './share-run';

/**
 * Range un contenu dans le magasin, dans la transaction qui le cite. Si elle est annulée, le contenu écrit pour elle est retiré ; un
 * contenu qui y était déjà n'est jamais touché.
 */
export function keepContent(s: WorkspaceSession, content: { sha256: string; size: number }, from: { bytes: Buffer } | { path: string }): void {
  if (keptContentsOf(s.db)!.put(content, from)) dropIfUnused(s, content.sha256);
}

/** Le geste fini, retire ce contenu si plus rien ne le cite. */
export function dropIfUnused(s: WorkspaceSession, sha256: string): void {
  afterGesture(s, () => {
    try {
      if (!s.isClosed) removeUnusedContent(s.db, sha256);
    } catch {
      /* il reste, sans que rien le cite : montré avec les autres fichiers de ce genre */
    }
  });
}

/** `cite` mène la transaction qui cite un contenu rangé avant elle (`KeptContents.take`). Refusée, il part, sauf s'il y était déjà. */
export function citeTaken<T>(s: WorkspaceSession, content: TakenContent, cite: () => T): T {
  try {
    // Le même contenu a pu être effacé entre-temps par un autre geste.
    if (!s.isClosed && !keptContentsOf(s.db)!.holds(content.sha256)) throw new PosError('CONFLICT', 'Le même fichier vient d’être effacé de l’application : rien n’est enregistré. Recommencez.');
    return cite();
  } finally {
    // Refusée ici, ou plus tard avec le lot qui la contient.
    if (content.added) dropIfUnused(s, content.sha256);
  }
}
