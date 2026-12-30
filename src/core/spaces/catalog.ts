/**
 * Espaces qu'un projet en cours peut recevoir (D-783). Une entrée par espace ; un module nouveau ajoute la sienne ici, avec une
 * fonction pure qui complète une définition sans rien remplacer. L'ordre compte : il est celui de l'écran et celui de l'ajout
 * (le budget avant les achats, pour que les pièces d'achat désignent leur ligne ; les documents avant les réserves, pour leur plan).
 */
import { AGILE_MODULE_ID } from '../agile/config';
import { ANALYSES_MODULE_ID, analysesTabAvailable, withAnalysesTab } from '../analyses/config';
import { BOOKINGS_MODULE_ID } from '../bookings';
import { CHANGES_MODULE_ID } from '../changes/config';
import { COMPLIANCE_MODULE_ID } from '../compliance/config';
import { withRecommendedCompliance } from '../compliance/recommended';
import type { MethodDefinition, ObjectTypeDef } from '../contracts/method';
import { withRecommendedDocuments } from '../documents/recommended';
import { GUESTS_MODULE_ID } from '../guests/config';
import { momentTypeOf, withRecommendedGuests } from '../guests/recommended';
import { FINANCE_MODULE_ID } from '../finance/config';
import { RECOMMENDED_LOAD_FIELD, recommendedFinanceBlock, withRecommendedFinance } from '../finance/recommended';
import { FOLLOWUPS_MODULE_ID } from '../followups/config';
import { withRecommendedFollowups } from '../followups/recommended';
import { INCOME_MODULE_ID } from '../income/config';
import { withRecommendedIncome } from '../income/recommended';
import { phasesMethod } from '../methods/builtin';
import { agile_1_5_0 } from '../methods/library/agile-1.5.0';
import { resolveProcurementConfig } from '../procurement/config';
import { withRecommendedProcurement } from '../procurement/recommended';
import { hasPayments, hasReceipts, withRecommendedPayments, withRecommendedReceipts } from '../procurement/recommended-follow-up';
import { QUALITY_MODULE_ID, resolveQualityConfig } from '../quality/config';
import { RAID_MODULE_ID } from '../raid/config';
import { withAssumptionExample, withProblemExample } from '../raid/recommended';
import { withRecommendedRisks } from '../risks/recommended';
import { ROLLOUT_MODULE_ID } from '../rollout/config';
import { withRecommendedRollout } from '../rollout/recommended';
import { RUNSHEETS_MODULE_ID, withRunsheets } from '../runsheets/model';
import { withRecommendedStakeholders } from '../stakeholders/recommended';
import { uniqueFieldKey } from '../studio/editing';
import { setModuleBlock } from '../studio/module-blocks';
import { TRAINING_MODULE_ID } from '../training/config';
import { withRecommendedTraining } from '../training/recommended';
import { SITELOG_MODULE_ID } from '../sitelog/config';
import { withRecommendedSitelog } from '../sitelog/recommended';
import { resolveVisitsConfig, VISITS_MODULE_ID } from '../visits/config';
import { withRecommendedVisits } from '../visits/recommended';
import { graftBlock, graftTypes, statesAlreadyThere, typeAlreadyThere } from './graft';

/** L'ajout ne peut pas se faire : la phrase dit pourquoi. */
export interface SpaceRefusal {
  refusal: string;
}

export interface ProjectSpace {
  id: string;
  /** Nom montré dans la fenêtre et dans le message d'ajout. */
  label: string;
  /** Une phrase : ce que l'espace permet de faire. */
  purpose: string;
  isPresent: (def: MethodDefinition, methodKey: string) => boolean;
  /** Définition complétée (copie). Rien de même clé n'est remplacé. */
  add: (def: MethodDefinition) => MethodDefinition | SpaceRefusal;
  /** Types de la méthode que l'ajout reprend et complète : leur forme n'a pas à être celle de l'exemple. */
  reuses?: (def: MethodDefinition) => string[];
}

const listOf = (key: string | undefined): string[] => (key === undefined ? [] : [key]);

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

