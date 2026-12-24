/** Première ligne de la page Équipe : est-ce que tout est à jour ? */
import type { TeamActiveView } from '../../../core/contracts/api/team';
import { call } from '../../api/client';
import { Sign } from '../../components/icons';
import { Button, ErrorBanner, Spinner } from '../../components/ui';
import { exchangeSummary } from './team-texts';
import { useExchange, useTeamRunner } from './use-team';

const SIGNS = { ok: 'yes', busy: 'late', problem: 'warning' } as const;

export function ExchangeLine({ team }: { team: TeamActiveView }) {
  const q = useExchange(team);
  const runner = useTeamRunner();
  const { error } = q;
  if (!q.data) return error ? <ErrorBanner error={error} /> : <Spinner />;
  const s = exchangeSummary(runner.busy ? { ...q.data, running: true, problem: null } : q.data);
  return (
    <>
      <section className={`team-exchange is-${s.tone}`} aria-label="État des échanges" data-testid="team-exchange" data-tone={s.tone}>
        <Sign kind={SIGNS[s.tone]} />
        <div role="status">
          <strong>{s.title}</strong>
          <span>{s.detail}</span>
        </div>
        <Button disabled={runner.busy || q.data.running} onClick={() => void runner.run(() => call('team.exchangeNow'))}>
          Échanger maintenant
        </Button>
      </section>
      <ErrorBanner error={runner.error ?? error} />
    </>
  );
}
