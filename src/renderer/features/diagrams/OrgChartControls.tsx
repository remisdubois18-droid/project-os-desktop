/** Champs propres à l'organigramme (D-724) : responsable de la personne choisie, et ajout depuis la liste des personnes. */
import { useState } from 'react';
import { displayLabel, samePerson, type DiagramModel } from '../../../core/diagrams';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { PROFILE_SUFFIX } from '../../components/profile-text';
import { Button, FormField } from '../../components/ui';
import { addPerson, setNodeParent, type OpResult } from './model-ops';
import { pushTo } from '../../../core/domain/grouping';

/** Une personne et toute son équipe : elles ne peuvent pas devenir son responsable. */
function teamOf(model: DiagramModel, id: string): ReadonlySet<string> {
  const under = new Map<string, string[]>();
  for (const n of model.nodes) if (n.parent !== undefined) pushTo(under, n.parent, n.id);
  const out = new Set([id]);
  for (const at of out) for (const child of under.get(at) ?? []) out.add(child);
  return out;
}

export function PersonFields({ model, selectedId, readOnly, apply }: { model: DiagramModel; selectedId: string; readOnly: boolean; apply(op: OpResult): void }) {
  const node = model.nodes.find((n) => n.id === selectedId);
  if (model.kind !== 'orgchart' || !node) return null;
  const team = teamOf(model, node.id);
  return (
    <FormField label="Responsable" htmlFor="diagrams-node-parent">
      <select id="diagrams-node-parent" value={node.parent ?? ''} disabled={readOnly} onChange={(e) => apply(setNodeParent(model, node.id, e.target.value === '' ? null : e.target.value))}>
        <option value="">Aucun (en haut)</option>
        {model.nodes
          .filter((n) => !team.has(n.id))
          .map((n) => (
            <option key={n.id} value={n.id}>
              {displayLabel(n.label)}
            </option>
          ))}
      </select>
    </FormField>
  );
}

export function PeoplePanel(p: { model: DiagramModel; selectedId: string | null; readOnly: boolean; apply(op: OpResult): void }) {
  return p.model.kind === 'orgchart' && !p.readOnly ? <AddFromList {...p} /> : null;
}

function AddFromList({ model, selectedId, apply }: { model: DiagramModel; selectedId: string | null; apply(op: OpResult): void }) {
  const people = useQuery(() => call('people.list', undefined), []).data?.people ?? [];
  const [chosen, setChosen] = useState('');
  const left = people.filter((p) => !model.nodes.some((n) => samePerson(n.label, p.name)));
  const boss = model.nodes.find((n) => n.id === selectedId) ?? model.nodes.find((n) => n.parent === undefined);
  const name = left.some((p) => p.name === chosen) ? chosen : '';
  return (
    <section className="diagrams-panel" aria-labelledby="diagrams-people-title" data-testid="diagram-people">
      <h3 id="diagrams-people-title">Liste des personnes</h3>
      {left.length === 0 ? (
        <p className="muted small">{people.length === 0 ? 'La liste des personnes est vide.' : 'Toutes les personnes de la liste sont dans l’organigramme.'}</p>
      ) : (
        <FormField label="Ajouter une personne" htmlFor="diagrams-people-add" hint={boss ? `Elle sera placée sous « ${displayLabel(boss.label)} ».` : undefined}>
          <span className="diagrams-row-inline">
            <select id="diagrams-people-add" value={name} onChange={(e) => setChosen(e.target.value)}>
              <option value="">Choisir…</option>
              {left.map((p) => (
                <option key={p.id} value={p.name}>
                  {p.profile ? `${p.name} ${PROFILE_SUFFIX}` : p.name}
                </option>
              ))}
            </select>
            <Button size="sm" disabled={name === ''} onClick={() => apply(addPerson(model, selectedId, name))} data-testid="diagram-people-add">
              Ajouter
            </Button>
          </span>
        </FormField>
      )}
    </section>
  );
}