/** Anomalies que la méthode suit déjà avec les mêmes gravités (méthodes agiles, D-803) : la recette les reprend, avec le test qui les a trouvées. */
function ownAnomalies(def: MethodDefinition): ObjectTypeDef | undefined {
  const type = def.objectTypes.find((t) => t.key === QUALITY_TYPES.anomalies);
  const example = phasesMethod.objectTypes.find((t) => t.key === QUALITY_TYPES.anomalies)!;
  const levels = (t: ObjectTypeDef) => t.fields.find((f) => f.key === 'gravite' && f.type === 'enum')?.options?.map((o) => o.key).join();
  return type?.workflow && partOf(def, QUALITY_MODULE_ID, 'anomalies') === undefined && levels(type) === levels(example) && !type.fields.some((f) => f.key === 'execution' && f.refType !== 'execution') ? type : undefined;
}

/** Réserves que « Réserves et visites » suit déjà (D-791) : la recette les reprend et y pose sa campagne. */
function visitedReserves(def: MethodDefinition): ObjectTypeDef | undefined {
  if (partOf(def, QUALITY_MODULE_ID, 'reserves') !== undefined) return undefined;
  const type = def.objectTypes.find((t) => t.key === resolveVisitsConfig(def).config?.reserves.typeKey);
  return type?.workflow && !type.fields.some((f) => f.key === 'campagne' && f.refType !== 'campagne') ? type : undefined;
}

/** Ajoute à `type` le champ de même clé de la « Méthode par phases », s'il lui manque. */
function withPhasesField(type: ObjectTypeDef, role: keyof typeof QUALITY_TYPES, key: string): void {
  const field = phasesMethod.objectTypes.find((t) => t.key === QUALITY_TYPES[role])!.fields.find((f) => f.key === key)!;
  if (!type.fields.some((f) => f.key === key)) type.fields.push(structuredClone(field));
}

const isDesignated = (def: MethodDefinition) => (role: string): boolean => partOf(def, QUALITY_MODULE_ID, role) !== undefined;

/** La « Méthode par phases », dont les liens mènent aux types que la recette de `def` désigne déjà, sous leur nom (D-1232). */
function phasesLinkedTo(def: MethodDefinition): MethodDefinition {
  const own = new Map(Object.entries({ ...QUALITY_TYPES, requirements: 'exigence' }).map(([role, key]) => [key, (partOf(def, QUALITY_MODULE_ID, role) as { typeKey?: string } | undefined)?.typeKey ?? key]));
  return { ...phasesMethod, objectTypes: phasesMethod.objectTypes.map((t) => ({ ...t, fields: t.fields.map((f) => (f.refType && own.has(f.refType) ? { ...f, refType: own.get(f.refType)! } : f)) })) };
}

/** Recette : une méthode qui ne suit que ses réserves, ou qui n'a pas de campagnes, garde ses types et reçoit le reste. */
function withQuality(def: MethodDefinition): MethodDefinition {
  const missing = Object.entries(QUALITY_TYPES).filter(([role]) => partOf(def, QUALITY_MODULE_ID, role) === undefined);
  const parts = Object.fromEntries(missing.map(([role]) => [role, phasesBlock(QUALITY_MODULE_ID)[role]]));
  // Sans exigences suivies, le lien d'un cas de test vers la sienne n'est pas repris (D-870).
  const traced = isDesignated(def)('requirements');
  if (parts.tests && !traced) parts.tests = Object.fromEntries(Object.entries(parts.tests as object).filter(([key]) => key !== 'requirementField'));
  const reserves = visitedReserves(def);
  const out = graftTypes(def, phasesLinkedTo(def), missing.filter(([role]) => !(reserves && role === 'reserves')).map(([, type]) => type));
  const typeIn = (key: string) => out.objectTypes.find((t) => t.key === key)!;
  if (reserves) {
    withPhasesField(typeIn(reserves.key), 'reserves', 'campagne');
    parts.reserves = { ...(parts.reserves as object), typeKey: reserves.key };
  }
  // Sans document, une réserve n'a pas de plan : l'endroit sur le plan ne se remplirait jamais.
  const added = def.objectTypes.some((t) => t.key === QUALITY_TYPES.reserves) ? undefined : out.objectTypes.find((t) => t.key === QUALITY_TYPES.reserves);
  if (added && !added.fields.some((f) => f.key === 'plan')) added.fields = added.fields.filter((f) => f.key !== 'endroit_plan');
  const tests = def.objectTypes.some((t) => t.key === QUALITY_TYPES.tests) ? undefined : out.objectTypes.find((t) => t.key === QUALITY_TYPES.tests);
  if (tests && !traced) tests.fields = tests.fields.filter((f) => f.key !== 'exigence');
  if (ownAnomalies(def)) withPhasesField(typeIn(QUALITY_TYPES.anomalies), 'anomalies', 'execution');
  return graftBlock(out, QUALITY_MODULE_ID, parts);
}

