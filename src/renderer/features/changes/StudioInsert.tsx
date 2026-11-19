/**
 * « Impacts des demandes de changement » dans le brouillon de méthode du Studio (BAO-15 ; emplacement `studioInserts`,
 * onglet des types d'éléments). La personne choisit, pour chaque type de trait `change`, le champ nombre de l'impact
 * sur le délai (jours de travail) et celui de l'impact sur le coût ; le bloc `modules.changes` est posé par
 * `setModuleBlock` (aide du Studio, lecture seule) et contrôlé par `validateChangesConfig` avant `apply`. Rien n'est
 * enregistré avant « Enregistrer le brouillon ». Aucune clé de champ n'est devinée : rien n'est choisi d'avance.
 */
import { useState } from 'react';
import { CHANGES_MODULE_ID, validateChangesConfig, type ChangesConfig, type ChangeTypeConfig } from '../../../core/changes/config';
import type { MethodDefinition } from '../../../core/contracts/method';
import { fieldsOfType, setModuleBlock } from '../../../core/studio/module-blocks';
import { Button } from '../../components/ui';
import type { StudioDraftContext } from '../types';

export const STUDIO_TITLE = 'Impacts des demandes de changement';
export const STUDIO_HELP = 'Champs nombre qui portent l’impact sur le délai (compté en jours de travail) et l’impact sur le coût de chaque type de demande de changement.';

/** Bloc proposé à partir des choix de l'écran : seuls les types ayant au moins un champ choisi ; `null` si aucun. */
export function changesBlockOf(choices: readonly ChangeTypeConfig[], budgetTypeKey: string): ChangesConfig | null {
  const types = choices.filter((c) => c.delayField || c.costField).map((c) => ({ typeKey: c.typeKey, ...(c.delayField ? { delayField: c.delayField } : {}), ...(c.costField ? { costField: c.costField } : {}) }));
  if (types.length === 0) return null;
  return { types, ...(budgetTypeKey ? { budgetTypeKey } : {}) };
}

function initialChoices(draft: MethodDefinition): ChangeTypeConfig[] {
  const current = (draft.modules?.[CHANGES_MODULE_ID] as { types?: ChangeTypeConfig[] } | undefined)?.types ?? [];
  return draft.objectTypes
    .filter((t) => t.traits.includes('change'))
    .map((t) => {
      const c = Array.isArray(current) ? current.find((x) => x && x.typeKey === t.key) : undefined;
      return { typeKey: t.key, delayField: c?.delayField, costField: c?.costField };
    });
}

export function ChangesStudioInsert({ draft, apply }: StudioDraftContext) {
  const changeTypes = draft.objectTypes.filter((t) => t.traits.includes('change'));
  const [open, setOpen] = useState(false);
  const [choices, setChoices] = useState<ChangeTypeConfig[]>(() => initialChoices(draft));
  const [budget, setBudget] = useState<string>(() => ((draft.modules?.[CHANGES_MODULE_ID] as { budgetTypeKey?: string } | undefined)?.budgetTypeKey ?? ''));
  const [message, setMessage] = useState<string | null>(null);
  if (changeTypes.length === 0) return null;
  const hasBlock = draft.modules?.[CHANGES_MODULE_ID] !== undefined;
  const costTypes = draft.objectTypes.filter((t) => t.traits.includes('cost'));
  const block = changesBlockOf(choices, budget);
  const issues = block ? validateChangesConfig(block, draft).issues : [];
  const set = (typeKey: string, key: 'delayField' | 'costField', value: string) =>
    setChoices((all) => all.map((c) => (c.typeKey === typeKey ? { ...c, [key]: value || undefined } : c)));
  if (!open) {
    return (
      <div className="changes-studio" data-testid="changes-studio">
        <Button
          onClick={() => {
            setChoices(initialChoices(draft));
            setMessage(null);
            setOpen(true);
          }}
        >
          {STUDIO_TITLE}…
        </Button>
        <span className="small muted"> {hasBlock ? 'réglés pour ce brouillon' : 'non réglés'}</span>
      </div>
    );
  }
  return (
    <fieldset className="changes-studio card" data-testid="changes-studio">
      <legend>{STUDIO_TITLE}</legend>
      <p className="small muted">{STUDIO_HELP}</p>
      {changeTypes.map((t) => {
        const numbers = fieldsOfType(draft, t.key, ['number']);
        const c = choices.find((x) => x.typeKey === t.key);
        return (
          <div key={t.key} className="changes-studio-type" data-type={t.key}>
            <strong>{t.label}</strong>
            <div className="studio-label">
              <label htmlFor={`changes-delay-${t.key}`}>Impact sur le délai (jours de travail)</label>
              <select id={`changes-delay-${t.key}`} value={c?.delayField ?? ''} onChange={(e) => set(t.key, 'delayField', e.target.value)}>
                <option value="">— aucun —</option>
                {numbers.map((f) => (
                  <option key={f.key} value={f.key}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="studio-label">
              <label htmlFor={`changes-cost-${t.key}`}>Impact sur le coût</label>
              <select id={`changes-cost-${t.key}`} value={c?.costField ?? ''} onChange={(e) => set(t.key, 'costField', e.target.value)}>
                <option value="">— aucun —</option>
                {numbers.map((f) => (
                  <option key={f.key} value={f.key}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>
            {numbers.length === 0 && <p className="small muted">Ce type n’a aucun champ nombre : ajoutez-en un pour y porter un impact.</p>}
          </div>
        );
      })}
      {costTypes.length > 0 && (
        <div className="studio-label">
          <label htmlFor="changes-budget-type">Ligne budgétaire où reporter un impact sur le coût (facultatif)</label>
          <select id="changes-budget-type" value={budget} onChange={(e) => setBudget(e.target.value)}>
            <option value="">— aucune —</option>
            {costTypes.map((t) => (
              <option key={t.key} value={t.key}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
      )}
      {issues.length > 0 && (
        <ul className="small text-danger" role="alert">
          {issues.map((i, n) => (
            <li key={n}>{i.message}</li>
          ))}
        </ul>
      )}
      {!block && <p className="small muted">Choisissez au moins un champ pour régler les impacts.</p>}
      {message && (
        <p className="small" role="status">
          {message}
        </p>
      )}
      <div className="changes-studio-actions">
        <Button
          variant="primary"
          disabled={!block || issues.length > 0}
          onClick={() => {
            apply(setModuleBlock(draft, CHANGES_MODULE_ID, block));
            setMessage('Réglage appliqué au brouillon (à enregistrer).');
          }}
        >
          Appliquer au brouillon
        </Button>
        {hasBlock && (
          <Button
            onClick={() => {
              apply(setModuleBlock(draft, CHANGES_MODULE_ID, undefined));
              setMessage('Réglage retiré du brouillon (à enregistrer).');
            }}
          >
            Retirer le réglage
          </Button>
        )}
        <Button variant="ghost" onClick={() => setOpen(false)}>
          Fermer
        </Button>
      </div>
    </fieldset>
  );
}
