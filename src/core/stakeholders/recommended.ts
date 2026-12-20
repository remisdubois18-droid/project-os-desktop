/**
 * Chantier BAO-12 — configuration d'EXEMPLE du module « Parties prenantes », non validée : elle n'est dans aucune méthode
 * fournie et s'applique seulement sur demande explicite (Studio : « Partir de l'exemple recommandé »). Échelles à trois
 * niveaux et libellés de cases indicatifs, tous modifiables. Aucune règle propre à une organisation n'est codée ici.
 *
 * Minimisation (question Q1 de la fiche, réponse prudente appliquée en attendant) : l'exemple ne porte **aucune coordonnée**
 * (ni courriel, ni téléphone, ni organisme). La personne se choisit dans la liste des personnes par un champ `person` : c'est
 * ce champ qui fait reconnaître le nom, donc le masquer dans les envois à l'IA et dans l'export anonymisé.
 *
 * Mêmes clés que le type « Partie prenante » des méthodes « Cinq temps » de la bibliothèque (`partie_prenante`, `influence`,
 * `interet`, `attentes`, `communication`) : une telle méthode garde son type et ne reçoit que le champ et le bloc qui manquent.
 * L'exemple n'est jamais posé à la place d'un élément de même clé.
 *
 * La liste « ce que l'exemple ajouterait » (`recommendedStakeholderAdditions`) appelle l'aide commune du Studio
 * `definitionAdditions` (`core/studio/module-blocks.ts`, demande D1 de la fiche, FINITIONS-D280 F4) pour les types, statuts et
 * champs, sans les champs de projet ; les lignes propres aux parties prenantes sont écrites ici.
 */
import type { FieldDef, MethodDefinition, ObjectTypeDef, WorkflowDef } from '../contracts/method';
import { definitionAdditions } from '../studio/module-blocks';
import { STAKEHOLDERS_MODULE_ID, crossCheckStakeholdersConfig, validateStakeholdersConfig, type StakeholderTypeConfig, type StakeholdersConfig } from './config';

export const RECOMMENDED_STAKEHOLDER_TYPE: ObjectTypeDef = {
  key: 'partie_prenante',
  label: 'Partie prenante',
  pluralLabel: 'Parties prenantes',
  refPrefix: 'PP',
  titleLabel: 'Personne ou groupe',
  description:
    'Personne ou groupe concerné par le projet, avec son influence et son intérêt. Configuration d’exemple, modifiable dans Méthodes. ' +
    'L’influence et l’intérêt sont des appréciations sur des personnes : n’écrivez que ce qui sert le projet.',
  traits: [],
  workflow: 'partie_prenante',
  fields: [
    {
      key: 'personne',
      label: 'Personne',
      type: 'person',
      description: 'La personne, choisie dans la liste des personnes. Laissez vide pour un groupe (exemple : « Riverains »).',
    },
    {
      key: 'influence',
      label: 'Influence',
      type: 'enum',
      description: 'Capacité à peser sur le projet. Exemple : « Forte » pour la personne qui valide le budget.',
      options: [
        { key: 'faible', label: 'Faible' },
        { key: 'moyenne', label: 'Moyenne' },
        { key: 'forte', label: 'Forte' },
      ],
    },
    {
      key: 'interet',
      label: 'Intérêt',
      type: 'enum',
      description: 'Attention portée au projet. Exemple : « Fort » pour un futur utilisateur quotidien.',
      options: [
        { key: 'faible', label: 'Faible' },
        { key: 'moyen', label: 'Moyen' },
        { key: 'fort', label: 'Fort' },
      ],
    },
    { key: 'attentes', label: 'Attentes', type: 'longtext', description: 'Ce que la personne ou le groupe attend du projet. Exemple : « être consulté avant chaque jalon ».' },
    { key: 'communication', label: 'Façon de l’associer', type: 'longtext', description: 'Exemple : « point mensuel », « informé à chaque jalon ».' },
  ],
  roles: { description: 'attentes' },
};

