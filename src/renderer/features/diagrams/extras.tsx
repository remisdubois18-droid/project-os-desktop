/** Ce que les tranches ajoutent à l'éditeur des schémas (chantier SCHEMAS) : T2, export SVG ; T3, procédure et export .vsdx ; T2b, tâche depuis une branche (retirable). */
import type { EditorExtras } from './DiagramEditor';
import { ExportActions } from './ExportActions';
import { PeoplePanel, PersonFields } from './OrgChartControls';
import { LanesPanel, ProcedureNodeFields } from './ProcedureControls';
import { TaskFromBranch } from './TaskFromBranch';

// T3 : forme et couloir d'une étape, couloirs de la procédure. D-724 : fonction, responsable et personnes d'un organigramme. Chaque
// composant ne rend rien pour une autre sorte de schéma.
const nodeFields: NonNullable<EditorExtras['nodeFields']> = (p) => (
  <>
    <ProcedureNodeFields {...p} />
    <PersonFields {...p} />
  </>
);
const panels: NonNullable<EditorExtras['panels']> = (p) => (
  <>
    <LanesPanel {...p} />
    <PeoplePanel {...p} />
  </>
);

/** Éditeur d'un modèle (D-687) : ni export ni tâche, qui partent d'un document de projet. */
export const templateExtras: EditorExtras = { nodeFields, panels };

export const editorExtras: EditorExtras = {
  nodeFields,
  panels,
  exports: (p) => <ExportActions documentId={p.documentId} title={p.title} version={p.version} versionId={p.versionId} dirty={p.dirty} />,
  // T2b (retirable) : retirer cette ligne et son import retire l'action de l'écran.
  nodeActions: (p) => <TaskFromBranch {...p} />,
};
