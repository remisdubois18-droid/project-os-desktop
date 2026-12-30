/** Point d'une fonction nouvelle dans un menu (D-1415) : ce qu'elle est se lit au survol ; un lecteur d'écran entend « nouveau ». */
import './new-dot.css';

export function NewDot({ of }: { of: readonly string[] | undefined }) {
  if (!of || of.length === 0) return null;
  return (
    <span className="new-dot" title={`Nouveau : ${of.join(' ; ')}`}>
      <span className="sr-only"> (nouveau)</span>
    </span>
  );
}