export const RECOMMENDED_STAKEHOLDER_WORKFLOW: WorkflowDef = {
  key: 'partie_prenante',
  label: 'Suivi des parties prenantes',
  initial: 'identifiee',
  states: [
    { key: 'identifiee', label: 'Identifiée', category: 'todo' },
    { key: 'associee', label: 'Associée', category: 'active' },
    { key: 'sortie', label: 'Plus concernée', category: 'done' },
  ],
  transitions: [
    { from: ['identifiee'], to: 'associee', label: 'Associer' },
    { from: ['identifiee', 'associee'], to: 'sortie', label: 'Sortir du suivi' },
    { from: ['sortie'], to: 'identifiee', label: 'Reprendre le suivi' },
  ],
};

/**
 * Type d'exemple d'une ligne du plan de communication : quoi communiquer, à qui, pour quand. L'échéance (rôle `due`) la fait
 * entrer dans les rappels. La fréquence est une **information** : aucune répétition automatique. Rien n'est envoyé.
 */
export const RECOMMENDED_PLAN_TYPE: ObjectTypeDef = {
  key: 'communication_prevue',
  label: 'Communication prévue',
  pluralLabel: 'Plan de communication',
  refPrefix: 'CP',
  titleLabel: 'Objet de la communication',
  description: 'Communication à faire à une partie prenante, avec une échéance. Configuration d’exemple, modifiable dans Méthodes. L’application n’envoie rien.',
  traits: [],
  workflow: 'communication_prevue',
  fields: [
    { key: 'destinataire', label: 'Destinataire', type: 'reference', refType: 'partie_prenante', description: 'La partie prenante à qui la communication s’adresse.' },
    { key: 'communication', label: 'Communication', type: 'text', description: 'Titre d’une communication du projet (rubrique « Communications »), à copier le moment venu.' },
    { key: 'echeance', label: 'Échéance', type: 'date', description: 'Date à laquelle la communication doit être faite. Elle apparaît dans les rappels.' },
    {
      key: 'frequence',
      label: 'Fréquence',
      type: 'enum',
      description: 'Information seulement : aucune ligne n’est répétée automatiquement.',
      options: [
        { key: 'ponctuelle', label: 'Ponctuelle' },
        { key: 'hebdomadaire', label: 'Chaque semaine' },
        { key: 'mensuelle', label: 'Chaque mois' },
        { key: 'a_chaque_jalon', label: 'À chaque jalon' },
      ],
    },
    { key: 'responsable', label: 'Responsable', type: 'person', description: 'Personne qui fait la communication.' },
  ],
  roles: { due: 'echeance', assignee: 'responsable' },
};

export const RECOMMENDED_PLAN_WORKFLOW: WorkflowDef = {
  key: 'communication_prevue',
  label: 'Suivi du plan de communication',
  initial: 'a_faire',
  states: [
    { key: 'a_faire', label: 'À faire', category: 'todo' },
    { key: 'faite', label: 'Faite', category: 'done' },
    { key: 'annulee', label: 'Annulée', category: 'cancelled' },
  ],
  transitions: [
    { from: ['a_faire'], to: 'faite', label: 'Marquer comme faite' },
    { from: ['a_faire'], to: 'annulee', label: 'Annuler' },
    { from: ['faite', 'annulee'], to: 'a_faire', label: 'Rouvrir' },
  ],
};

const RECOMMENDED_PLAN: NonNullable<StakeholdersConfig['plan']> = { typeKey: 'communication_prevue', audienceField: 'destinataire', communicationField: 'communication' };

/** Libellés d'exemple des quatre cases d'angle (clés d'options de l'exemple) ; les autres cases n'en ont pas. */
const RECOMMENDED_CELLS: NonNullable<StakeholderTypeConfig['cells']> = [
  { influence: 'forte', interest: 'fort', label: 'Associer étroitement' },
  { influence: 'forte', interest: 'faible', label: 'Tenir satisfait' },
  { influence: 'faible', interest: 'fort', label: 'Tenir informé' },
  { influence: 'faible', interest: 'faible', label: 'Surveiller' },
];

/** Bloc `modules.stakeholders` de l'exemple, pour le type de l'exemple tel quel. */
export const RECOMMENDED_STAKEHOLDERS_BLOCK: StakeholdersConfig = {
  types: [
    {
      typeKey: RECOMMENDED_STAKEHOLDER_TYPE.key,
      personField: 'personne',
      influenceField: 'influence',
      interestField: 'interet',
      expectationsField: 'attentes',
      cells: RECOMMENDED_CELLS,
    },
  ],
};

