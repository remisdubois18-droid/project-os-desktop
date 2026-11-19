/**
 * « Estimation à trois points » dans le brouillon de méthode du Studio (chantier BAO-26, étape 1 ; emplacement
 * `studioInserts`, onglet « Types d'éléments »). Le brouillon complet modifié est calculé par l'aide pure
 * `addThreePointEstimate` (`src/core/studio-extras/three-point.ts`, validée par la validation existante de la méthode) puis
 * transmis à `apply` : une modification ordinaire du brouillon, rien n'est enregistré avant « Enregistrer le brouillon ».
 */
import { useId, useMemo, useState } from 'react';
import { addThreePointEstimate, hasThreePointEstimate, THREE_POINT_LOAD_NOTE, workloadBlockFor } from '../../../core/studio-extras/three-point';
import { Button } from '../../components/ui';
import type { StudioDraftContext } from '../types';

export const THREE_POINT_TITLE = 'Estimation à trois points';
export const THREE_POINT_INTRO =
  'Ajoute à un type trois champs à saisir (optimiste, probable, pessimiste), deux champs calculés — « Charge estimée » = (optimiste + 4 × probable + pessimiste) ÷ 6, arrondie, et « Écart type » = (pessimiste − optimiste) ÷ 6 — et deux contrôles : optimiste ≤ probable et probable ≤ pessimiste, vérifiés seulement quand les trois valeurs sont saisies. Une carte sans estimation s’enregistre.';

export function ThreePointInsert({ draft, apply }: StudioDraftContext) {
  const uid = useId();
  const [open, setOpen] = useState(false);
  const [typeKey, setTypeKey] = useState('');
  const [useAsLoad, setUseAsLoad] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const type = draft.objectTypes.find((t) => t.key === typeKey) ?? draft.objectTypes[0];
  const block = type ? workloadBlockFor(draft, type.key) : null;
  const loadLabel = block ? type?.fields.find((f) => f.key === block.entry.loadField)?.label ?? block.entry.loadField : null;
  const hasBlock = block !== null;
  const already = type ? hasThreePointEstimate(type) : false;
  // `block` est un objet neuf à chaque rendu : la mémoire ne servirait jamais ; on ne dépend que de ce qui change vraiment.
  const result = useMemo(() => (type && !already ? addThreePointEstimate(draft, type.key, useAsLoad && hasBlock) : null), [draft, type, already, useAsLoad, hasBlock]);

  return (
    <details className="complements-insert" data-three-point open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
      <summary>{THREE_POINT_TITLE}</summary>
      {open && (
        <div className="complements-body">
          <p className="muted small">{THREE_POINT_INTRO}</p>
          {draft.objectTypes.length === 0 ? (
            <p className="muted">Ajoutez d’abord un type d’élément.</p>
          ) : (
            <>
              <div className="studio-label">
                <label htmlFor={`${uid}-type`}>Type qui reçoit l’estimation</label>
                <select
                  id={`${uid}-type`}
                  value={type?.key ?? ''}
                  onChange={(e) => {
                    setTypeKey(e.target.value);
                    setUseAsLoad(false);
                    setDone(null);
                  }}
                >
                  {draft.objectTypes.map((t) => (
                    <option key={t.key} value={t.key}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
              {block && (
                <>
                  <p className="small">{THREE_POINT_LOAD_NOTE}</p>
                  <label className="complements-check small">
                    <input type="checkbox" checked={useAsLoad} onChange={(e) => setUseAsLoad(e.target.checked)} />
                    <span>
                      Prendre « Charge estimée » comme champ de charge de ce type (aujourd’hui : « {loadLabel} », en {block.workload.unit})
                    </span>
                  </label>
                </>
              )}
              {already && (
                <div className="banner banner-warning" data-three-point-already>
                  <strong>Ce type porte déjà une estimation à trois points.</strong> Un second ajout doublerait les champs et les contrôles : modifiez
                  ceux qui existent, ou choisissez un autre type.
                </div>
              )}
              {result && !result.definition && (
                <div className="banner banner-error" role="alert">
                  <strong>Ajout impossible : le brouillon deviendrait invalide.</strong>
                  <ul>
                    {result.issues.map((m) => (
                      <li key={m}>{m}</li>
                    ))}
                  </ul>
                </div>
              )}
              <Button
                variant="primary"
                disabled={already || !result?.definition}
                onClick={() => {
                  if (!result?.definition || !type) return;
                  apply(result.definition);
                  setDone(`Estimation à trois points ajoutée au type « ${type.label} »${useAsLoad && block ? ', prise comme charge' : ''}. Enregistrez le brouillon pour la garder.`);
                  setUseAsLoad(false);
                }}
              >
                Ajouter l’estimation au brouillon
              </Button>
              <p className="small" role="status" aria-live="polite">
                {done ?? ''}
              </p>
            </>
          )}
        </div>
      )}
    </details>
  );
}
