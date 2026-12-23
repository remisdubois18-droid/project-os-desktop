/**
 * Retrouve, dans le dossier d'un projet, le fichier de chaque document et de chaque pièce jointe. Le nom d'un fichier du dossier ne voyage
 * pas avec le projet : il se déduit du nom voulu, à un « (2) » près, sinon du contenu. Dans le doute, rien n'est rattaché : le fichier est
 * dit manquant, et la personne le montre avec « Retrouver le fichier… ». Aucune écriture.
 */
import { extname, join } from 'node:path';
import { PROJECT_FOLDER_DIRS } from '../../../core/contracts/project-folder';
import type { GestureArgs, GestureName, GestureResult } from '../../shared/gestures';
import type { ProjectFilesDir } from '../../workspace/project-folders';
import { freeName, nameKey } from './names';
import type { TrackedFile } from './tracked';

export interface BoundFile {
  rel: string;
  dir: ProjectFilesDir;
  /** Nom dans le sous-dossier ; celui d'un fichier manquant n'est celui d'aucun autre. */
  name: string;
  found: boolean;
  label: string;
}

type Ask = <N extends GestureName>(name: N, args: GestureArgs<N>) => Promise<GestureResult<N>>;

/** Fichiers sans aucun nom connu dont le contenu est cherché dans le dossier : chaque recherche lit des fichiers entiers. */
const SEARCHES_MAX = 50;

/** « nom.docx », « nom (2).docx »… */
function isVariant(name: string, wanted: string): boolean {
  const ext = extname(wanted);
  const [key, base, end] = [nameKey(name), nameKey(wanted.slice(0, wanted.length - ext.length)), nameKey(ext)];
  return key === base + end || (key.startsWith(`${base} (`) && key.endsWith(`)${end}`) && /^\d+$/.test(key.slice(base.length + 2, key.length - end.length - 1)));
}

export async function bindFiles(ask: Ask, folder: string, files: readonly TrackedFile[], known: ReadonlyMap<string, string>): Promise<BoundFile[]> {
  const out: BoundFile[] = [];
  for (const dir of ['documents', 'attachments'] as const) {
    const mine = files.filter((f) => f.dir === dir);
    if (mine.length === 0) continue;
    const root = join(folder, PROJECT_FOLDER_DIRS[dir]);
    const present = new Map(((await ask('names', { dir: root })) ?? []).map((n) => [nameKey(n), n]));
    const free = new Map(present);
    const names = new Map<string, string>();
    const take = (f: TrackedFile, name: string) => {
      names.set(f.rel, name);
      free.delete(nameKey(name));
    };
    const byContent = async (f: TrackedFile, among: readonly string[]) => {
      const { sha256 } = f.versions.at(-1)!;
      const name = among.length === 0 ? null : await ask('sameContent', { root, among, sha256 });
      if (name !== null) take(f, name);
    };

    // Déjà connu de cet Espace de travail, y compris dans un sous-dossier.
    for (const f of mine) {
      const name = known.get(f.rel);
      if (name === undefined) continue;
      if (free.has(nameKey(name))) take(f, free.get(nameKey(name))!);
      else if (name.includes('/') && (await ask('present', { root, name }))) take(f, name);
    }
    const left = () => mine.filter((f) => !names.has(f.rel));
    const groups = new Map<string, TrackedFile[]>();
    for (const f of left()) groups.set(nameKey(f.wanted), [...(groups.get(nameKey(f.wanted)) ?? []), f]);
    for (const group of groups.values()) {
      const variants = () => [...free.values()].filter((n) => isVariant(n, group[0]!.wanted));
      // Un seul document de ce nom, un seul fichier : c'est lui, même s'il a été modifié depuis.
      if (group.length > 1 || variants().length > 1) for (const f of group) await byContent(f, variants());
      const [last, ...more] = group.filter((f) => !names.has(f.rel));
      const [only, ...others] = variants();
      if (last !== undefined && more.length === 0 && only !== undefined && others.length === 0) take(last, only);
    }
    // Renommé dans l'Explorateur, ou document dont le titre a changé.
    for (const f of left().filter((l) => !l.dormant).slice(0, SEARCHES_MAX)) {
      const start = nameKey(f.wanted.split(' ')[0]!);
      const among = [...free.values()].filter((n) => extname(n).toLowerCase() === extname(f.wanted).toLowerCase());
      await byContent(f, among.sort((a, b) => Number(nameKey(b).startsWith(start)) - Number(nameKey(a).startsWith(start))));
    }
    const taken = new Set([...present.keys(), ...[...names.values()].map(nameKey)]);
    for (const f of mine) {
      const found = names.get(f.rel);
      const before = known.get(f.rel);
      const name = found ?? (before !== undefined && !taken.has(nameKey(before)) ? before : freeName(f.wanted, taken));
      taken.add(nameKey(name));
      out.push({ rel: f.rel, dir, name, found: found !== undefined, label: f.label });
    }
  }
  return out;
}