const fieldOf = (type: ObjectTypeDef, key: string): FieldDef | undefined => type.fields.find((f) => f.key === key);
const hasOption = (f: FieldDef | undefined, key: string): boolean => !!f?.options?.some((o) => o.key === key);

/**
 * Sens d'écriture d'une échelle existante de mêmes clés que l'exemple : `descending` si l'option la plus forte de l'exemple
 * y est écrite avant la plus faible (méthodes « Cinq temps »). Clés inconnues : sens par défaut (limite : une échelle
 * existante dont les options ne portent pas les clés de l'exemple n'est pas devinée ; son sens se règle dans le bloc).
 */
function scaleOf(field: FieldDef | undefined, weakest: string, strongest: string): 'ascending' | 'descending' {
  const keys = (field?.options ?? []).map((o) => o.key);
  const w = keys.indexOf(weakest);
  const s = keys.indexOf(strongest);
  return w >= 0 && s >= 0 && s < w ? 'descending' : 'ascending';
}

/** Configuration du type tel qu'il est dans la définition (type de l'exemple, ou type existant de même clé gardé tel quel). */
function typeConfigFor(type: ObjectTypeDef): StakeholderTypeConfig {
  const influence = fieldOf(type, 'influence');
  const interest = fieldOf(type, 'interet');
  const cfg: StakeholderTypeConfig = { typeKey: type.key, influenceField: 'influence', interestField: 'interet' };
  if (fieldOf(type, 'personne')?.type === 'person') cfg.personField = 'personne';
  const expectations = fieldOf(type, 'attentes');
  if (expectations && (expectations.type === 'longtext' || expectations.type === 'text')) cfg.expectationsField = 'attentes';
  // Deux échelles écrites de la plus forte à la plus faible (« Cinq temps ») : sens commun. Une seule : le sens de cet axe seul
  // (sans cela, la carte d'un type à échelles de sens différents aurait un axe à l'envers).
  const influenceDown = scaleOf(influence, 'faible', 'forte') === 'descending';
  const interestDown = scaleOf(interest, 'faible', 'fort') === 'descending';
  if (influenceDown && interestDown) cfg.scale = 'descending';
  else if (influenceDown) cfg.influenceScale = 'descending';
  else if (interestDown) cfg.interestScale = 'descending';
  const cells = RECOMMENDED_CELLS.filter((c) => hasOption(influence, c.influence) && hasOption(interest, c.interest));
  if (cells.length > 0) cfg.cells = structuredClone(cells);
  return cfg;
}

/**
 * Ajoute à une définition (copie) ce qui manque de l'exemple : le type (et ses statuts) s'il n'existe pas, sinon les seuls
 * champs absents du type existant ; puis le bloc du module s'il n'existe pas. **Rien de même clé n'est remplacé** : ni type,
 * ni champ, ni statuts, ni bloc. Aucune vue n'est ajoutée : l'onglet « Parties prenantes » du module est le registre.
 */
