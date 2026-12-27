/**
 * Automatismes proposés par une méthode (D-634), dans l'onglet « Statuts » du Studio : même fenêtre que dans un projet, sans personne nommée.
 * Rien n'agit depuis une méthode : chaque projet choisit de les ajouter.
 */
import { useId, useRef, useState } from 'react';
import { flowProblem, flowRecipes } from '../../../core/domain/flows';
import { flowText, METHOD_FLOWS_MAX, methodFlows, withMethodFlows, type MethodFlow } from '../../../core/domain/method-flows';
import { uniqueKey } from '../../../core/studio/editing';
import { Sign } from '../../components/icons';
import { Button } from '../../components/ui';
import type { StudioDraftContext } from '../types';
import { newSpec, shapeOf } from './flow-draft';
import { FlowEditor, type FlowDraft } from './FlowEditor';
import './flows.css';
import './flows-method.css';

const NEEDS_NAME = 'Donnez un nom à cet automatisme : c’est lui qu’on lit dans chaque projet.';

export function MethodFlowsEditor({ draft: def, apply }: StudioDraftContext) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const [editing, setEditing] = useState<{ flow?: MethodFlow; start: FlowDraft } | null>(null);
  const flows = methodFlows(def);
  const known = new Set(flows.map((f) => shapeOf(f.spec)));
  const recipes = flowRecipes(def).filter((r) => !known.has(shapeOf(r.spec)));
  const firstType = def.objectTypes.find((t) => t.traits.includes('action')) ?? def.objectTypes[0];
  const full = flows.length >= METHOD_FLOWS_MAX;
  const save = async (d: FlowDraft): Promise<string | null> => {
    if (!d.name) return NEEDS_NAME;
    const at = editing?.flow;
    apply(withMethodFlows(def, at ? flows.map((f) => (f.key === at.key ? { ...f, ...d } : f)) : [...flows, { key: uniqueKey(d.name, flows.map((f) => f.key)), ...d }]));
    return null;
  };
  return (
    <>
      <div className="flows-method" ref={box} data-testid="method-flows">
        <p className="muted">Un projet qui suit cette méthode les trouve dans « Automatismes », prêts à ajouter. Ici, ils n’agissent pas.</p>
        {flows.length > 0 && (
          <ul className="flows-list">
            {flows.map((f, i) => {
              const problem = flowProblem(f.spec, def);
              return (
                <li key={f.key} className="flow-row" id={`studio-modules-flows-items-${i}`} data-flow={f.key}>
                  <div className="flow-body">
                    <strong>{f.name}</strong>
                    <p className="flow-sentence">{flowText(f.spec, def)}</p>
                    {problem && (
                      <p className="flow-problem">
                        <Sign kind="warning" /> {problem}
                      </p>
                    )}
                  </div>
                  <div className="flow-gestures">
                    <Button size="sm" aria-label={`Modifier : ${f.name}`} onClick={() => setEditing({ flow: f, start: { name: f.name, spec: f.spec } })}>
                      Modifier
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Retirer : ${f.name}`}
                      onClick={() => {
                        apply(withMethodFlows(def, flows.filter((x) => x.key !== f.key)));
                        // Sa ligne disparaît avec son bouton : le focus va au bouton d'ajout.
                        box.current?.querySelector<HTMLElement>('[data-method-flow-new]')?.focus();
                      }}
                    >
                      Retirer
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {firstType ? (
          <Button data-method-flow-new="" aria-disabled={full} onClick={() => !full && setEditing({ start: { name: '', spec: newSpec(firstType.key) } })}>
            Ajouter un automatisme proposé
          </Button>
        ) : (
          <p className="muted">Ajoutez d’abord un type d’élément.</p>
        )}
        {full && <p className="muted small">Une méthode propose {METHOD_FLOWS_MAX} automatismes au plus.</p>}
        {!full && recipes.length > 0 && (
          <section aria-labelledby={`${id}-recipes`}>
            <h4 id={`${id}-recipes`}>Modèles prêts</h4>
            <ul className="flows-recipes">
              {recipes.map((r) => (
                <li key={r.key}>
                  <button type="button" className="flow-recipe" onClick={() => setEditing({ start: { name: r.label, spec: r.spec } })}>
                    {r.label}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
      {editing && <FlowEditor def={def} start={editing.start} isNew={!editing.flow} forMethod onSave={save} onClose={() => setEditing(null)} />}
    </>
  );
}
