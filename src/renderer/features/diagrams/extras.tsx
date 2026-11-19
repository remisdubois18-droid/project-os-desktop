/** Ce que les tranches ajoutent à l'éditeur des schémas (chantier SCHEMAS) : T2, export SVG. */
import type { EditorExtras } from './DiagramEditor';
import { ExportActions } from './ExportActions';

export const editorExtras: EditorExtras = {
  exports: (p) => <ExportActions documentId={p.documentId} title={p.title} version={p.version} dirty={p.dirty} />,
};
