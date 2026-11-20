/**
 * Case du Studio « Onglet « Analyses » dans les projets de cette méthode » (emplacement `studioInserts`, onglet « Types
 * d'objets ») — responsable : chantier BAO-22 (relance D-264, étape R-1). Cochée, le brouillon reçoit `modules.analyses: {}` ;
 * décochée, le bloc est retiré (`withAnalysesTab`). Le brouillon modifié est jugé par `validateMethodDraft` avant `apply` : si le
 * brouillon est déjà invalide, la case est grisée et une phrase le dit. Rien n'est enregistré avant « Enregistrer ». Composant
 * sans état.
 */
import { ANALYSES_MODULE_ID, validateAnalysesBlock, withAnalysesTab } from '../../../core/analyses/config';
import { validateMethodDraft } from '../../../core/domain/method-validation';
import type { StudioDraftContext } from '../types';

export function AnalysesStudioInsert({ draft, apply }: StudioDraftContext) {
  const block = draft.modules?.[ANALYSES_MODULE_ID];
  const checked = block !== undefined;
  const next = withAnalysesTab(draft, !checked);
  const allowed = validateMethodDraft(next).ok;
  const issues = checked ? validateAnalysesBlock(block) : [];
  return (
    <section className="packs-insert" data-testid="analyses-studio" aria-labelledby="analyses-studio-title">
      <h3 id="analyses-studio-title">Analyses (bloc « modules.analyses »)</h3>
      <label>
        <input
          type="checkbox"
          checked={checked}
          disabled={!allowed}
          onChange={(e: { target: { checked: boolean } }) => {
            const candidate = withAnalysesTab(draft, e.target.checked);
            if (validateMethodDraft(candidate).ok) apply(candidate);
          }}
        />{' '}
        Onglet « Analyses » dans les projets de cette méthode
      </label>
      <p className="small muted">
        Il est utile pour une méthode complète et peut alourdir une méthode simple, surtout pour une personne qui débute dans la conduite de projet. Les
        méthodes complètes de la bibliothèque l’ont d’office ; un projet qui a déjà des analyses garde l’onglet.
      </p>
      {!allowed && <p className="small muted">Corrigez d’abord les problèmes du brouillon : la case ne peut pas changer un brouillon invalide.</p>}
      {issues.length > 0 && (
        <div className="banner banner-error" role="alert" data-testid="analyses-studio-issues">
          <ul>
            {issues.map((i, n) => (
              <li key={n}>{i.message}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
