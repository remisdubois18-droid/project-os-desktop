/** Fenêtre « Colonnes du planning » (D-941) : cocher ce que le tableau montre. Chaque choix s'applique aussitôt. */
import { Button, Modal } from '../../../components/ui';
import type { PlanColumn } from './plan-columns';

export const PLAN_COLUMNS = 'Colonnes du planning';
export const PLAN_COLUMNS_OPEN = 'Colonnes…';

export interface PlanColumnsDialogProps {
  plan: readonly PlanColumn[];
  fields: readonly PlanColumn[];
  shown: readonly string[];
  onChange: (columns: string[]) => void;
  onReset: () => void;
  onClose: () => void;
}

export function PlanColumnsDialog({ plan, fields, shown, onChange, onReset, onClose }: PlanColumnsDialogProps) {
  const list = (columns: readonly PlanColumn[]) => (
    <ul>
      {columns.map((c) => (
        <li key={c.key}>
          <label className="checkbox">
            <input type="checkbox" checked={shown.includes(c.key)} onChange={(e) => onChange(e.target.checked ? [...shown, c.key] : shown.filter((k) => k !== c.key))} data-column={c.key} />
            {c.title}
          </label>
        </li>
      ))}
    </ul>
  );
  return (
    <Modal
      title={PLAN_COLUMNS}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onReset}>Revenir aux colonnes de départ</Button>
          <Button variant="primary" onClick={onClose}>
            Fermer
          </Button>
        </>
      }
    >
      <p className="muted small">Vos colonnes restent les mêmes à la prochaine ouverture, pour vous seulement.</p>
      <fieldset className="list-columns">
        <legend>Planning</legend>
        {list(plan)}
      </fieldset>
      {fields.length > 0 && (
        <fieldset className="list-columns">
          <legend>Autres informations</legend>
          {list(fields)}
        </fieldset>
      )}
    </Modal>
  );
}
