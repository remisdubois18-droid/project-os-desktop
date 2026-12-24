/** Onglet « À vérifier » de la page Équipe (D-537) : vos saisies d'abord, puis celles que d'autres ont en désaccord. */
import type { TeamReviewView } from '../../../../core/contracts/api/team-review';
import { call } from '../../../api/client';
import type { QueryState } from '../../../api/hooks';
import { plural } from '../../../components/text';
import { Button, EmptyState, ErrorBanner, Spinner } from '../../../components/ui';
import { useTeamRunner } from '../use-team';
import { ReviewCard } from './ReviewCard';
import { onlyToRead, reviewGroups } from './review-texts';

export function ReviewPart({ review: q }: { review: QueryState<TeamReviewView> }) {
  const runner = useTeamRunner();
  const { error } = q;
  if (!q.data) return error ? <ErrorBanner error={error} /> : <Spinner />;
  const { entries, total } = q.data;
  const notices = onlyToRead(entries);
  const groups = reviewGroups(entries);
  return (
    <div className="team-review">
      <ErrorBanner error={runner.error ?? error} />
      {total === 0 && <EmptyState title="Rien à vérifier">Les saisies faites en même temps par deux personnes, et celles que l’équipe n’a pas retenues, se montrent ici.</EmptyState>}
      {notices.length > 1 && (
        <div className="team-review-actions">
          <Button size="sm" variant="ghost" disabled={runner.busy} onClick={() => void runner.run(() => call('team.readReview', { entries: notices.map(({ id, mark }) => ({ id, mark })) }))}>
            J’ai lu les {plural(notices.length, 'avis', 'avis')}
          </Button>
        </div>
      )}
      {groups.map((g) => (
        <section key={g.title} className="team-review-group" aria-label={g.title}>
          {groups.length > 1 && <h2>{g.title}</h2>}
          {g.entries.map((e) => (
            <ReviewCard key={e.id} entry={e} runner={runner} />
          ))}
        </section>
      ))}
      {total > entries.length && <p className="muted small">Les {entries.length} plus récentes sont affichées, sur {total}.</p>}
    </div>
  );
}