/** La recette de la méthode a des campagnes, et note chaque passage d'un cas de test. */
const hasCampaigns = (def: MethodDefinition): boolean => ['campaigns', 'executions'].every(isDesignated(def));

/** Campagnes et résultats, pour une recette qui ne les a pas. Un type de même nom que la recette ne désigne pas ferait deux listes pour la même chose. */
function withCampaigns(def: MethodDefinition): MethodDefinition | SpaceRefusal {
  if (!['requirements', 'tests', 'campaigns'].some(isDesignated(def))) return { refusal: 'Ajoutez « Recette » : cette rubrique les comprend déjà.' };
  const out = withQuality(def);
  const known = new Set(def.objectTypes.map((t) => t.key));
  const twin = out.objectTypes.find((t) => !known.has(t.key) && def.objectTypes.some((x) => x.label === t.label));
  return twin ? { refusal: typeAlreadyThere(twin.label) } : out;
}

/** Types que la recette reprend et complète. */
const reusedByQuality = (def: MethodDefinition): string[] => [...listOf(ownAnomalies(def)?.key), ...listOf(visitedReserves(def)?.key)];

/** Statuts de cette clé déjà pris par la méthode : les exemples du Studio refusent alors, avec des mots propres à son écran. */
function takenStates(def: MethodDefinition, key: string): SpaceRefusal | null {
  const own = def.workflows.find((w) => w.key === key);
  return own ? { refusal: statesAlreadyThere(own.label) } : null;
}

/** Problèmes : le type « Problème » que la méthode a déjà est repris tel quel ; sinon, celui de l'exemple est ajouté. */
function withProblems(def: MethodDefinition): MethodDefinition | SpaceRefusal {
  const own = def.objectTypes.find((t) => t.key === 'probleme');
  if (own) return own.workflow ? graftBlock(def, RAID_MODULE_ID, { problems: [{ typeKey: own.key }] }) : { refusal: typeAlreadyThere(own.label) };
  const r = withProblemExample(def);
  return r.definition ?? takenStates(def, 'probleme') ?? { refusal: r.refusal! };
}

/** Hypothèses : le statut « invalidée » doit être désigné, donc un type déjà là se règle dans Méthodes. */
function withAssumptions(def: MethodDefinition): MethodDefinition | SpaceRefusal {
  const own = def.objectTypes.find((t) => t.key === 'hypothese');
  if (own) return { refusal: typeAlreadyThere(own.label) };
  const r = withAssumptionExample(def);
  return r.definition ?? takenStates(def, 'hypothese') ?? { refusal: r.refusal! };
}

/** Budget : une méthode qui ne règle que la charge garde ce réglage et reçoit celui du budget. */
function withBudget(def: MethodDefinition): MethodDefinition {
  return graftBlock(withRecommendedFinance(def), 'finance', { budget: recommendedFinanceBlock(null).budget });
}

/** Temps et charge : les actions qui ont une personne et une date reçoivent leur durée de travail ; un champ de charge déjà là est repris. */
function withWorkload(def: MethodDefinition): MethodDefinition | SpaceRefusal {
  const out = structuredClone(def);
  const action = out.objectTypes.find((t) => t.traits.includes('action') && t.roles?.assignee && (t.roles.start || t.roles.due));
  if (!action) return { refusal: 'La méthode n’a aucun type d’action avec une personne et une date : il en faut un pour compter le temps.' };
  const own = action.fields.find((f) => f.key === RECOMMENDED_LOAD_FIELD.key);
  // Un nombre d'heures ou un champ calculé n'est pas une charge en jours à saisir : la méthode reçoit alors son propre champ.
  const reusable = own?.type === 'number' && !own.formula && (own.unit === undefined || own.unit === 'j');
  const loadField = !own || reusable ? RECOMMENDED_LOAD_FIELD.key : uniqueFieldKey(RECOMMENDED_LOAD_FIELD.label, action.fields);
  if (!reusable) action.fields.push({ ...structuredClone(RECOMMENDED_LOAD_FIELD), key: loadField });
  return graftBlock(out, FINANCE_MODULE_ID, { workload: { types: [{ typeKey: action.key, loadField }], period: 'week', unit: 'j' } });
}

