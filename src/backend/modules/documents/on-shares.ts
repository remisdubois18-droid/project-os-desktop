/**
 * Service des documents tel que les appels de l'écran s'en servent (D-490) : chaque méthode est menée par `onShares`, et peut donc se faire
 * attendre quand des documents sont sur un dossier partagé. Sans dossier partagé, c'est le service lui-même.
 */
import { sharedFolders } from '../../shared/folders';
import { PROTECTED_ZONE_MIN, readZoneId, writeZoneMark, zoneMarkIo } from '../../util/zone-mark';
import { projectFoldersOf } from '../../workspace/project-folders';
import { onShares, shareRootOf, shareRootsOf } from '../../workspace/share-run';
import type { WorkspaceSession } from '../../workspace/session';
import { openingZone } from './origin-mark';
import { refuseInflatedPresentation } from './pptx-outbound';
import { DocumentService } from './service';

/** Méthodes qui se font déjà attendre : elles mènent elles-mêmes leurs gestes par `onShares`. */
const OWN_STEPS = ['importTemplate', 'importTemplateVersion', 'addFromLibrary', 'copyTemplate', 'exportTemplateFile', 'withChosenSourceCopy'] as const;
type OwnSteps = (typeof OWN_STEPS)[number];
type Awaitable<F> = F extends (...args: infer A) => infer R ? (...args: A) => R | Promise<Awaited<R>> : F;
/** Une méthode dont le résultat n'est pas attendu est une erreur : son refus passerait inaperçu. */
export type Documents = Pick<DocumentService, OwnSteps> & { [K in Exclude<keyof DocumentService, OwnSteps>]: Awaitable<DocumentService[K]> };

/** Résultats qui désignent un fichier à lire ensuite : il est apporté sur le poste, sous son nom. */
const READ_NEXT: ReadonlySet<string> = new Set(['versionFile', 'originalFile', 'nativeExport']);
const bring = <T>(value: T, local: (path: string) => string): T => {
  const { path } = value as { path?: unknown };
  return typeof path === 'string' ? { ...value, path: local(path) } : value;
};

export function documentsOnShares(s: WorkspaceSession): Documents {
  const service = s.service('documents', () => new DocumentService(s));
  if (shareRootsOf(s).length === 0) return service;
  return new Proxy(service, {
    get(target, name) {
      const member: unknown = Reflect.get(target, name, target);
      if (typeof member !== 'function') return member;
      const call = member as (...args: unknown[]) => unknown;
      if ((OWN_STEPS as readonly unknown[]).includes(name)) return call.bind(target);
      return (...args: unknown[]) => onShares(s, () => call.apply(target, args), READ_NEXT.has(String(name)) ? bring : undefined);
    },
  }) as Documents;
}

/** Dossier d'un projet tenu à plusieurs (D-538) : voir `followCopy`. Un document qui ne se lit pas n'arrête pas les autres. */
export async function followCopies(s: WorkspaceSession, projectId: string, refresh: boolean): Promise<void> {
  const documents = documentsOnShares(s);
  for (const id of await documents.lateCopies(projectId)) {
    if (s.isClosed || s.lockLost) return;
    while (!s.isClosed && s.inBatch) await new Promise((done) => setTimeout(done, 100));
    await Promise.resolve(documents.followCopy(id, refresh)).catch(() => undefined);
  }
}

/** Dossier choisi de nouveau après l'arrêt du partage : voir `rebindCopy`. */
export async function rebindCopies(s: WorkspaceSession, projectId: string): Promise<void> {
  // Le dossier vient de changer : sans ce contrôle, rien n'y serait lu.
  await projectFoldersOf(s.db)?.ready(projectId);
  const documents = documentsOnShares(s);
  for (const id of await documents.folderCopies(projectId)) {
    if (s.isClosed || s.lockLost) return;
    await Promise.resolve(documents.rebindCopy(id)).catch(() => undefined);
  }
}

/** Pose la marque sur le fichier à ouvrir quand la zone retenue la demande (Windows seulement). Rend vrai si posée. */
export async function markForOpening(s: WorkspaceSession, documentId: string, path: string): Promise<boolean> {
  const zone = openingZone(s.db, documentId);
  return zone >= PROTECTED_ZONE_MIN && (await markFile(s, path, zone));
}

/**
 * Fichier choisi, examiné avant tout import. ATQ-01 : une présentation piégée (contenu déclaré démesuré) est refusée, rien n'est
 * décompressé. SEC-N17, ATQ-02 : la zone de Windows est relevée sur lui, jamais sur une copie ni sur le fichier converti.
 */
export async function examineChosen(s: WorkspaceSession, path: string): Promise<{ sourceZone: number | null }> {
  await onShares(s, () => refuseInflatedPresentation(path));
  const share = shareRootOf(s, path);
  if (share === null || zoneMarkIo.platform !== 'win32') return { sourceZone: readZoneId(path) };
  return { sourceZone: await sharedFolders.ask(share.location, share.root, 'readOrigin', { path }) };
}

/**
 * Sur un dossier partagé, la marque est posée par le programme à part. Elle ne passe pas par une vue : c'est un flux du fichier, pas un
 * fichier à publier.
 */
export async function markFile(s: WorkspaceSession, path: string, zone: number): Promise<boolean> {
  const share = shareRootOf(s, path);
  if (share === null) return writeZoneMark(path, zone);
  if (share.dead !== null || zoneMarkIo.platform !== 'win32') return false;
  return sharedFolders.ask(share.location, share.root, 'markOrigin', { path, zone }).catch(() => false);
}
