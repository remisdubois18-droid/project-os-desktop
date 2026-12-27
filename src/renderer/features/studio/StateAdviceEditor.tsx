/** Consigne, durée conseillée et couleur de chaque statut (D-632). Rien n'y est obligatoire : le bloc reste replié. */
import type { WorkflowDef, WorkflowStateDef } from '../../../core/contracts/method';
import { Button } from '../../components/ui';
import { plural } from '../../components/text';
import { Fold } from './Fold';
import { focusFirst } from './focus';
import { fid } from './paths';

const START_COLOR = '#3a4bd8';

export function StateAdviceEditor({ workflow, idBase, onChange }: { workflow: WorkflowDef; idBase: (string | number)[]; onChange: (w: WorkflowDef) => void }) {
  const set = (i: number, key: 'description' | 'maxDays' | 'color', value: string | number | undefined) =>
    onChange({
      ...workflow,
      states: workflow.states.map((s, j) => {
        if (j !== i) return s;
        const { [key]: _old, ...rest } = s;
        return (value === undefined || value === '' ? rest : { ...rest, [key]: value }) as WorkflowStateDef;
      }),
    });
  // Le bouton laisse sa place au choix de la couleur, et l'inverse : le focus y passe.
  const paint = (i: number, color: string | undefined) => {
    set(i, 'color', color);
    setTimeout(() => focusFirst([fid(...idBase, 'states', i, 'color')]), 0);
  };
  const told = workflow.states.filter((s) => s.description || s.maxDays).length;
  return (
    <Fold title="Consignes, durées conseillées et couleurs" detail={told ? plural(told, 'statut expliqué', 'statuts expliqués') : 'facultatif'}>
      <p className="muted small">La consigne se lit dans la fiche de l’élément. Une durée dépassée est signalée, elle ne bloque rien.</p>
      {workflow.states.map((s, i) => {
        const id = (name: string) => fid(...idBase, 'states', i, name);
        // Une couleur écrite autrement (nom, forme courte) reste telle quelle : la case du système ne lit que « #rrggbb ».
        const color = /^#[0-9a-f]{6}$/i.test(s.color ?? '') ? s.color! : START_COLOR;
        return (
          <div key={s.key} className="studio-state-advice" role="group" aria-label={`Statut ${s.label}`}>
            <strong>{s.label}</strong>
            <div className="studio-label">
              <label htmlFor={id('description')}>Consigne</label>
              <textarea id={id('description')} rows={2} maxLength={500} value={s.description ?? ''} placeholder="Ce qu’on fait dans ce statut" onChange={(e) => set(i, 'description', e.target.value)} />
            </div>
            {s.category === 'done' || s.category === 'cancelled' ? (
              <p className="muted small">Sans durée : ce statut clôt l’élément.</p>
            ) : (
              <div className="studio-label">
                <label htmlFor={id('maxDays')}>Durée conseillée (jours)</label>
                <input id={id('maxDays')} type="number" min={1} max={3650} step={1} value={s.maxDays ?? ''} onChange={(e) => set(i, 'maxDays', e.target.value === '' ? undefined : Math.min(3650, Math.max(1, Math.floor(Number(e.target.value)) || 1)))} />
              </div>
            )}
            <div className="studio-label">
              {s.color ? <label htmlFor={id('color')}>Couleur</label> : <span>Couleur</span>}
              <span className="studio-state-color">
                {s.color ? (
                  <>
                    <input id={id('color')} type="color" value={color} onChange={(e) => set(i, 'color', e.target.value)} />
                    <Button size="sm" variant="ghost" aria-label={`Retirer la couleur du statut ${s.label}`} onClick={() => paint(i, undefined)}>
                      Retirer
                    </Button>
                  </>
                ) : (
                  <Button id={id('color')} size="sm" aria-label={`Choisir une couleur pour le statut ${s.label}`} onClick={() => paint(i, START_COLOR)}>
                    Choisir
                  </Button>
                )}
              </span>
            </div>
          </div>
        );
      })}
    </Fold>
  );
}
