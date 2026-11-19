/** Ce que les tranches ajoutent à l'éditeur des schémas (chantier SCHEMAS) : T2, export SVG ; T2b, tâche depuis une branche (retirable). */
import type { EditorExtras } from './DiagramEditor';
import { ExportActions } from './ExportActions';
import { TaskFromBranch } from './TaskFromBranch';

export const editorExtras: EditorExtras = {
  exports: (p) => <ExportActions documentId={p.documentId} title={p.title} version={p.version} dirty={p.dirty} />,
  // T2b (retirable) : retirer cette ligne et son import retire l'action de l'écran.
  nodeActions: (p) => <TaskFromBranch {...p} />,
};
