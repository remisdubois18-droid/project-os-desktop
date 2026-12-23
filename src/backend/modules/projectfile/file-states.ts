/**
 * Fichiers d'un projet : sont-ils à leur place ? Existence et taille seulement. Un dossier partagé est relevé en une fois par le programme à
 * part (D-490) ; s'il ne répond pas, ou s'il est absent, ses fichiers ne sont pas « manquants » : on ne peut pas le dire.
 */
import { stat } from 'node:fs/promises';
import { relative, sep } from 'node:path';
import type { ProjectFileInventoryEntry } from '../../../core/contracts/project-file';
import { sharedFolders } from '../../shared/folders';
import { kindOf, type Level } from '../../shared/inspect';
import { SHARED_FOLDER_RULES } from '../../shared/rules';
import type { ShareRoot } from '../../shared/view';
import { shareRootOf } from '../../workspace/share-run';
import type { WorkspaceSession } from '../../workspace/session';

type FileState = ProjectFileInventoryEntry['presentAtOrigin'];
export interface ExpectedFile {
  /** `null` : le contenu est gardé par l'application, il est donc là. */
  path: string | null;
  size: number;
}

const ABSENT = new Set(['ENOENT', 'ENOTDIR']);

function stateOf(level: Level | undefined, size: number): FileState {
  if (level === undefined) return 'unreachable';
  if ('code' in level) return ABSENT.has(level.code) ? 'missing' : 'unreachable';
  return kindOf(level.stat) === 'file' && Number(level.stat.size) === size ? 'found' : 'size-differs';
}

async function onStation({ path, size }: ExpectedFile): Promise<FileState> {
  if (path === null) return 'found';
  try {
    const st = await stat(path);
    return st.isFile() && st.size === size ? 'found' : 'size-differs';
  } catch (e) {
    return ABSENT.has((e as NodeJS.ErrnoException).code ?? '') ? 'missing' : 'unreachable';
  }
}

async function levelsOf(share: ShareRoot, names: readonly string[]): Promise<Record<string, Level>> {
  if (share.dead !== null) return {};
  const answer = await sharedFolders.run(share.location, share.root, 'lookAtLevels', { root: share.root, names }, { silenceMs: SHARED_FOLDER_RULES.probeMs });
  return 'silent' in answer || 'code' in answer.value['']! ? {} : answer.value;
}

/** État de chaque fichier, dans l'ordre donné. */
export async function fileStatesOf(session: WorkspaceSession, files: readonly ExpectedFile[]): Promise<FileState[]> {
  const nameIn = (share: ShareRoot, path: string) => relative(share.root, path).split(sep).join('/');
  const placed = files.map((file) => ({ file, path: file.path ?? '', share: file.path === null ? null : shareRootOf(session, file.path) }));
  const shares = new Map(placed.flatMap(({ share }) => (share === null ? [] : [[share.root, share] as const])));
  const levels = new Map<string, Record<string, Level>>();
  await Promise.all(
    [...shares].map(async ([root, share]) => {
      levels.set(root, await levelsOf(share, placed.flatMap((p) => (p.share?.root === root ? [nameIn(share, p.path)] : []))));
    }),
  );
  const states: FileState[] = [];
  for (const { file, path, share } of placed) states.push(share === null ? await onStation(file) : stateOf(levels.get(share.root)![nameIn(share, path)], file.size));
  return states;
}
