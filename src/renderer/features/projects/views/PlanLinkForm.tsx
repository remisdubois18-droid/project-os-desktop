/**
 * Ajouter une dépendance sans la souris, sous le Gantt et le Réseau (UC-16). Chaque liste nomme tous les éléments : au-delà d'une tranche, ses lignes ne
 * sont écrites qu'au moment où l'on y vient, au clavier ou à la souris (D-1241), car elles pesaient lourd sur un planning de 3 000 tâches.
 */
import { useState } from 'react';
import { DEPENDENCY_TYPES, type DependencyType } from '../../../../core/domain/link-timing';
import { SLICE } from '../../../components/slices';
import * as M from '../gantt/gantt-messages';

export interface LinkEnd {
  id: string;
  ref: string;
  title: string;
}

function EndSelect({ ends, value, onChange, testId }: { ends: readonly LinkEnd[]; value: string; onChange(id: string): void; testId: string }) {
  const [wanted, setWanted] = useState(false);
  const written = wanted || ends.length <= SLICE ? ends : ends.filter((e) => e.id === value);
  const want = () => setWanted(true);
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} onFocus={want} onPointerDown={want} data-testid={testId}>
      <option value="">{M.CHOOSE}</option>
      {written.map((r) => (
        <option key={r.id} value={r.id}>
          {r.ref} {r.title}
        </option>
      ))}
    </select>
  );
}

export function PlanLinkForm({ ends, paused, hintId, onAdd }: { ends: readonly LinkEnd[]; paused: { 'aria-disabled': true | undefined }; hintId: string; onAdd(pred: string, succ: string, type: DependencyType, lag: string): void }) {
  const [succ, setSucc] = useState('');
  const [pred, setPred] = useState('');
  const [type, setType] = useState<DependencyType>('fs');
  const [lag, setLag] = useState('0');
  return (
    <form
      className="gantt-add-link"
      aria-label={M.ADD_LINK_TITLE}
      onSubmit={(e) => {
        e.preventDefault();
        if (succ && pred) onAdd(pred, succ, type, lag);
      }}
    >
      <h3 className="small">{M.ADD_LINK_TITLE}</h3>
      <label>
        {M.ADD_LINK_SUCC} <EndSelect ends={ends} value={succ} onChange={setSucc} testId="gantt-link-succ" />
      </label>{' '}
      <label>
        {M.ADD_LINK_PRED} <EndSelect ends={ends} value={pred} onChange={setPred} testId="gantt-link-pred" />
      </label>{' '}
      <label>
        {M.ADD_LINK_TYPE}{' '}
        <select value={type} onChange={(e) => setType(e.target.value as DependencyType)} data-testid="gantt-link-type">
          {DEPENDENCY_TYPES.map((t) => (
            <option key={t} value={t}>
              {M.typeLabel(t)}
            </option>
          ))}
        </select>
      </label>{' '}
      <label>
        {M.ADD_LINK_LAG} <input type="text" inputMode="numeric" size={5} value={lag} onChange={(e) => setLag(e.target.value)} aria-describedby={hintId} data-testid="gantt-link-lag" />
      </label>{' '}
      <button type="submit" className="btn btn-secondary btn-sm" disabled={!succ || !pred} {...paused}>
        {M.ADD_LINK_SUBMIT}
      </button>
    </form>
  );
}
