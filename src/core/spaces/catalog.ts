/**
 * Espaces qu'un projet en cours peut recevoir (D-783). Une entrée par espace ; un module nouveau ajoute la sienne ici, avec une
 * fonction pure qui complète une définition sans rien remplacer. L'ordre compte : il est celui de l'écran et celui de l'ajout
 * (le budget avant les achats, pour que les pièces d'achat désignent leur ligne).
 */
import { AGILE_MODULE_ID } from '../agile/config';
import { ANALYSES_MODULE_ID, analysesTabAvailable, withAnalysesTab } from '../analyses/config';
import { CHANGES_MODULE_ID } from '../changes/config';
import type { MethodDefinition, ObjectTypeDef } from '../contracts/method';
import { withRecommendedDocuments } from '../documents/recommended';
import { withRecommendedFinance } from '../finance/recommended';
import { phasesMethod } from '../methods/builtin';
import { agile_1_5_0 } from '../methods/library/agile-1.5.0';
import { withRecommendedProcurement } from '../procurement/recommended';
import { QUALITY_MODULE_ID } from '../quality/config';
import { RAID_MODULE_ID } from '../raid/config';
import { withAssumptionExample, withProblemExample } from '../raid/recommended';
import { withRecommendedRisks } from '../risks/recommended';
import { withRecommendedStakeholders } from '../stakeholders/recommended';
import { uniqueFieldKey } from '../studio/editing';
import { graftBlock, graftTypes } from './graft';

/** L'ajout ne peut pas se faire : la phrase dit pourquoi. */
export interface SpaceRefusal {
  refusal: string;
}

export interface ProjectSpace {
  id: string;
  /** Nom montré, le même que la rubrique du projet. */
  label: string;
  /** Une phrase : ce que l'espace permet de faire. */
  purpose: string;
  isPresent: (def: MethodDefinition, methodKey: string) => boolean;
  /** Définition complétée (copie). Rien de même clé n'est remplacé. */
  add: (def: MethodDefinition) => MethodDefinition | SpaceRefusal;
}

/** La clé est prise : la personne règle elle-même ce type dans Méthodes. */
export function alreadyThere(label: string): string {
  return `La méthode a déjà un type « ${label} », réglé autrement : ajoutez cet espace dans Méthodes.`;
}

type Trait = ObjectTypeDef['traits'][number];
const hasTrait = (trait: Trait) => (def: MethodDefinition) => def.objectTypes.some((t) => t.traits.includes(trait));

/** Partie d'un réglage de la « Méthode par phases ». */
function phasesBlock(id: string): Record<string, unknown> {
  return phasesMethod.modules![id] as Record<string, unknown>;
}

function partOf(def: MethodDefinition, id: string, part: string): unknown {
  return (def.modules?.[id] as Record<string, unknown> | undefined)?.[part];
}

const QUALITY_TYPES = { tests: 'cas_de_test', campaigns: 'campagne', executions: 'execution', anomalies: 'anomalie', reserves: 'reserve' } as const;

/** Recette : une méthode qui ne suit que ses réserves garde leur type et reçoit le reste. */
function withQuality(def: MethodDefinition): MethodDefinition {
  const missing = Object.entries(QUALITY_TYPES).filter(([role]) => partOf(def, QUALITY_MODULE_ID, role) === undefined);
  const parts = Object.fromEntries(missing.map(([role]) => [role, phasesBlock(QUALITY_MODULE_ID)[role]]));
  return graftBlock(graftTypes(def, phasesMethod, missing.map(([, type]) => type)), QUALITY_MODULE_ID, parts);
}

/** Problèmes : le type « Problème » que la méthode a déjà est repris tel quel ; sinon, celui de l'exemple est ajouté. */
function withProblems(def: MethodDefinition): MethodDefinition | SpaceRefusal {
  if (def.objectTypes.some((t) => t.key === 'probleme' && t.workflow)) return graftBlock(def, RAID_MODULE_ID, { problems: [{ typeKey: 'probleme' }] });
  const r = withProblemExample(def);
  return r.definition ?? { refusal: r.refusal! };
}

/** Hypothèses : le statut « invalidée » doit être désigné, donc un type déjà là se règle dans Méthodes. */
function withAssumptions(def: MethodDefinition): MethodDefinition | SpaceRefusal {
  const own = def.objectTypes.find((t) => t.key === 'hypothese');
  if (own) return { refusal: alreadyThere(own.label) };
  const r = withAssumptionExample(def);
  return r.definition ?? { refusal: r.refusal! };
}

