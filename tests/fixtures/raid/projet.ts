/**
 * Projet d'essai du module RAID (BAO-11) : méthode « simple 1.3.0 » + exemple Risques + exemple « Problème », champs de
 * revue et de résiduel sur le risque, champ « pourquoi » sur la décision ; quinze éléments écrits à la main.
 */
import type { Item } from '../../../src/core/contracts/entities';
import type { MethodDefinition } from '../../../src/core/contracts/method';
import { simpleMethod_1_3_0 } from '../../../src/core/methods/builtin/simple-1.3.0';
import { withProblemExample } from '../../../src/core/raid/recommended';
import { withRecommendedRisks } from '../../../src/core/risks/recommended';

const PROB = [
  { key: 'rare', label: 'Rare' },
  { key: 'possible', label: 'Possible' },
  { key: 'probable', label: 'Probable' },
  { key: 'quasi_certain', label: 'Quasi certain' },
];
const IMPACT = [
  { key: 'faible', label: 'Faible' },
  { key: 'modere', label: 'Modéré' },
  { key: 'fort', label: 'Fort' },
  { key: 'critique', label: 'Critique' },
];

/** Méthode d'essai, sans bloc `modules.raid` si `raid` est faux. */
export function raidMethod(raid: boolean | Record<string, unknown> = true): MethodDefinition {
  const def = withProblemExample(withRecommendedRisks(structuredClone(simpleMethod_1_3_0))).definition!;
  const risk = def.objectTypes.find((t) => t.key === 'risque')!;
  risk.fields.push(
    { key: 'prochaine_revue', label: 'Prochaine revue', type: 'date' },
    { key: 'derniere_revue', label: 'Dernière revue', type: 'date' },
    { key: 'probabilite_residuelle', label: 'Probabilité résiduelle', type: 'enum', options: structuredClone(PROB) },
    { key: 'impact_residuel', label: 'Impact résiduel', type: 'enum', options: structuredClone(IMPACT) },
  );
  def.objectTypes.find((t) => t.key === 'decision')!.fields.push({ key: 'pourquoi', label: 'Pourquoi', type: 'longtext' });
  const modules = { ...(def.modules ?? {}) };
  if (raid === false) delete modules.raid;
  else if (raid !== true) modules.raid = raid;
  def.modules = modules;
  return def;
}

let n = 0;
export function item(typeKey: string, ref: string, title: string, state: string | null, fields: Record<string, unknown> = {}, extra: Partial<Item> = {}): Item {
  n++;
  return {
    id: `id-${ref}`,
    projectId: 'p1',
    typeKey,
    ref,
    title,
    state,
    fields: fields as Item['fields'],
    phase: null,
    origin: { kind: 'manual' } as Item['origin'],
    createdAt: '2026-11-01T08:00:00.000Z',
    createdBy: 'Essai',
    updatedAt: '2026-11-01T08:00:00.000Z',
    updatedBy: 'Essai',
    rev: n,
    deletedAt: null,
    ...extra,
  };
}

/** Quinze éléments : 4 risques, 3 problèmes, 2 décisions, 4 actions, 1 réunion, 1 action supprimée. */
export function raidItems(): Item[] {
  return [
    item('risque', 'RQ-1', 'Retard de livraison', 'identifie', { proprietaire: 'Alice', echeance_traitement: '2026-12-10', probabilite: 'probable', impact: 'fort', criticite: 9 }),
    item('risque', 'RQ-2', 'Départ d’un expert', 'en_traitement', { proprietaire: 'Bob', echeance_traitement: '2026-11-25', probabilite: 'rare', impact: 'critique', criticite: 4 }),
    item('risque', 'RQ-3', 'Budget incertain', 'clos', { echeance_traitement: '2026-10-01' }),
    item('risque', 'RQ-4', 'Météo', 'identifie', {}),
    item('probleme', 'PB-1', 'Matériau non conforme', 'ouvert', { responsable: 'Carla', echeance: '2026-11-30' }),
    item('probleme', 'PB-2', 'Accès au chantier', 'resolu', { echeance: '2026-11-01' }),
    item('probleme', 'PB-3', 'Grue en panne', 'en_cours', {}),
    item('decision', 'D-1', 'Choix du fournisseur', 'a_instruire', { decideur: 'Alice', date_decision: '2026-11-28' }),
    item('decision', 'D-2', 'Report de la réception', 'prise', { date_decision: '2026-11-05' }),
    item('action', 'A-1', 'Relancer le fournisseur', 'a_faire', { responsable: 'Bob', echeance: '2026-11-26', priorite: 'haute' }),
    item('action', 'A-2', 'Commander la grue', 'en_cours', { echeance: '2026-12-01' }),
    item('action', 'A-3', 'Vérifier l’accès', 'terminee', { echeance: '2026-10-20' }),
    item('action', 'A-10', 'Préparer la réunion', 'bloquee', {}),
    item('reunion', 'R-1', 'Comité de pilotage', 'planifiee', { date_reunion: '2026-11-27' }),
    item('action', 'A-5', 'Action supprimée', 'a_faire', { echeance: '2026-11-20' }, { deletedAt: '2026-11-02T08:00:00.000Z' }),
  ];
}
