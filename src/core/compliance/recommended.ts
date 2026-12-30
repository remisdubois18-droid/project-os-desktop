/**
 * Exemple modifiable de l'espace « Exigences et preuves » (D-799) : types neutres, aucune règle d'une organisation. Un type d'exigences déjà
 * réglé dans la recette est repris, avec les champs de contrôle qui lui manquent ; aucun élément existant n'est remplacé.
 */
import type { FieldDef, MethodDefinition, ObjectTypeDef, WorkflowDef } from '../contracts/method';
import { resolveQualityConfig } from '../quality/config';
import { addExampleType, endAfterStart } from '../studio/example-type';
import { uniqueFieldKey } from '../studio/editing';
import { COMPLIANCE_MODULE_ID, type ComplianceConfig } from './config';

const REQUIREMENT_FLOW: WorkflowDef = {
  key: 'cycle_exigence',
  label: 'Suivi d’une exigence',
  initial: 'a_satisfaire',
  states: [
    { key: 'a_satisfaire', label: 'À satisfaire', category: 'todo' },
    { key: 'satisfaite', label: 'Satisfaite', category: 'done' },
    { key: 'sans_objet', label: 'Sans objet', category: 'cancelled' },
  ],
};
const PROOF_FLOW: WorkflowDef = {
  key: 'cycle_preuve',
  label: 'Suivi d’une preuve',
  initial: 'a_obtenir',
  states: [
    { key: 'a_obtenir', label: 'À obtenir', category: 'todo' },
    { key: 'a_verifier', label: 'À vérifier', category: 'active' },
    { key: 'acceptee', label: 'Acceptée', category: 'done' },
    { key: 'refusee', label: 'Refusée', category: 'cancelled' },
  ],
};
const CHECK_FIELDS: FieldDef[] = [
  { key: 'dernier_controle', label: 'Dernier contrôle', type: 'date', description: 'Jour où une personne a vérifié que l’exigence est toujours respectée.' },
  { key: 'controle_mois', label: 'Contrôle tous les (mois)', type: 'number', min: 1, max: 600, description: 'Vide : pas de contrôle régulier.' },
  { key: 'prochain_controle', label: 'Prochain contrôle', type: 'date' },
];

const NEEDED_FIELD: FieldDef = { key: 'preuves_demandees', label: 'Nombre de preuves demandées', type: 'number', min: 1, max: 50, description: 'Preuves valables en même temps. Vide : une seule suffit.' };

const requirementType = (): ObjectTypeDef => ({
  key: 'exigence',
  label: 'Exigence',
  pluralLabel: 'Exigences',
  refPrefix: 'EX',
  titleLabel: 'Exigence',
  description: 'Ce que le projet doit respecter : une loi, une norme, un contrat, une règle interne.',
  traits: [],
  fields: [
    { key: 'origine', label: 'Origine', type: 'text', description: 'Texte, norme ou contrat qui la demande.' },
    { key: 'detail', label: 'Détail', type: 'longtext' },
    { key: 'responsable', label: 'Responsable', type: 'person' },
    ...structuredClone(CHECK_FIELDS),
    { ...NEEDED_FIELD },
  ],
  roles: { assignee: 'responsable', description: 'detail' },
});

const proofType = (requirementType: string): ObjectTypeDef => ({
  key: 'preuve',
  label: 'Preuve',
  pluralLabel: 'Preuves',
  refPrefix: 'PR',
  titleLabel: 'Nom',
  description: 'Certificat, attestation, assurance, habilitation ou procès-verbal, avec sa date de fin de validité.',
  traits: [],
  fields: [
    { key: 'exigences', label: 'Exigences couvertes', type: 'references', refType: requirementType, description: 'Vide : la preuve se suit seule, comme une assurance.' },
    { key: 'attendue_le', label: 'Attendue pour le', type: 'date' },
    { key: 'valable_du', label: 'Valable du', type: 'date' },
    { key: 'valable_au', label: 'Valable jusqu’au', type: 'date', description: 'Dernier jour de validité. Vide : valable sans limite.' },
    { key: 'preavis_jours', label: 'Prévenir avant la fin (jours)', type: 'number', min: 0, max: 3650, description: 'Vide : le préavis de la méthode.' },
    { key: 'fichier', label: 'Fichier', type: 'file' },
    { key: 'responsable', label: 'Responsable', type: 'person' },
    { key: 'remplace', label: 'Remplace', type: 'reference', refType: 'preuve', description: 'Ancienne preuve dont celle-ci prend la suite.' },
    { key: 'remarques', label: 'Remarques', type: 'longtext' },
  ],
  roles: { due: 'attendue_le', assignee: 'responsable', description: 'remarques' },
  rules: [endAfterStart('valable_du', 'valable_au', 'La fin de validité ne peut pas précéder son début.')],
});

/** Ajoute l'exemple à une copie de la définition ; un bloc existant est gardé tel quel. */
export function withRecommendedCompliance(def: MethodDefinition): MethodDefinition {
  if (def.modules?.[COMPLIANCE_MODULE_ID] !== undefined) return def;
  const out: MethodDefinition = structuredClone(def);
  const known = resolveQualityConfig(out).config?.requirements?.typeKey;
  const reused = out.objectTypes.find((t) => t.key === known);
  const checks = new Map(CHECK_FIELDS.map((f) => [f.key, f.key]));
  if (reused) {
    for (const f of [...CHECK_FIELDS, NEEDED_FIELD]) {
      if (reused.fields.some((x) => x.key === f.key && x.type === f.type)) continue;
      const key = uniqueFieldKey(f.label, reused.fields);
      checks.set(f.key, key);
      reused.fields.push({ ...structuredClone(f), key });
    }
  }
  // Un contrôle à refaire a besoin d'une personne : l'exigence reprise reçoit un responsable si elle n'en a pas (D-870).
  if (reused && !reused.roles?.assignee) {
    const key = uniqueFieldKey('Responsable', reused.fields);
    reused.fields.push({ key, label: 'Responsable', type: 'person' });
    reused.roles = { ...reused.roles, assignee: key };
  }
  const reqKey = reused?.key ?? addExampleType(out, requirementType(), REQUIREMENT_FLOW);
  const proofKey = addExampleType(out, proofType(reqKey), PROOF_FLOW);
  out.objectTypes.find((t) => t.key === proofKey)!.fields.find((f) => f.key === 'remplace')!.refType = proofKey;
  const block: ComplianceConfig = {
    requirements: { typeKey: reqKey, nextCheckField: checks.get('prochain_controle')!, lastCheckField: checks.get('dernier_controle')!, everyMonthsField: checks.get('controle_mois')!, proofsNeededField: checks.get(NEEDED_FIELD.key) ?? NEEDED_FIELD.key },
    proofs: [
      { typeKey: proofKey, requirementField: 'exigences', endField: 'valable_au', startField: 'valable_du', noticeDaysField: 'preavis_jours', fileField: 'fichier', replacesField: 'remplace' },
    ],
    noticeDays: 30,
  };
  out.modules = { ...(out.modules ?? {}), [COMPLIANCE_MODULE_ID]: block };
  return out;
}
