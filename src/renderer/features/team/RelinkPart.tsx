/** En tête de page quand cet ordinateur n'a pas ses clés de l'équipe : base remise d'un autre ordinateur, ou coffre vidé ou abîmé (D-546). Un code le relie. */
import { useState } from 'react';
import type { TeamActiveView } from '../../../core/contracts/api/team';
import { Button } from '../../components/ui';
import { JoinDialog } from './TeamStart';
import { relinkText } from './team-texts';

export function RelinkPart({ team }: { team: TeamActiveView }) {
  const [joining, setJoining] = useState(false);
  const { title, lines } = relinkText(team);
  return (
    <section className="team-relink" aria-label="Relier cet ordinateur" data-testid="team-relink">
      <h2>{title}</h2>
      {lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
      <div className="team-request-actions">
        <Button variant="primary" onClick={() => setJoining(true)}>
          J’ai reçu un code…
        </Button>
      </div>
      {joining && <JoinDialog onClose={() => setJoining(false)} />}
    </section>
  );
}
