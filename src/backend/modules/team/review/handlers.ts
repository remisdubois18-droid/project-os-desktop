/** « À vérifier » : saisies en désaccord, refusées ou déplacées (D-537). */
import type { TeamReviewApi } from '../../../../core/contracts/api/team-review';
import type { Handlers, ModuleContext } from '../../types';
import { teamReviewOf } from './service';

export function createReviewHandlers(ctx: ModuleContext): Handlers<keyof TeamReviewApi> {
  const review = () => teamReviewOf(ctx.requireSession());
  const after = (_done: void) => review().view();
  return {
    'team.review': (p) => review().view(p.itemId),
    'team.settleReview': (p) => after(review().settle(p.id, p.mark, p.choice)),
    'team.readReview': (p) => after(review().read(p.entries)),
    'team.proposeAgain': (p) => after(review().again(p.id, p.mark)),
  };
}
