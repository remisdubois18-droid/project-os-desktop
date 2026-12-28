/** Case du Studio « Rubrique « Déroulés » dans les projets de cette méthode » (D-790) : le brouillon reçoit `modules.runsheets: {}`. */
import { RUNSHEETS_MODULE_ID, validateRunsheetsBlock, withRunsheets } from '../../../core/runsheets/model';
import { validateMethodDraft } from '../../../core/domain/method-validation';
import type { StudioDraftContext } from '../types';

export function RunsheetsStudioInsert({ draft, apply }: StudioDraftContext) {
  const block = draft.modules?.[RUNSHEETS_MODULE_ID];
  const checked = block !== undefined;
  const next = withRunsheets(draft, !checked);
  const allowed = validateMethodDraft(next).ok;
  const issues = checked ? validateRunsheetsBlock(block) : [];
  return (
    <section className="packs-insert" data-testid="runsheets-studio" aria-labelledby="runsheets-studio-title">
      <h3 id="runsheets-studio-title">Déroulés heure par heure</h3>
      <label>
        <input type="checkbox" checked={checked} disabled={!allowed} onChange={() => apply(next)} /> Rubrique « Déroulés » dans les projets de cette méthode
      </label>
      <p className="small muted">
        Une opération minutée : étapes à l’heure, points de décision, retour en arrière, heure réelle à côté de l’heure prévue. Utile pour une bascule, une
        coupure ou un évènement.
      </p>
      {!allowed && <p className="small muted">Corrigez d’abord les problèmes du brouillon : la case ne peut pas changer un brouillon invalide.</p>}
      {issues.map((i) => (
        <p key={i.path} className="banner banner-error" role="alert">
          {i.message}
        </p>
      ))}
    </section>
  );
}
