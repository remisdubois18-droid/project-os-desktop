/** « Remise et validation des livrables » dans le brouillon du Studio (D-574) : pose ou retire le bloc `modules.deliverables`. */
import { DELIVERABLES_MODULE_ID, validateDeliverablesConfig, type DeliverableTypeConfig } from '../../../core/deliverables/config';
import type { MethodDefinition } from '../../../core/contracts/method';
import { findWorkflow, typesWithTrait } from '../../../core/domain/method-model';
import { fieldsOfType, setModuleBlock } from '../../../core/studio/module-blocks';
import { Button } from '../../components/ui';
import type { StudioDraftContext } from '../types';

const blockTypes = (draft: MethodDefinition): DeliverableTypeConfig[] => {
  const types = (draft.modules?.[DELIVERABLES_MODULE_ID] as { types?: DeliverableTypeConfig[] } | undefined)?.types;
  return Array.isArray(types) ? types : [];
};

/** Départ proposé : premier statut terminé, dernier statut ouvert avant lui, premier statut ouvert ; `null` si le suivi n'en a pas assez. */
export function newDeliverableConfig(draft: MethodDefinition, typeKey: string): DeliverableTypeConfig | null {
  const states = findWorkflow(draft, typeKey)?.states ?? [];
  const open = states.filter((s) => s.category === 'todo' || s.category === 'active');
  const accepted = states.find((s) => s.category === 'done');
  if (open.length < 2 || !accepted) return null;
  return { typeKey, submittedState: open.at(-1)!.key, acceptedState: accepted.key, reworkState: open.at(-2)!.key };
}

export function withDeliverableConfig(draft: MethodDefinition, typeKey: string, cfg: DeliverableTypeConfig | null): MethodDefinition {
  const rest = blockTypes(draft).filter((t) => t.typeKey !== typeKey);
  const types = cfg ? [...rest, cfg] : rest;
  return setModuleBlock(draft, DELIVERABLES_MODULE_ID, types.length ? { types } : undefined);
}

export function DeliverablesStudioInsert({ draft, apply }: StudioDraftContext) {
  const types = typesWithTrait(draft, 'deliverable');
  const block = draft.modules?.[DELIVERABLES_MODULE_ID];
  if (types.length === 0 && block === undefined) return null;
  const issues = block === undefined ? [] : validateDeliverablesConfig(block, draft).issues;
  return (
    <fieldset className="card" data-testid="deliverables-studio">
      <legend>Remise et validation des livrables</legend>
      {types.map((t) => {
        const cfg = blockTypes(draft).find((c) => c.typeKey === t.key);
        const start = newDeliverableConfig(draft, t.key);
        const states = findWorkflow(draft, t.key)?.states ?? [];
        const set = (key: keyof DeliverableTypeConfig, value: string) => {
          const { [key]: _, ...rest } = cfg!;
          apply(withDeliverableConfig(draft, t.key, (value ? { ...rest, [key]: value } : rest) as DeliverableTypeConfig));
        };
        const choice = (key: keyof DeliverableTypeConfig, label: string, options: { key: string; label: string }[], optional: boolean) => (
          <div className="studio-label" key={key}>
            <label htmlFor={`deliverables-${key}-${t.key}`}>{label}</label>
            <select id={`deliverables-${key}-${t.key}`} value={cfg![key] ?? ''} onChange={(e) => set(key, e.target.value)}>
              {optional && <option value="">— aucun —</option>}
              {options.map((o) => (
                <option key={o.key} value={o.key}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
        );
        return (
          <div key={t.key}>
            <label className="checkbox">
              <input type="checkbox" checked={!!cfg} disabled={!cfg && !start} onChange={(e) => apply(withDeliverableConfig(draft, t.key, e.target.checked ? start : null))} /> Remettre et valider les « {t.pluralLabel} »
            </label>
            {!cfg && !start && <p className="small muted">Le suivi de ce type doit avoir deux statuts ouverts et un statut terminé.</p>}
            {cfg && (
              <>
                {choice('submittedState', 'Statut « remis, à valider »', states, false)}
                {choice('acceptedState', 'Statut « validé »', states, false)}
                {choice('reworkState', 'Statut « à reprendre »', states, false)}
                {choice('acceptorField', 'Qui valide', fieldsOfType(draft, t.key, ['person']), true)}
                {choice('criteriaField', 'Critères de validation', fieldsOfType(draft, t.key, ['text', 'longtext']), true)}
              </>
            )}
          </div>
        );
      })}
      {issues.length > 0 && (
        <>
          <ul className="small text-danger" role="alert">
            {issues.map((i, n) => (
              <li key={n}>{i.message}</li>
            ))}
          </ul>
          <Button onClick={() => apply(setModuleBlock(draft, DELIVERABLES_MODULE_ID, undefined))}>Retirer le réglage</Button>
        </>
      )}
    </fieldset>
  );
}
