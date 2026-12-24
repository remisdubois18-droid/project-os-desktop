/** Première ligne de la page Équipe : est-ce que tout est à jour ? */
import { useEffect, useState } from 'react';
import type { TeamExchangeView } from '../../../core/contracts/api/team';
import { call } from '../../api/client';
import type { QueryState } from '../../api/hooks';
import { Sign } from '../../components/icons';
import { Button, ErrorBanner, Spinner } from '../../components/ui';
import { exchangeSummary } from './team-texts';
import { useTeamRunner } from './use-team';

const SIGNS = { ok: 'yes', busy: 'late', problem: 'warning' } as const;

/** Temps laissé à la lecture à voix haute : au-delà, l'annonce contredirait un état qui a changé depuis. */
const TOLD_MS = 5_000;

/** Le geste qui répare, quand la phrase demande de montrer l'endroit. Un serveur injoignable n'a pas changé d'endroit : c'est le réseau. */
export function moveLabel({ place, problem }: Pick<TeamExchangeView, 'place' | 'problem'>): string | null {
  if (place === null) return 'Indiquer l’endroit…';
  return problem?.kind === 'otherTeam' || (problem?.kind === 'unreachable' && place.kind === 'folder') ? 'Changer d’endroit…' : null;
}

/** `held` : ce qui retient des modifications d'ici, à dire seulement s'il y en a à envoyer. */
export function ExchangeLine({ exchange: q, held = null, onMove }: { exchange: QueryState<TeamExchangeView | null>; held?: string | null; onMove?: () => void }) {
  const runner = useTeamRunner();
  /** Lu à voix haute seulement après « Échanger maintenant » : l'état change sinon à chaque minute. */
  const [told, setTold] = useState('');
  useEffect(() => {
    if (told === '') return undefined;
    const timer = window.setTimeout(() => setTold(''), TOLD_MS);
    return () => window.clearTimeout(timer);
  }, [told]);
  const { error } = q;
  if (!q.data) return error ? <ErrorBanner error={error} /> : <Spinner />;
  const s = exchangeSummary(runner.busy ? { ...q.data, running: true, problem: null } : q.data);
  const move = onMove && !runner.busy ? moveLabel(q.data) : null;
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
        {move !== null && <Button onClick={onMove}>{move}</Button>}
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
