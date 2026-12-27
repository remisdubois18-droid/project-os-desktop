/** Choix des données montrées sous les formes reliées à une tâche (D-723) : un choix pour tout le schéma, gardé avec lui. */
import { DIAGRAM_SHOWN_DATA, type DiagramModel } from '../../../core/diagrams';
import { setShownData, type OpResult } from './model-ops';
import { SHOWN_DATA_LABELS } from './task-facts';

export function ShownDataPanel({ model, selectedId, readOnly, apply }: { model: DiagramModel; selectedId: string | null; readOnly: boolean; apply(op: OpResult): void }) {
  // Sans forme reliée, il n'y a rien à montrer : le panneau attend le premier lien.
  if (model.kind === 'orgchart' || (!model.show && !model.nodes.some((n) => n.itemId !== undefined))) return null;
  return (
    <section className="diagrams-panel" data-testid="diagram-shown-data">
      <fieldset className="diagrams-shown">
        <legend>Données des tâches sur le dessin</legend>
        {DIAGRAM_SHOWN_DATA.map((key) => (
          <label key={key}>
            <input type="checkbox" checked={model.show?.includes(key) ?? false} disabled={readOnly} onChange={(e) => apply(setShownData(model, key, e.target.checked, selectedId))} />{' '}
            {SHOWN_DATA_LABELS[key]}
          </label>
        ))}
      </fieldset>
      <p className="muted small">Elles suivent chaque tâche reliée. Les exports et les autres projets n’en reçoivent rien.</p>
    </section>
  );
}