/** Sprints : le premier type d'action de la méthode reçoit ses points et son sprint. */
function withSprints(def: MethodDefinition): MethodDefinition | SpaceRefusal {
  const own = def.objectTypes.find((t) => t.key === 'iteration');
  if (own) return { refusal: typeAlreadyThere(own.label) };
  const taken = takenStates(def, 'iteration');
  if (taken) return taken;
  const out = graftTypes(def, agile_1_5_0, ['iteration']);
  const action = out.objectTypes.find((t) => t.traits.includes('action') && t.workflow);
  if (!action) return { refusal: 'La méthode n’a aucun type d’action avec des statuts : il en faut un pour remplir un sprint.' };
  const pointsField = uniqueFieldKey('Points', action.fields);
  action.fields.push({ key: pointsField, label: 'Points', type: 'number', min: 0, description: 'Effort relatif estimé par l’équipe. Exemple : 3.' });
  const sprintField = uniqueFieldKey('Itération', action.fields);
  action.fields.push({ key: sprintField, label: 'Itération', type: 'reference', refType: 'iteration' });
  return graftBlock(out, AGILE_MODULE_ID, { sprintType: 'iteration', items: [{ typeKey: action.key, pointsField, sprintField }], unit: 'points', velocityWindow: 3 });
}

/** Les exigences que la recette suit déjà : l'exemple reprend ce type et y pose ses champs de contrôle. */
const requirementTypeOf = (def: MethodDefinition): string[] => listOf(resolveQualityConfig(def).config?.requirements?.typeKey);

const hasBlock = (id: string) => (def: MethodDefinition) => def.modules?.[id] !== undefined;

/** Une partie de « Marchés et achats », pour une méthode qui a la rubrique d'avant ; l'exemple d'aujourd'hui la comprend déjà. */
const purchasePart = (add: (def: MethodDefinition) => MethodDefinition) => (def: MethodDefinition): MethodDefinition | SpaceRefusal =>
  def.modules?.procurement === undefined ? { refusal: 'Ajoutez « Marchés et achats » : cette rubrique le comprend déjà.' } : add(def);

/** Les réserves que la recette suit déjà : l'exemple reprend ce type et y pose l'entreprise, le lieu et la visite. */
const reserveTypeOf = (def: MethodDefinition): string[] => listOf(resolveQualityConfig(def).config?.reserves?.typeKey);

