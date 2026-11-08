/**
 * Liste repliable en lecture seule des dates de travail qui voyagent avec un prêt (CAL-i, D-136 Q5 (a) et (5)) : « Voir ce qui voyage » chez le prêteur,
 * « Dates portées par ce prêt » chez l'emprunteur. Un élément `<details>` atteignable au clavier ; rien ne s'y modifie. Aucune clé ni chemin technique.
 */
import type { DatesView } from './relay-messages';

export function DatesDetails({ dates }: { dates: DatesView }) {
  return (
    <details className="sharing-dates">
      <summary>{dates.title}</summary>
      {dates.groups.map((g) => (
        <div key={g.heading}>
          <h4>{g.heading}</h4>
          {g.entries.length === 0 ? (
            <p className="muted">Aucune date notée.</p>
          ) : (
            <ul>
              {g.entries.map((e, i) => (
                <li key={i} data-from={e.from} data-to={e.to}>
                  {e.text}
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
    </details>
  );
}
