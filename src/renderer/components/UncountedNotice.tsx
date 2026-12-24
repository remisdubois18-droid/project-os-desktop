import type { UnreadableCount } from '../../core/contracts/entities';
import { uncountedSentence } from '../../core/domain/unreadable-items';

/** Fiches que les nombres de l'écran ne comptent pas, faute de se lire (D-532) ; placé dans une zone imprimée, il s'imprime avec eux. */
export function UncountedNotice({ counts }: { counts: readonly UnreadableCount[] | undefined }) {
  if (!counts?.length) return null;
  return (
    <div className="banner banner-warning" role="status" data-testid="uncounted-items">
      {counts.map((c) => (
        <div key={c.projectId}>{uncountedSentence(c)}</div>
      ))}
    </div>
  );
}
