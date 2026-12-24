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

const CHANGE_FIELDS = [
  { key: 'delayField', id: 'delay', label: 'Impact sur le délai (jours de travail)', type: 'number' },
  { key: 'costField', id: 'cost', label: 'Impact sur le coût', type: 'number' },
  { key: 'urgencyField', id: 'urgency', label: 'Urgence (de la plus faible à la plus forte)', type: 'enum' },
  { key: 'dueField', id: 'due', label: 'Réponse attendue avant le', type: 'date' },
  { key: 'deciderField', id: 'decider', label: 'Qui décide', type: 'person' },
] as const;
type ChangeFieldKey = (typeof CHANGE_FIELDS)[number]['key'];

/** Bloc proposé à partir des choix de l'écran : seuls les types ayant au moins un champ choisi ; `null` si aucun. */
export function changesBlockOf(choices: readonly ChangeTypeConfig[]): ChangesConfig | null {
  const types = choices.filter((c) => CHANGE_FIELDS.some((f) => c[f.key])).map((c) => ({ typeKey: c.typeKey, ...Object.fromEntries(CHANGE_FIELDS.filter((f) => c[f.key]).map((f) => [f.key, c[f.key]])) }));
  if (types.length === 0) return null;
  return { types };
}

function initialChoices(draft: MethodDefinition): ChangeTypeConfig[] {
  const current = (draft.modules?.[CHANGES_MODULE_ID] as { types?: ChangeTypeConfig[] } | undefined)?.types ?? [];
  return draft.objectTypes
    .filter((t) => t.traits.includes('change'))
    .map((t) => {
      const c = Array.isArray(current) ? current.find((x) => x && x.typeKey === t.key) : undefined;
      return { typeKey: t.key, ...Object.fromEntries(CHANGE_FIELDS.map((f) => [f.key, c?.[f.key]])) };
    });
}

export function ChangesStudioInsert({ draft, apply }: StudioDraftContext) {
  const changeTypes = draft.objectTypes.filter((t) => t.traits.includes('change'));
  const [open, setOpen] = useState(false);
  const [choices, setChoices] = useState<ChangeTypeConfig[]>(() => initialChoices(draft));
  const [message, setMessage] = useState<string | null>(null);
  if (changeTypes.length === 0) return null;
  const hasBlock = draft.modules?.[CHANGES_MODULE_ID] !== undefined;
  const block = changesBlockOf(choices);
  const issues = block ? validateChangesConfig(block, draft).issues : [];
  const set = (typeKey: string, key: ChangeFieldKey, value: string) =>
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
            {CHANGE_FIELDS.map((f) => (
              <div key={f.key} className="studio-label">
                <label htmlFor={`changes-${f.id}-${t.key}`}>{f.label}</label>
                <select id={`changes-${f.id}-${t.key}`} value={c?.[f.key] ?? ''} onChange={(e) => set(t.key, f.key, e.target.value)}>
                  <option value="">— aucun —</option>
                  {fieldsOfType(draft, t.key, [f.type]).map((x) => (
                    <option key={x.key} value={x.key}>
                      {x.label}
                    </option>
                  ))}
                </select>
              </div>
            ))}
            {numbers.length === 0 && <p className="small muted">Ce type n’a aucun champ nombre : ajoutez-en un pour y porter un impact.</p>}
          </div>
        );
      })}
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
