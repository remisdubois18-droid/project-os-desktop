/** Exemple modifiable de l'espace « Suites du projet » (D-793) : un type neutre, aucune règle d'une organisation. */
import type { MethodDefinition, ObjectTypeDef, WorkflowDef } from '../contracts/method';
import { resolveProcurementConfig } from '../procurement/config';
import { addExampleType } from '../studio/example-type';
import { FOLLOWUPS_MODULE_ID, type FollowupsConfig } from './config';

const FOLLOWUP_FLOW: WorkflowDef = {
  key: 'cycle_suite',
  label: 'Suivi des suites',
  initial: 'a_suivre',
  states: [
    { key: 'a_suivre', label: 'À suivre', category: 'todo' },
    { key: 'terminee', label: 'Terminée', category: 'done' },
    { key: 'sans_suite', label: 'Sans suite', category: 'cancelled' },
  ],
};

const followupTypeDef = (): ObjectTypeDef => ({
  key: 'suite',
  label: 'Suite',
  pluralLabel: 'Suites',
  refPrefix: 'SU',
  titleLabel: 'À suivre',
  description: 'Ce qui reste à surveiller une fois le projet clôturé : une garantie, un contrat, une réserve, un résultat à mesurer.',
  traits: [],
  fields: [
    {
      key: 'nature',
      label: 'Nature',
      type: 'enum',
      options: [
        { key: 'garantie', label: 'Garantie' },
        { key: 'contrat', label: 'Contrat' },
        { key: 'reserve', label: 'Réserve' },
        { key: 'somme', label: 'Somme à rendre' },
        { key: 'preuve', label: 'Preuve à renouveler' },
        { key: 'resultat', label: 'Résultat à mesurer' },
        { key: 'autre', label: 'Autre' },
      ],
    },
    { key: 'echeance', label: 'Échéance', type: 'date' },
    { key: 'suivi_par', label: 'Responsable', type: 'person' },
    { key: 'detail', label: 'Détail', type: 'longtext' },
    { key: 'attendu', label: 'Résultat attendu', type: 'text', description: 'Exemple : « Délai de traitement réduit de moitié ».', visibleWhen: { op: 'eq', field: 'nature', value: 'resultat' } },
    { key: 'constate', label: 'Ce qui a été constaté', type: 'longtext' },
  ],
  roles: { due: 'echeance', assignee: 'suivi_par', description: 'detail' },
});

/** Ajoute l'exemple à une copie de la définition ; un bloc existant est gardé tel quel. */
export function withRecommendedFollowups(def: MethodDefinition): MethodDefinition {
  if (def.modules?.[FOLLOWUPS_MODULE_ID] !== undefined) return def;
  const out: MethodDefinition = structuredClone(def);
  // Fins de garantie que la méthode écrit déjà ailleurs que sur le matériel remis.
  const equipment = new Set((resolveProcurementConfig(out).config?.equipment ?? []).map((e) => e.typeKey));
  const dates = out.objectTypes.filter((t) => !equipment.has(t.key)).flatMap((t) => t.fields.filter((f) => f.type === 'date' && /garantie/i.test(f.label) && !/retenue/i.test(f.label)).slice(0, 1).map((f) => ({ typeKey: t.key, dateField: f.key })));
  const typeKey = addExampleType(out, followupTypeDef(), FOLLOWUP_FLOW);
  const block: FollowupsConfig = { typeKey, kindField: 'nature', expectedField: 'attendu', outcomeField: 'constate', ...(dates.length > 0 ? { dates } : {}), noticeDays: 30 };
  out.modules = { ...(out.modules ?? {}), [FOLLOWUPS_MODULE_ID]: block };
  return out;
}
