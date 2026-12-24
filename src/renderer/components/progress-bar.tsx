/** Avancement dessiné : la part terminée d'un projet. Il double un texte qui dit les mêmes nombres : caché aux lecteurs d'écran. */
import './progress-bar.css';

export function ProgressBar({ done, counted }: { done: number; counted: number }) {
  return (
    <span className="progress-line" aria-hidden="true">
      <i style={{ width: `${counted > 0 ? Math.min(100, (done / counted) * 100) : 0}%` }} />
    </span>
  );
}