export const PROJECT_SPACES: readonly ProjectSpace[] = [
  {
    id: 'budget',
    label: 'Budget',
    purpose: 'Suivre les dépenses prévues, commandées et payées, et la charge des personnes.',
    isPresent: hasTrait('cost'),
    add: withBudget,
  },
  {
    // Après le budget, qui le comprend quand la méthode ne règle encore rien (D-812).
    id: 'workload',
    label: 'Temps et charge',
    purpose: 'Noter le temps passé et voir la charge des personnes.',
    isPresent: (def) => partOf(def, FINANCE_MODULE_ID, 'workload') !== undefined,
    add: withWorkload,
  },
  {
    id: 'procurement',
    label: 'Marchés et achats',
    purpose: 'Suivre les fournisseurs, les marchés, les devis, les commandes et les factures.',
    isPresent: (def) => def.modules?.procurement !== undefined,
    add: withRecommendedProcurement,
  },
  {
    id: 'payments',
    label: 'Achats jusqu’au paiement',
    purpose: 'Dans « Marchés et achats » : l’accord avant la commande, le bon à payer et l’échéance des factures.',
    isPresent: (def) => {
      const { config } = resolveProcurementConfig(def);
      return config !== null && hasPayments(config);
    },
    add: purchasePart(withRecommendedPayments),
  },
  {
    id: 'receipts',
    label: 'Réceptions et matériel remis',
    purpose: 'Dans « Marchés et achats » : ce qui est livré, ce qui manque, et à qui chaque matériel est remis.',
    isPresent: (def) => hasReceipts(resolveProcurementConfig(def).config),
    add: purchasePart(withRecommendedReceipts),
  },
  {
    id: INCOME_MODULE_ID,
    label: 'Argent à recevoir',
    purpose: 'Suivre les financements accordés, les versements attendus et ce qui reste à facturer.',
    isPresent: hasBlock(INCOME_MODULE_ID),
    add: withRecommendedIncome,
  },
  {
    id: 'documents',
    label: 'Documents',
    purpose: 'Ranger les documents du projet et garder leurs versions.',
    isPresent: hasTrait('document'),
    add: withRecommendedDocuments,
  },
  {
    id: 'quality',
    label: 'Recette',
    purpose: 'Vérifier ce qui est livré : cas de test, campagnes, anomalies et réserves.',
    isPresent: (def) => ['requirements', 'tests', 'campaigns'].some(isDesignated(def)),
    add: withQuality,
    reuses: reusedByQuality,
  },
  {
    // Après « Recette », qui les comprend quand la méthode ne vérifie encore rien (D-1232).
    id: 'campaigns',
    label: 'Recette : campagnes et résultats',
    purpose: 'Dans « Recette » : dérouler les cas de test un par un, campagne après campagne, et garder chaque résultat.',
    isPresent: hasCampaigns,
    add: withCampaigns,
    reuses: reusedByQuality,
  },
  {
    id: VISITS_MODULE_ID,
    label: 'Réserves et visites',
    purpose: 'Noter les réserves pendant une visite, avec leurs photos, et suivre leur levée.',
    isPresent: hasBlock(VISITS_MODULE_ID),
    add: withRecommendedVisits,
    reuses: reserveTypeOf,
  },
  {
    id: SITELOG_MODULE_ID,
    label: 'Journal de chantier',
    purpose: 'Noter chaque jour la météo, les effectifs, les livraisons et les incidents.',
    isPresent: hasBlock(SITELOG_MODULE_ID),
    add: withRecommendedSitelog,
  },
  {
    id: 'deliverables',
    label: 'Suivi des livrables',
    purpose: 'Suivre ce que le projet doit remettre, et qui le valide.',
    isPresent: hasTrait('deliverable'),
    add: (def) => graftBlock(graftTypes(def, phasesMethod, ['livrable']), 'deliverables', phasesBlock('deliverables')),
  },
  {
    id: 'changes',
    label: 'Suivi des changements',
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
    label: 'Registre des décisions',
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
    id: 'stakeholders',
    label: 'Parties prenantes',
    purpose: 'Savoir qui est concerné, avec quel poids, et comment l’informer.',
    isPresent: (def) => def.modules?.stakeholders !== undefined,
    add: withRecommendedStakeholders,
  },
  {
    id: ROLLOUT_MODULE_ID,
    label: 'Déploiement',
    purpose: 'Suivre une étape après l’autre chaque site, poste ou service, vague par vague.',
    isPresent: hasBlock(ROLLOUT_MODULE_ID),
    add: withRecommendedRollout,
  },
  {
    id: RUNSHEETS_MODULE_ID,
    label: 'Déroulés',
    purpose: 'Préparer et suivre heure par heure une bascule, un déménagement ou un évènement.',
    isPresent: hasBlock(RUNSHEETS_MODULE_ID),
    add: (def) => withRunsheets(def, true),
  },
  {
    id: BOOKINGS_MODULE_ID,
    label: 'Matériel et salles',
    purpose: 'Réserver les salles et le matériel communs à tous vos projets.',
    isPresent: hasBlock(BOOKINGS_MODULE_ID),
    add: (def) => setModuleBlock(def, BOOKINGS_MODULE_ID, {}),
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
  {
    id: COMPLIANCE_MODULE_ID,
    label: 'Exigences et preuves',
    purpose: 'Suivre les règles à respecter, leurs preuves et leur dernier jour de validité.',
    isPresent: (def) => def.modules?.[COMPLIANCE_MODULE_ID] !== undefined,
    add: withRecommendedCompliance,
    reuses: requirementTypeOf,
  },
  {
    id: TRAINING_MODULE_ID,
    label: 'Formations',
    purpose: 'Préparer les sessions, les inscriptions et les présences.',
    isPresent: (def) => def.modules?.[TRAINING_MODULE_ID] !== undefined,
    add: withRecommendedTraining,
  },
  {
    id: GUESTS_MODULE_ID,
    label: 'Invités et programme',
    purpose: 'Voir le programme d’un événement par salle, inviter des personnes et suivre leurs réponses.',
    isPresent: hasBlock(GUESTS_MODULE_ID),
    add: withRecommendedGuests,
    reuses: (def) => listOf(momentTypeOf(def)?.key),
  },
  {
    id: FOLLOWUPS_MODULE_ID,
    label: 'Suites du projet',
    purpose: 'Garder ce qui reste à faire ou à mesurer une fois le projet terminé.',
    isPresent: hasBlock(FOLLOWUPS_MODULE_ID),
    add: withRecommendedFollowups,
  },
];
