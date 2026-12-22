/**
 * « Type Jalon » dans le brouillon de méthode du Studio (chantier BAO-26, étape 2 ; emplacement `studioInserts`, onglet
 * « Types d'éléments »). Le brouillon complet modifié est calculé par l'aide pure `addMilestoneType`
 * (`src/core/studio-extras/milestone-type.ts`) puis transmis à `apply` : rien n'est enregistré avant « Enregistrer le brouillon ».
 */
import { useMemo, useState } from 'react';
import { addMilestoneType, MILESTONE_TYPE_NOTE, milestoneViewChoices } from '../../../core/studio-extras/milestone-type';
import { Button } from '../../components/ui';
import type { StudioDraftContext } from '../types';

export const MILESTONE_INSERT_TITLE = 'Type Jalon';
export const MILESTONE_INSERT_INTRO =
  'Ajoute un type « Jalon » : un point de repère daté du projet, avec un titre, une date, un responsable facultatif et deux statuts, « Prévu » et « Atteint ». La frise le dessine comme un point (losange) à sa date ; le calendrier le marque « Jalon ». Les jalons d’étape (décisions de passage) ne changent pas.';

export function MilestoneTypeInsert({ draft, apply }: StudioDraftContext) {
  const [open, setOpen] = useState(false);
  const choices = useMemo(() => milestoneViewChoices(draft), [draft]);
  const [picked, setPicked] = useState<Record<string, boolean>>({});
  const [done, setDone] = useState<string | null>(null);
  const isPicked = (key: string, suggested: boolean) => picked[key] ?? suggested;
  const viewKeys = choices.filter((c) => isPicked(c.key, c.suggested)).map((c) => c.key);
  const viewSignature = viewKeys.join('|');
  const result = useMemo(() => (open ? addMilestoneType(draft, viewKeys) : null), [open, draft, viewSignature]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <details className="complements-insert" data-milestone-type open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
      <summary>{MILESTONE_INSERT_TITLE}</summary>
      {open && (
        <div className="complements-body">
          <p className="muted small">{MILESTONE_INSERT_INTRO}</p>
          <p className="small">{MILESTONE_TYPE_NOTE}</p>
          {choices.length > 0 && (
            <fieldset className="complements-views">
              <legend className="small">Vues qui montreront les jalons</legend>
              {choices.map((c) => (
                <label key={c.key} className="complements-check small">
                  <input type="checkbox" checked={isPicked(c.key, c.suggested)} onChange={(e) => setPicked({ ...picked, [c.key]: e.target.checked })} />
                  <span>{c.label}</span>
                </label>
              ))}
            </fieldset>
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
            disabled={!result?.definition}
            onClick={() => {
              if (!result?.definition) return;
              const label = result.definition.objectTypes.at(-1)?.label ?? 'Jalon';
              apply(result.definition);
              setPicked({});
              setDone(`Type « ${label} » ajouté au brouillon. Enregistrez le brouillon pour le garder.`);
            }}
          >
            Ajouter le type Jalon au brouillon
          </Button>
          <p className="small" role="status" aria-live="polite">
            {done ?? ''}
          </p>
        </div>
      )}
    </details>
  );
}
