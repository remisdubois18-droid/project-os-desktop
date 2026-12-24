/**
 * Construction d'où vient l'application (OPS-N01, audit du 2026-12-16, chantier B8) : `scripts/build.mjs` inscrit l'empreinte
 * courte du commit, l'état de la copie de travail et la date de construction dans le processus principal (remplacement
 * de `process.env.POS_APP_*` à la construction). Montrée dans « Aide › Nouveautés » et rendue par `app.info`.
 */
import type { AppBuild } from '../core/contracts/entities';

export { buildLine } from '../core/domain/app-build';

/** Lit l'empreinte inscrite à la construction ; `null` si l'application n'a pas été construite par `scripts/build.mjs`. */
export function appBuildFromStamp(
  stamp: { commit?: string; dirty?: string; builtAt?: string } = {
    commit: process.env.POS_APP_COMMIT,
    dirty: process.env.POS_APP_DIRTY,
    builtAt: process.env.POS_APP_BUILT_AT,
  },
): AppBuild | null {
  if (!stamp.commit || !stamp.builtAt) return null;
  return { commit: stamp.commit, dirty: stamp.dirty === '1', builtAt: stamp.builtAt };
}
