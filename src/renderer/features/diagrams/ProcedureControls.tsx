/**
 * Champs propres à la procédure (chantier SCHEMAS, T3) : forme d'une étape (début, étape, décision, fin), couloir (acteur), et
 * panneau des couloirs. Rien n'est rendu pour une carte d'idées. Tout geste passe par une opération pure (`model-ops.ts`).
 */
import { useState } from 'react';
import { DIAGRAM_LIMITS, displayLabel, PROCEDURE_SHAPES, shapeOf, type DiagramModel, type DiagramShape } from '../../../core/diagrams';
import { Button, FormField } from '../../components/ui';
import { addLane, cleanLabel, removeLane, renameLane, setNodeLane, setNodeShape, SHAPE_LABELS, type OpResult } from './model-ops';

export function ProcedureNodeFields({ model, selectedId, readOnly, apply }: { model: DiagramModel; selectedId: string; readOnly: boolean; apply(op: OpResult): void }) {
  const node = model.nodes.find((n) => n.id === selectedId);
  if (model.kind !== 'procedure' || !node) return null;
  const lanes = model.lanes ?? [];
  return (
    <>
      <FormField label="Forme" htmlFor="diagrams-node-shape" hint="Les formes courantes des logigrammes : document, base de données, attente…">
        <select id="diagrams-node-shape" value={shapeOf(model, node)} disabled={readOnly} onChange={(e) => apply(setNodeShape(model, node.id, e.target.value as DiagramShape))}>
          {PROCEDURE_SHAPES.map((s) => (
            <option key={s} value={s}>
              {SHAPE_LABELS[s]}
            </option>
          ))}
        </select>
      </FormField>
      <FormField label="Couloir (acteur)" htmlFor="diagrams-node-lane">
        <select id="diagrams-node-lane" value={node.lane ?? ''} disabled={readOnly || lanes.length === 0} onChange={(e) => apply(setNodeLane(model, node.id, e.target.value === '' ? null : e.target.value))}>
          <option value="">{lanes.length === 0 ? 'Aucun couloir dans cette procédure' : 'Hors couloir'}</option>
          {lanes.map((l) => (
            <option key={l.id} value={l.id}>
              {displayLabel(l.label)}
            </option>
          ))}
        </select>
      </FormField>
    </>
  );
}

export function LanesPanel({ model, readOnly, apply }: { model: DiagramModel; readOnly: boolean; apply(op: OpResult): void }) {
  const [name, setName] = useState('');
  if (model.kind !== 'procedure') return null;
  const lanes = model.lanes ?? [];
  const add = () => {
    if (cleanLabel(name) === '') return;
    const op = addLane(model, name);
    apply(op);
    if (op.ok) setName('');
  };
  return (
    <section className="diagrams-panel" aria-labelledby="diagrams-lanes-title" data-testid="diagram-lanes">
      <h3 id="diagrams-lanes-title">Couloirs</h3>
      <p className="muted small">Un couloir réunit les étapes d’un même acteur. « Disposer automatiquement » range chaque couloir en bande.</p>
      {lanes.length === 0 ? (
        <p className="muted small">Aucun couloir.</p>
      ) : (
        <ul className="diagrams-links">
          {lanes.map((l) => (
            <li key={l.id} data-lane={l.id}>
              <span className="diagrams-row-inline">
                <input
                  key={l.label}
                  aria-label={`Nom du couloir ${displayLabel(l.label)}`}
                  defaultValue={l.label}
                  maxLength={DIAGRAM_LIMITS.labelChars}
                  readOnly={readOnly}
                  onBlur={(e) => {
                    if (cleanLabel(e.target.value) === l.label) return;
                    const op = renameLane(model, l.id, e.target.value);
                    // Nom refusé : la case reprend celui du couloir, la raison est dite au-dessus du dessin.
                    if (!op.ok) e.target.value = l.label;
                    apply(op);
                  }}
                />
                {!readOnly && (
                  <Button size="sm" onClick={() => apply(removeLane(model, l.id))} aria-label={`Retirer le couloir ${displayLabel(l.label)}`}>
                    Retirer
                  </Button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      {!readOnly && lanes.length < DIAGRAM_LIMITS.lanes && (
        <FormField label="Nouveau couloir" htmlFor="diagrams-lane-new">
          <span className="diagrams-row-inline">
            <input
              id="diagrams-lane-new"
              value={name}
              maxLength={DIAGRAM_LIMITS.labelChars}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  add();
                }
              }}
            />
            <Button size="sm" onClick={add} disabled={cleanLabel(name) === ''} data-testid="diagram-lane-add">
              Ajouter
            </Button>
          </span>
        </FormField>
      )}
    </section>
  );
}