/** Sprints : le premier type d'action de la méthode reçoit ses points et son sprint. */
function withSprints(def: MethodDefinition): MethodDefinition | SpaceRefusal {
  const own = def.objectTypes.find((t) => t.key === 'iteration');
  if (own) return { refusal: alreadyThere(own.label) };
  const out = graftTypes(def, agile_1_5_0, ['iteration']);
  const action = out.objectTypes.find((t) => t.traits.includes('action') && t.workflow);
  if (!action) return { refusal: 'La méthode n’a aucun type d’action avec des statuts : il en faut un pour remplir un sprint.' };
  const pointsField = uniqueFieldKey('Points', action.fields);
  action.fields.push({ key: pointsField, label: 'Points', type: 'number', min: 0, description: 'Effort relatif estimé par l’équipe. Exemple : 3.' });
  const sprintField = uniqueFieldKey('Itération', action.fields);
  action.fields.push({ key: sprintField, label: 'Itération', type: 'reference', refType: 'iteration' });
  return graftBlock(out, AGILE_MODULE_ID, { sprintType: 'iteration', items: [{ typeKey: action.key, pointsField, sprintField }], unit: 'points', velocityWindow: 3 });
}

export const PROJECT_SPACES: readonly ProjectSpace[] = [
  {
    id: 'budget',
    label: 'Budget',
    purpose: 'Suivre les dépenses prévues, commandées et payées.',
    isPresent: hasTrait('cost'),
    add: withRecommendedFinance,
  },
  {
    id: 'procurement',
    label: 'Marchés et achats',
    purpose: 'Suivre les fournisseurs, les marchés, les devis, les commandes et les factures.',
    isPresent: (def) => def.modules?.procurement !== undefined,
    add: withRecommendedProcurement,
  },
  {
    id: 'quality',
    label: 'Recette',
    purpose: 'Vérifier ce qui est livré : cas de test, campagnes, anomalies et réserves.',
    isPresent: (def) => ['requirements', 'tests', 'campaigns'].some((part) => partOf(def, QUALITY_MODULE_ID, part) !== undefined),
    add: withQuality,
  },
  {
    id: 'deliverables',
    label: 'Livrables',
    purpose: 'Suivre ce que le projet doit remettre, et qui le valide.',
    isPresent: hasTrait('deliverable'),
    add: (def) => graftBlock(graftTypes(def, phasesMethod, ['livrable']), 'deliverables', phasesBlock('deliverables')),
  },
  {
    id: 'changes',
    label: 'Changements',
    purpose: 'Instruire les demandes de changement et leur effet sur le délai et le coût.',
    isPresent: hasTrait('change'),
    add: (def) => graftBlock(graftTypes(def, phasesMethod, ['changement']), CHANGES_MODULE_ID, phasesBlock(CHANGES_MODULE_ID)),
  },
  {
    id: 'risks',
    label: 'Risques',
    purpose: 'Noter ce qui pourrait arriver, sa gravité et ce qui est prévu.',
    isPresent: hasTrait('risk'),
    add: withRecommendedRisks,
  },
  {
    id: 'problems',
    label: 'Problèmes',
    purpose: 'Suivre ce qui gêne déjà le projet, jusqu’à sa résolution.',
    isPresent: (def) => partOf(def, RAID_MODULE_ID, 'problems') !== undefined,
    add: withProblems,
  },
  {
    id: 'assumptions',
    label: 'Hypothèses',
    purpose: 'Suivre ce que le projet tient pour vrai et qui reste à vérifier.',
    isPresent: (def) => partOf(def, RAID_MODULE_ID, 'assumptions') !== undefined,
    add: withAssumptions,
  },
  {
    id: 'decisions',
    label: 'Décisions',
    purpose: 'Garder les décisions prises, leur raison et leurs conséquences.',
    isPresent: hasTrait('decision'),
    add: (def) => graftBlock(graftTypes(def, phasesMethod, ['decision']), RAID_MODULE_ID, { decisions: phasesBlock(RAID_MODULE_ID).decisions }),
  },
  {
    id: 'meetings',
    label: 'Réunions',
    purpose: 'Préparer les réunions et rédiger leurs comptes rendus.',
    isPresent: hasTrait('meeting'),
    add: (def) => graftTypes(def, phasesMethod, ['reunion']),
  },
  {
    id: 'documents',
    label: 'Documents',
    purpose: 'Ranger les documents du projet et garder leurs versions.',
    isPresent: hasTrait('document'),
    add: withRecommendedDocuments,
  },
  {
    id: 'stakeholders',
    label: 'Parties prenantes',
    purpose: 'Savoir qui est concerné, avec quel poids, et comment l’informer.',
    isPresent: (def) => def.modules?.stakeholders !== undefined,
    add: withRecommendedStakeholders,
  },
  {
    id: AGILE_MODULE_ID,
    label: 'Suivi des sprints',
    purpose: 'Répartir les actions par sprint et suivre les points terminés.',
    isPresent: (def) => def.modules?.[AGILE_MODULE_ID] !== undefined,
    add: withSprints,
  },
  {
    id: ANALYSES_MODULE_ID,
    label: 'Analyses',
    purpose: 'Comparer des options, chercher des causes, étudier un impact.',
    isPresent: (def, methodKey) => analysesTabAvailable({ methodKey, modules: def.modules, hasData: false }),
    add: (def) => withAnalysesTab(def, true),
  },
];
