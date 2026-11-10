/**
 * Criticité du projet (SM-15) : ce que la méthode lit de la question désignée. Montré seulement quand la méthode a une criticité
 * (sous la carte de la question, dans « Champs du projet »). Les niveaux sont les choix de la liste, dans l'ordre, du plus bas au plus
 * haut ; ils se renomment, se déplacent et s'ajoutent dans la carte de la question, comme n'importe quelle liste. Aucun niveau
 * n'est proposé ni imposé : tout vient de la méthode. Libellés seulement, jamais de nom court.
 */
import { useId, useState } from 'react';
import type { FieldDef } from '../../../core/contracts/method';
import { describeAtLeast, levelsOfField } from '../../../core/studio/criticality';
import { Button } from '../../components/ui';

export function CriticalityEditor({ field, onStop }: { field: FieldDef; onStop: () => void }) {
  const choiceId = useId();
  const levels = levelsOfField(field);
  const [choice, setChoice] = useState<string | null>(null);
  // Par défaut, le deuxième niveau (le premier vaut pour tous) ; la liste peut changer sous les yeux : le choix retombe sur un niveau existant.
  const threshold = levels.find((l) => l.key === choice) ?? levels[1] ?? levels[0];
  return (
    <section className="studio-criticality" aria-label="Criticité du projet">
      <h4>Criticité du projet</h4>
      <p className="muted">Cette question donne le niveau d’importance du projet. Les choix de la liste, dans l’ordre, sont les niveaux : du plus bas au plus haut.</p>
      {threshold ? (
        <>
          <ol className="studio-list">
            {levels.map((l) => (
              <li key={l.key}>{l.label}</li>
            ))}
          </ol>
          <div className="studio-label">
            <label htmlFor={choiceId}>Voir ce que veut dire « au moins »</label>
            <select id={choiceId} value={threshold.key} onChange={(e) => setChoice(e.target.value)}>
              {levels.map((l) => (
                <option key={l.key} value={l.key}>
                  {l.label}
                </option>
              ))}
            </select>
          </div>
          <p role="status">{describeAtLeast(levels, threshold.key)}</p>
        </>
      ) : (
        <p>Cette question n’a pas encore de choix : ajoutez-en pour définir les niveaux.</p>
      )}
      {field.formula && <p>Ce niveau est calculé par une formule.</p>}
      <p className="muted small">Si vous ôtez cette question ou changez son type, la méthode n’a plus de criticité.</p>
      <Button size="sm" onClick={onStop}>
        Ne plus utiliser cette question comme criticité
      </Button>
    </section>
  );
}
