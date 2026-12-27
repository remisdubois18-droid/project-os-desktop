/** Plan d'une page (D-590) : ses titres, dans l'ordre ; un clic mène à la partie. Montré à partir de deux titres. */
import type { NativeBlock } from '../../../../core/contracts/api/documents';

export interface PlanEntry {
  index: number;
  text: string;
  level: number;
}

export const planOf = (blocks: readonly NativeBlock[]): PlanEntry[] => blocks.flatMap((b, index) => (b.kind === 'heading' && b.text.trim() ? [{ index, text: b.text.trim(), level: b.level ?? 1 }] : []));

export function PagePlan({ blocks, nameOf = (text) => text, onGo }: { blocks: readonly NativeBlock[]; /** Texte tel qu'il se lit, données par leur nom. */ nameOf?: ((text: string) => string) | undefined; onGo: (index: number) => void }) {
  const entries = planOf(blocks);
  if (entries.length < 2) return null;
  const top = Math.min(...entries.map((e) => e.level));
  return (
    <nav className="page-plan" aria-label="Plan du document">
      <p className="page-plan-title small muted">Plan</p>
      <ul>
        {entries.map((e) => (
          <li key={e.index} style={{ paddingLeft: `${(e.level - top) * 12}px` }}>
            <button type="button" className="page-plan-entry" onClick={() => onGo(e.index)}>
              {nameOf(e.text)}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
