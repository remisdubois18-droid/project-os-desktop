/** Deux ordinateurs ont reçu la même chose et ne la montrent pas pareil (D-1360) : le dire à la personne, et tout relire à sa demande. Rien ne se voit sinon. */
import type { TeamExchangeView } from '../../../core/contracts/api/team';
import { call } from '../../api/client';
import { useToast } from '../../components/toast';
import { Button, ErrorBanner } from '../../components/ui';
import { differenceAdvice, differenceLine, differenceTitle } from './difference-texts';
import { useTeamRunner } from './use-team';

export function DifferencePart({ exchange }: { exchange: Pick<TeamExchangeView, 'differences'> | null | undefined }) {
  const runner = useTeamRunner();
  const toast = useToast();
  const differences = exchange?.differences ?? [];
  if (differences.length === 0) return <ErrorBanner error={runner.error} />;
  const readAgain = async () => {
    const after = await runner.run(() => call('team.readAgain'));
    if (after && !after.differences) toast.success('Les ordinateurs montrent de nouveau la même chose.');
  };
  const isAlone = new Set(differences.map((d) => d.deviceId)).size === 1;
  return (
    <section className="card team-request" aria-label="Écart entre deux ordinateurs" data-testid="team-differences">
      <div>
        <h2>{differenceTitle(differences)}</h2>
        <ul className="muted small">
          {differences.map((d) => (
            <li key={`${d.deviceId} ${d.projectName ?? ''} ${d.since}`}>{differenceLine(d, isAlone)}</li>
          ))}
        </ul>
        <p>{differenceAdvice(differences)}</p>
        <ErrorBanner error={runner.error} />
      </div>
      <div className="team-request-actions">
        <Button disabled={runner.busy} onClick={() => void readAgain()}>
          {runner.busy ? 'Lecture en cours…' : 'Relire les envois'}
        </Button>
      </div>
    </section>
  );
}
