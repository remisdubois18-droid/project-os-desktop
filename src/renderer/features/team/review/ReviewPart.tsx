/** Onglet « À vérifier » de la page Équipe (D-537) : vos saisies d'abord, puis celles que d'autres ont en désaccord. */
import { useRef } from 'react';
import type { TeamReviewView } from '../../../../core/contracts/api/team-review';
import { call } from '../../../api/client';
import type { QueryState } from '../../../api/hooks';
import { OtherActions } from '../../../components/OtherActions';
import { plural } from '../../../components/text';
import { useToast } from '../../../components/toast';
import { Button, EmptyState, ErrorBanner, Spinner } from '../../../components/ui';
import type { Runner } from '../../../components/use-runner';
import { useTeamRunner } from '../use-team';
import { ReviewCard } from './ReviewCard';
import { reviewCards, reviewGroups, type ReviewGroup } from './review-texts';

/** Rend le lanceur des cartes : la carte réglée disparaît, la place au clavier va au titre de celle qui prend sa place. */
function useCardRunner(root: React.RefObject<HTMLDivElement | null>): Runner {
  const runner = useTeamRunner();
  const toast = useToast();
  return {
    ...runner,
    run: async (fn, success, onError) => {
      const cards = () => [...(root.current?.querySelectorAll('.team-review-card') ?? [])];
      const card = document.activeElement?.closest('.team-review-card') ?? null;
      const rank = card === null ? -1 : cards().indexOf(card);
      const done = await runner.run(fn, success, (e) => {
        onError?.(e);
        // Carte retirée entre-temps : son refus n'aurait plus d'endroit où se lire.
        if (card !== null && !card.isConnected) toast.error(e.message);
      });
      window.setTimeout(() => {
        if (rank === -1 || document.activeElement !== document.body) return;
        const left = cards();
        (left[Math.min(rank, left.length - 1)]?.querySelector('h3') ?? null)?.focus();
      }, 100);
      return done;
    },
  };
}

function Group({ group: g, alone, runner }: { group: ReviewGroup; alone: boolean; runner: Runner }) {
  const toast = useToast();
  const cards = reviewCards(g.entries).map((entries) => <ReviewCard key={entries[0]!.id} entries={entries} runner={runner} />);
  if (g.key === 'waiting')
    return (
      <OtherActions label={g.title}>
        <div className="team-review">{cards}</div>
      </OtherActions>
    );
  const read = () =>
    runner.run(
      () => call('team.readReview', { entries: g.entries.map(({ id, mark }) => ({ id, mark })) }),
      () => `${plural(g.entries.length, 'avis rangé', 'avis rangés')}`,
      (e) => toast.error(e.message),
    );
  // Ce groupe porte son bouton : son titre se montre même seul, pour dire de quels avis il s'agit.
  const all = g.key === 'info' && g.entries.length > 1;
  return (
    <section className="team-review-group" aria-label={g.title}>
      {(!alone || all) && (
        <div className="team-part-head">
          <h2>{g.title}</h2>
          {all && (
            <Button size="sm" disabled={runner.busy} onClick={() => void read()}>
              J’ai lu ces {g.entries.length} avis
            </Button>
          )}
        </div>
      )}
      {cards}
    </section>
  );
}

export function ReviewPart({ review: q }: { review: QueryState<TeamReviewView> }) {
  const root = useRef<HTMLDivElement>(null);
  const runner = useCardRunner(root);
  const { error } = q;
  if (!q.data) return error ? <ErrorBanner error={error} /> : <Spinner />;
  const { entries, total } = q.data;
  const groups = reviewGroups(entries);
  return (
    <div className="team-review" ref={root}>
      <ErrorBanner error={error} />
      {total === 0 && <EmptyState title="Rien à vérifier">Les saisies faites en même temps par deux personnes, et celles que l’équipe n’a pas retenues, se montrent ici.</EmptyState>}
      {groups.map((g) => (
        <Group key={g.key} group={g} alone={groups.length === 1} runner={runner} />
      ))}
      {total > entries.length && <p className="muted small">Les {entries.length} plus récentes sont affichées, sur {total}.</p>}
    </div>
  );
}
