/** « Dans le projet » (D-875) : le document, la réunion ou le point est demandé dès le départ, ou seulement si une règle de la méthode l'ajoute. */
import type { MethodDefinition } from '../../../core/contracts/method';
import { appliesFromStart, withAppliesFromStart, type AppliedKind } from '../../../core/studio/applies';

const OF: Record<AppliedKind, string> = { deliverable: 'du document', meeting: 'de la réunion', point: 'du point' };

export function AppliesField({ def, kind, element, onChange }: { def: MethodDefinition; kind: AppliedKind; element: { id: string; label: string }; onChange: (def: MethodDefinition) => void }) {
  return (
    <label className="studio-inline-label">
      Dans le projet{' '}
      <select
        aria-label={`Présence ${OF[kind]} « ${element.label} » dans le projet`}
        value={appliesFromStart(def, kind, element.id) ? 'start' : 'rule'}
        onChange={(ev) => onChange(withAppliesFromStart(def, kind, element.id, ev.target.value === 'start'))}
      >
        <option value="start">Dès le départ</option>
        <option value="rule">Seulement si une règle l’ajoute</option>
      </select>
    </label>
  );
}
