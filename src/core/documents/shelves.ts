/** Classement des documents (D-591) : arbre des dossiers, chemins et tri. Sans effet, partagé par le service et l'écran. */
import type { DocumentFolder } from '../contracts/api/documents-folders';
import type { DocumentSummary } from '../contracts/api/documents';
import { pushTo } from '../domain/grouping';

export interface FolderNode extends DocumentFolder {
  depth: number;
  children: FolderNode[];
}

const collator = new Intl.Collator('fr', { numeric: true, sensitivity: 'base' });

/** Arbre trié par nom. Un dossier dont le parent manque, ou pris dans une boucle (deux postes), revient à la racine : rien n'est caché. */
export function folderTree(folders: readonly DocumentFolder[]): FolderNode[] {
  const byId = new Map(folders.map((f) => [f.id, f]));
  const parentOf = (f: DocumentFolder): string | null => {
    if (f.parentId === null || !byId.has(f.parentId)) return null;
    const seen = new Set([f.id]);
    for (let at = byId.get(f.parentId); at; at = at.parentId === null ? undefined : byId.get(at.parentId)) {
      // Boucle : son plus petit identifiant tient lieu de sommet, le même sur tous les postes.
      if (seen.has(at.id)) return at.id === f.id && [...seen].every((id) => f.id <= id) ? null : f.parentId;
      seen.add(at.id);
    }
    return f.parentId;
  };
  const under = new Map<string | null, DocumentFolder[]>();
  for (const f of folders) {
    const parent = parentOf(f);
    pushTo(under, parent, f);
  }
  const build = (parent: string | null, depth: number): FolderNode[] =>
    (under.get(parent) ?? []).sort((a, b) => collator.compare(a.name, b.name) || (a.id < b.id ? -1 : 1)).map((f) => ({ ...f, parentId: parent, depth, children: build(f.id, depth + 1) }));
  return build(null, 0);
}

/** Dossiers dans l'ordre de l'écran, chacun avec son chemin (« Marchés › Lot 2 »). */
export function folderPaths(tree: readonly FolderNode[], above = ''): { id: string; path: string; depth: number }[] {
  return tree.flatMap((f) => {
    const path = above ? `${above} › ${f.name}` : f.name;
    return [{ id: f.id, path, depth: f.depth }, ...folderPaths(f.children, path)];
  });
}

/** Le dossier et tous ceux qu'il contient. */
export const withInside = (node: FolderNode): string[] => [node.id, ...node.children.flatMap(withInside)];
export const findFolder = (tree: readonly FolderNode[], id: string): FolderNode | null => {
  for (const f of tree) {
    const found = f.id === id ? f : findFolder(f.children, id);
    if (found) return found;
  }
  return null;
};
/** Nombre de niveaux qu'occupe un dossier avec ceux qu'il contient. */
export const heightOf = (node: FolderNode): number => 1 + Math.max(0, ...node.children.map(heightOf));

export type DocumentSort = 'recent' | 'title' | 'ref' | 'state';
export const DOCUMENT_SORTS: readonly [DocumentSort, string][] = [['recent', 'Modifiés récemment'], ['title', 'Titre'], ['ref', 'Référence'], ['state', 'Statut']];

export function sortDocuments<T>(list: readonly T[], sort: DocumentSort, of: (x: T) => DocumentSummary): T[] {
  const recent = (a: DocumentSummary, b: DocumentSummary) => b.updatedAt.localeCompare(a.updatedAt);
  const by: Record<DocumentSort, (a: DocumentSummary, b: DocumentSummary) => number> = {
    recent,
    title: (a, b) => collator.compare(a.item.title, b.item.title) || recent(a, b),
    ref: (a, b) => collator.compare(a.item.ref, b.item.ref),
    state: (a, b) => collator.compare(a.stateLabel ?? '', b.stateLabel ?? '') || collator.compare(a.item.title, b.item.title),
  };
  return [...list].sort((a, b) => by[sort](of(a), of(b)));
}
