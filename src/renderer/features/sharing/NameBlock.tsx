/** Bloc « Mon nom » (F2, UC-37) : le nom de ce poste, son état, « Mes noms » ; le seul changement permis passe par la fenêtre d'avertissement. */
import type { NameStatus } from '../../../core/contracts/api/core';
import { Badge, Button } from '../../components/ui';
import { TEAM_NAME, nameHistoryItems, nameView } from './sharing-messages';

export function NameBlock({ status, team, onChange }: { status: NameStatus | undefined; team: boolean; onChange: (trigger: HTMLElement) => void }) {
  if (team)
    return (
      <section aria-labelledby="sharing-name-title" className="sharing-block">
        <h2 id="sharing-name-title">Mon nom</h2>
        <p>{TEAM_NAME}</p>
      </section>
    );
  if (!status) return null;
  const view = nameView(status);
  const history = nameHistoryItems(status);
  return (
    <section aria-labelledby="sharing-name-title" className="sharing-block">
      <h2 id="sharing-name-title">Mon nom</h2>
      <p>
        Votre nom : <strong>{status.name}</strong> <Badge tone={status.locked ? 'warning' : status.confirmed ? 'success' : undefined}>{view.state}</Badge>
      </p>
      <p className="muted">{view.hint}</p>
      {view.canChange && (
        <p>
          <Button onClick={(e) => onChange(e.currentTarget)}>Changer mon nom (une seule fois)</Button>
        </p>
      )}
      {history.length > 0 && (
        <div>
          <h3 id="sharing-names-title">Mes noms</h3>
          <ul aria-labelledby="sharing-names-title">
            {history.map((h, i) => (
              <li key={i}>{h}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
