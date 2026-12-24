/**
 * Notes d'un tableau blanc changées en éléments du projet (D-592), sans React. Une note libre et non vide donne un élément du type
 * choisi ; la note porte ensuite son lien, et le tableau blanc est enregistré. L'écran exécute la suite dans un seul lot
 * (`runAtomically`) : tout est écrit, ou rien.
 */
import type { WhiteboardModel } from '../../../core/diagrams';
import type { BranchCall } from './task-from-branch-run';
import { setNoteItem } from './whiteboard-ops';

/** Titre d'un élément : bornes de `items.create`. */
const TITLE_MAX = 500;

/** Notes qui peuvent devenir un élément : libres et non vides, dans l'ordre du modèle. */
export const freeNotes = (model: WhiteboardModel, ids: readonly string[]) => model.nodes.filter((n) => ids.includes(n.id) && n.shape === 'note' && n.itemId === undefined && n.label.trim() !== '');

/** Première ligne pour titre ; une note de plusieurs lignes tient en un titre, ses lignes séparées par un tiret. */
export const noteTitle = (label: string) => Array.from(label.split('\n').map((l) => l.trim()).filter((l) => l !== '').join(' – ')).slice(0, TITLE_MAX).join('');

export interface TasksFromNotesResult {
  refs: string[];
  model: WhiteboardModel;
  version: number;
  versionId: string;
}

/** Lève au premier échec : le lot de l'écran annule alors tout. */
export async function runTasksFromNotes(call: BranchCall, p: { projectId: string; documentId: string; baseVersion: number; baseVersionId: string; model: WhiteboardModel; ids: readonly string[]; typeKey: string }): Promise<TasksFromNotesResult> {
  let model = p.model;
  const refs: string[] = [];
  for (const note of freeNotes(p.model, p.ids)) {
    const item = (await call('items.create', { projectId: p.projectId, typeKey: p.typeKey, title: noteTitle(note.label) })) as { id: string; ref: string };
    const linked = setNoteItem(model, note.id, item.id);
    if (!linked.ok) throw new Error(linked.message);
    model = linked.model;
    refs.push(item.ref);
  }
  if (refs.length === 0) throw new Error('Aucune note libre dans ce qui est choisi.');
  const detail = (await call('documents.saveDiagramVersion', { documentId: p.documentId, baseVersion: p.baseVersion, baseVersionId: p.baseVersionId, content: model })) as { versions: { version: number; id: string }[] };
  const { version, id: versionId } = detail.versions[detail.versions.length - 1]!;
  return { refs, model, version, versionId };
}
