/** Aides des essais de retrait entre administrateurs (D-545). */
import type { TestPost } from './equipe';

/** Clés que chaque ordinateur croit encore devoir changer. */
export const teamDueTurns = (posts: readonly TestPost[]): number[] => posts.map((p) => {
  const { membership } = p.members;
  return membership.settle() ? 1 : 0;
});
