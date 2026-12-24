/** Dans une fiche, juste après son statut : ce que l'équipe y a en désaccord (D-537). Rien le reste du temps. */
import { ErrorBanner } from '../../../components/ui';
import type { ItemFieldMarksContext } from '../../types';
import { useTeamRunner } from '../use-team';
import { ReviewCard } from './ReviewCard';
import { REVIEW_LABEL } from './review-texts';
import { useReview } from './use-review';

export function ItemReview({ ctx }: { ctx: ItemFieldMarksContext }) {
  const runner = useTeamRunner();
  const entries = useReview(undefined, ctx.item.id).data?.entries ?? [];
  if (entries.length === 0) return <ErrorBanner error={runner.error} />;
  return (
    <section className="team-review team-review-item" aria-label={REVIEW_LABEL} data-testid="item-review">
      <ErrorBanner error={runner.error} />
      {ctx.dirty && <p className="muted small">Enregistrez d’abord vos modifications pour choisir une valeur.</p>}
      {entries.map((e) => (
        <ReviewCard key={e.id} entry={e} runner={runner} inItem locked={ctx.dirty === true} />
      ))}
    </section>
  );
}
