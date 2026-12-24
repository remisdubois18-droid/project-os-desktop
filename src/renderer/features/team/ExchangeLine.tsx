/** Première ligne de la page Équipe : est-ce que tout est à jour ? */
import { useState } from 'react';
import type { TeamExchangeView } from '../../../core/contracts/api/team';
import { call } from '../../api/client';
import type { QueryState } from '../../api/hooks';
import { Sign } from '../../components/icons';
import { Button, ErrorBanner, Spinner } from '../../components/ui';
import { exchangeSummary } from './team-texts';
import { useTeamRunner } from './use-team';

const SIGNS = { ok: 'yes', busy: 'late', problem: 'warning' } as const;

/** `held` : ce qui retient des modifications d'ici, à dire seulement s'il y en a à envoyer. */
export function ExchangeLine({ exchange: q, held = null }: { exchange: QueryState<TeamExchangeView | null>; held?: string | null }) {
  const runner = useTeamRunner();
  /** Lu à voix haute seulement après « Échanger maintenant » : l'état change sinon à chaque minute. */
  const [told, setTold] = useState('');
  const { error } = q;
  if (!q.data) return error ? <ErrorBanner error={error} /> : <Spinner />;
  const s = exchangeSummary(runner.busy ? { ...q.data, running: true, problem: null } : q.data);
  const exchangeNow = async () => {
    setTold('');
    const done = await runner.run(() => call('team.exchangeNow'));
    if (done) setTold(exchangeSummary(done).title);
  };
  return (
    <>
      <section className={`team-exchange is-${s.tone}`} aria-label="État des échanges" data-testid="team-exchange" data-tone={s.tone}>
        <Sign kind={SIGNS[s.tone]} />
        <div>
          <strong>{s.title}</strong>
          <span>{s.detail}</span>
          {held !== null && q.data.toSend > 0 && q.data.problem === null && <span>{held}</span>}
        </div>
        <Button aria-disabled={runner.busy} onClick={() => void exchangeNow()}>
          Échanger maintenant
        </Button>
        <span className="sr-only" role="status">
          {told}
        </span>
      </section>
      <ErrorBanner error={runner.error ?? error} />
    </>
  );
}
