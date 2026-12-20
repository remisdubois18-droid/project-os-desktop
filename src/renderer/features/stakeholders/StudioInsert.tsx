/**
 * Chantier BAO-12 — emplacement « Parties prenantes » du Studio (onglet « Types d'objets », contrat `StudioDraftContext`) :
 * « Partir de l'exemple recommandé » ajoute au brouillon ce qui manque (type, champs, statuts, bloc `modules.stakeholders`)
 * **sans jamais remplacer** un élément de même clé. Le brouillon rendu est contrôlé (`validateMethodDefinition`, puis le
 * contrôle du bloc) avant `apply` ; rien n'est enregistré avant « Enregistrer le brouillon ».
 */
import { useMemo, useState } from 'react';
import type { Issue } from '../../../core/contracts/errors';
import { validateMethodDefinition } from '../../../core/domain/method-validation';
import { recommendedStakeholderAdditions, resolveStakeholdersConfig, withRecommendedStakeholders } from '../../../core/stakeholders';
import { Button } from '../../components/ui';
import type { StudioDraftContext } from '../types';

export function RecommendedInsert({ draft, apply }: StudioDraftContext) {
  const [open, setOpen] = useState(false);
  const state = useMemo(() => resolveStakeholdersConfig(draft), [draft]);
  const additions = useMemo(() => recommendedStakeholderAdditions(draft), [draft]);
  const [refused, setRefused] = useState<Issue[]>([]);

  const start = () => {
    const next = withRecommendedStakeholders(draft);
    const v = validateMethodDefinition(next);
    const issues = v.ok ? resolveStakeholdersConfig(next).issues : v.issues;
    setRefused(issues);
    if (issues.length === 0) apply(next);
  };

  return (
    <details className="stk-insert" data-stk="studio" open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
      <summary>Parties prenantes</summary>
      {open && (
        <div className="studio-panel">
          <p className="small">
            Registre des parties prenantes, carte influence × intérêt, tableau « Qui fait quoi » (RACI) et plan de communication d’un projet. La rubrique « Parties prenantes »
            n’apparaît dans un projet que si sa méthode porte cette configuration.
          </p>
          {state.config && (
            <p role="status" data-stk="studio-etat">
              Configuration présente : {state.config.types.map((t) => `« ${draft.objectTypes.find((x) => x.key === t.typeKey)?.label ?? t.typeKey} »`).join(', ')}.
            </p>
          )}
          {state.source === 'method' && !state.config && (
            <div className="banner banner-warning" role="status" data-stk="studio-problemes">
              <strong>La configuration « Parties prenantes » de ce brouillon a des problèmes : l’onglet ne s’affichera pas.</strong>
              <ul>
                {state.issues.map((i, n) => (
                  <li key={n}>{i.message}</li>
                ))}
              </ul>
            </div>
          )}
          {additions.length > 0 ? (
            <>
              <p className="small">
                L’exemple recommandé est une proposition à adapter, pas une règle. Il ne remplace rien de ce qui existe déjà et ne contient aucune coordonnée
                (ni courriel, ni téléphone). Il ajouterait :
              </p>
              <ul className="small" aria-label="Ce que l’exemple ajouterait">
                {additions.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
              <Button variant="primary" onClick={start}>
                Partir de l’exemple recommandé
              </Button>
            </>
          ) : (
            <p className="muted small">L’exemple recommandé n’a rien à ajouter à ce brouillon.</p>
          )}
          {refused.length > 0 && (
            <div className="banner banner-error" role="alert">
              <strong>Ajout impossible : le brouillon deviendrait invalide.</strong>
              <ul>
                {refused.map((i, n) => (
                  <li key={n}>{i.message}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </details>
  );
}