export function withRecommendedStakeholders(def: MethodDefinition): MethodDefinition {
  const out: MethodDefinition = structuredClone(def);
  let type = out.objectTypes.find((t) => t.key === RECOMMENDED_STAKEHOLDER_TYPE.key);
  if (!type) {
    type = structuredClone(RECOMMENDED_STAKEHOLDER_TYPE);
    out.objectTypes.push(type);
    if (!out.workflows.some((w) => w.key === RECOMMENDED_STAKEHOLDER_WORKFLOW.key)) out.workflows.push(structuredClone(RECOMMENDED_STAKEHOLDER_WORKFLOW));
  } else {
    for (const f of RECOMMENDED_STAKEHOLDER_TYPE.fields) if (!fieldOf(type, f.key)) type.fields.push(structuredClone(f));
  }
  const modules: Record<string, unknown> = { ...(out.modules ?? {}) };
  if (modules[STAKEHOLDERS_MODULE_ID] === undefined) {
    const block: StakeholdersConfig = { types: [typeConfigFor(type)] };
    modules[STAKEHOLDERS_MODULE_ID] = block;
  }
  // Parties facultatives du bloc : ajoutées seulement si le bloc (le nôtre ou un bloc valide déjà là) ne les porte pas.
  const current = validateStakeholdersConfig(modules[STAKEHOLDERS_MODULE_ID]).config;
  if (current) {
    const next: StakeholdersConfig = { ...current };
    const raci = recommendedRaci(out, current);
    if (!next.raci && raci) next.raci = raci;
    if (!next.plan) {
      // Le type du plan vise le premier type de partie prenante du bloc. Un type de même clé déjà là est gardé tel quel ; s'il
      // ne convient pas (pas d'échéance, pas de destinataire), aucun plan n'est désigné plutôt qu'un bloc invalide.
      if (!out.objectTypes.some((t) => t.key === RECOMMENDED_PLAN_TYPE.key)) {
        const planType = structuredClone(RECOMMENDED_PLAN_TYPE);
        planType.fields.find((f) => f.key === 'destinataire')!.refType = current.types[0]!.typeKey;
        out.objectTypes.push(planType);
        if (!out.workflows.some((w) => w.key === RECOMMENDED_PLAN_WORKFLOW.key)) out.workflows.push(structuredClone(RECOMMENDED_PLAN_WORKFLOW));
      }
      const candidate: StakeholdersConfig = { ...next, plan: structuredClone(RECOMMENDED_PLAN) };
      if (crossCheckStakeholdersConfig({ types: candidate.types, plan: candidate.plan }, out).filter((i) => i.path?.includes('.plan')).length === 0) next.plan = candidate.plan;
    }
    modules[STAKEHOLDERS_MODULE_ID] = next;
  }
  out.modules = modules;
  return out;
}

/**
 * Lignes de la matrice RACI de l'exemple : les types d'action, de livrable et de demande de changement de la méthode (usages du noyau), s'il y en
 * a. Les demandes de changement (mandat D-288, tranche s21-options, relance 1) permettent de désigner, projet par projet, qui approuve une option
 * (lettre « A ») ; l'exemple ne remplit aucune lettre.
 */
function recommendedRaci(def: MethodDefinition, config: StakeholdersConfig): StakeholdersConfig['raci'] {
  const stakeholderTypes = new Set(config.types.map((t) => t.typeKey));
  const activityTypes = def.objectTypes
    .filter((t) => !stakeholderTypes.has(t.key) && (t.traits.includes('action') || t.traits.includes('deliverable') || t.traits.includes('change')))
    .map((t) => t.key);
  return activityTypes.length > 0 ? { activityTypes: activityTypes.slice(0, 20) } : undefined;
}

/** Ce que « Partir de l'exemple recommandé » ajouterait à la définition (libellés lisibles) ; vide : rien à ajouter. */
export function recommendedStakeholderAdditions(def: MethodDefinition): string[] {
  const after = withRecommendedStakeholders(def);
  // Types, statuts et champs ajoutés : aide commune du Studio (CH-12, BAO-12-D1), sans les champs de projet ; les lignes propres
  // aux parties prenantes (configuration, RACI, plan) restent ici.
  const out = definitionAdditions(def, after, { projectFields: false });
  if (def.modules?.[STAKEHOLDERS_MODULE_ID] === undefined) out.push('configuration « Parties prenantes » (registre et carte)');
  const before = validateStakeholdersConfig(def.modules?.[STAKEHOLDERS_MODULE_ID]).config;
  const now = validateStakeholdersConfig(after.modules?.[STAKEHOLDERS_MODULE_ID]).config;
  if (now?.raci && !before?.raci) {
    const labels = now.raci.activityTypes.map((k) => `« ${after.objectTypes.find((t) => t.key === k)?.pluralLabel ?? k} »`).join(', ');
    out.push(`tableau « Qui fait quoi » sur ${labels}`);
  }
  if (now?.plan && !before?.plan) out.push(`plan de communication (« ${after.objectTypes.find((t) => t.key === now.plan!.typeKey)?.pluralLabel ?? now.plan.typeKey} »)`);
  return out;
}
