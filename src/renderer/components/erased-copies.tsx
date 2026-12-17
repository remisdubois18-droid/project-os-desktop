/**
 * Après un effacement définitif (corbeille vidée, projet effacé, règle de conservation appliquée) : quelles sauvegardes
 * contiennent encore ce qui a été effacé et quand les sauvegardes programmées seront remplacées (D-421, SEC-N15). Lecture
 * seule (`backup.copiesBefore`) ; si elle échoue, la phrase générale est dite quand même.
 */
import { erasedCopiesFallback, erasedCopiesSentences } from '../../core/backup/erased-copies';
import { call } from '../api/client';
import { useQuery } from '../api/hooks';
import { Button } from './ui';

export function ErasedCopiesNotice({ at, onClose }: { at: string; onClose?: (() => void) | undefined }) {
  const q = useQuery(() => call('backup.copiesBefore', { at }), [at], () => false);
  const lines = q.data ? erasedCopiesSentences(q.data) : q.error ? erasedCopiesFallback(at) : null;
  if (!lines) return null;
  return (
    <div className="banner banner-info" role="status" data-erased-copies>
      <div>
        <strong>Et les sauvegardes ?</strong>
        <ul className="small">
          {lines.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      </div>
      {onClose && (
        <Button size="sm" onClick={onClose}>
          Fermer
        </Button>
      )}
    </div>
  );
}
