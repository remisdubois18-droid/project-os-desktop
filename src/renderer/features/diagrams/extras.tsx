/** Ce que les tranches ajoutent à l'éditeur des schémas (chantier SCHEMAS) : T2, export SVG ; T3, procédure et export .vsdx ; T2b, tâche depuis une branche (retirable). */
import type { EditorExtras } from './DiagramEditor';
import { ExportActions } from './ExportActions';
import { LanesPanel, ProcedureNodeFields } from './ProcedureControls';
import { TaskFromBranch } from './TaskFromBranch';

/** Éditeur d'un modèle (D-687) : ni export ni tâche, qui partent d'un document de projet. */
export const templateExtras: EditorExtras = { nodeFields: (p) => <ProcedureNodeFields {...p} />, panels: (p) => <LanesPanel {...p} /> };

export const editorExtras: EditorExtras = {
  // T3 : forme et couloir d'une étape, couloirs de la procédure (rien n'est rendu pour une carte d'idées).
  nodeFields: (p) => <ProcedureNodeFields {...p} />,
  panels: (p) => <LanesPanel {...p} />,
  exports: (p) => <ExportActions documentId={p.documentId} title={p.title} version={p.version} versionId={p.versionId} dirty={p.dirty} />,
  // T2b (retirable) : retirer cette ligne et son import retire l'action de l'écran.
  nodeActions: (p) => <TaskFromBranch {...p} />,
};
