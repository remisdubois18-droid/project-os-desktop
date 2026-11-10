/**
 * SM-02, étape 4 — générateur du jeu de mesure du §33 de la mission du Studio : une méthode volumineuse (30 étapes,
 * 200 livrables, 100 règles, 50 réunions, 4 niveaux de criticité), au facteur ×1, et au facteur ×3 (bornes ARB-I-19).
 * Repris de la sonde `docs/studio/phase0/sondes/perf.ts` (`bigMethod`) : même contenu, paramétré par le facteur. Déterministe
 * (aucune date, aucun hasard), écrit avec les vrais types du noyau ; aucun fichier de `src/` n'est touché.
 *
 * Deux formes, comme dans la sonde : `options` (un type « Livrable », champ « sorte » à 200×n options, un prérequis par
 * livrable) et `types` (200×n types d'objet distincts). Utilisé par `tests/qualite/studio-performance.spec.ts` et par un
 * contrôle de `tests/integration/sm02-reference.test.ts`.
 */
import type { Condition, FieldDef, MethodDefinition, ObjectTypeDef, PhaseCheck, PhaseDef, RuleDef, TransitionDef, ViewDef, WorkflowDef } from '../../src/core/contracts/method';

const CRIT = ['faible', 'moyenne', 'haute', 'critique'];
const pad = (n: number) => String(n).padStart(3, '0');

function workflowFor(key: string, label: string, withConditions: boolean, fieldKeys: string[]): WorkflowDef {
  const states = [
    { key: 'a_faire', label: 'À faire', category: 'todo' as const },
    { key: 'en_cours', label: 'En cours', category: 'active' as const },
    { key: 'bloque', label: 'Bloqué', category: 'active' as const, blocked: true },
    { key: 'en_relecture', label: 'En relecture', category: 'active' as const },
    { key: 'valide', label: 'Validé', category: 'done' as const },
    { key: 'abandonne', label: 'Abandonné', category: 'cancelled' as const },
  ];
  const transitions: TransitionDef[] = [
    { from: ['a_faire'], to: 'en_cours' },
    { from: ['en_cours'], to: 'bloque' },
    { from: ['bloque'], to: 'en_cours' },
    { from: ['en_cours'], to: 'en_relecture', ...(withConditions ? { conditions: [{ op: 'filled', field: fieldKeys[0]! }] } : {}) },
    { from: ['en_relecture'], to: 'en_cours' },
    {
      from: ['en_relecture'],
      to: 'valide',
      ...(withConditions
        ? {
            conditions: [
              { op: 'all', conditions: [{ op: 'filled', field: fieldKeys[0]! }, { op: 'any', conditions: [{ op: 'in', field: 'criticite', values: ['faible', 'moyenne'] }, { op: 'filled', field: fieldKeys[1]! }] }] },
            ] as Condition[],
            derogable: true,
          }
        : {}),
    },
    { from: '*', to: 'abandonne', commentRequired: true },
  ];
  return { key, label, initial: 'a_faire', states, transitions };
}

/** Condition de règle de profondeur 3 (all/any/not, comparaisons, in, comparaison entre champs). */
function ruleCondition(i: number, f: string[]): Condition {
  return {
    op: 'any',
    conditions: [
      { op: 'not', condition: { op: 'eq', field: 'criticite', value: CRIT[i % 4]! } },
      {
        op: 'all',
        conditions: [
          { op: 'filled', field: f[0]! },
          { op: 'gte', field: f[3]!, otherField: f[2]! },
          { op: 'any', conditions: [{ op: 'lte', field: f[4]!, value: 100 + i }, { op: 'in', field: 'state', values: ['valide', 'abandonne'] }] },
        ],
      },
    ],
  };
}

export interface Forme {
  /** `options` : un type « Livrable » à 200×n sortes ; `types` : 200×n types d'objet distincts. */
  types: 'options' | 'types';
  /** 1 : le jeu du §33 ; 3 : les bornes ×3 (ARB-I-19). */
  facteur: 1 | 3;
  /**
   * Ramène à 50 les types de réunion et les éléments de départ : le plafond que le moteur applique AUJOURD'HUI à ces deux
   * blocs (« Cinquante éléments de départ au plus. », « Too big: expected array to have <=50 items »). Le ×3 complet les
   * dépasse : il entre dans l'espace (import = avertissements) mais son brouillon porte 2 erreurs bloquantes à la publication.
   */
  modulesPlafonnes?: boolean;
  /**
   * SM-13 — option FACULTATIVE : la même méthode au format 2, avec les membres neufs au même facteur (200×n documents attendus,
   * 100×n règles de la méthode, 50×n réunions attendues, 2 points de validation par étape, catégories, criticité, unité des
   * durées). Clé et nom distincts (`…_v2`). Absente : sortie identique à l'octet à celle d'avant ce lot.
   */
  v2?: boolean;
}

/** Variante A (`options`) : un type « Livrable » dont le champ « sorte » a 200 options, 200 prérequis de jalon.
 *  Variante B (`types`) : 200 types d'objet « livrable » distincts (trait deliverable), cités par les phases. */
export function methodeVolumineuse(shape: Forme): MethodDefinition {
  const n = shape.facteur;
  const NB_ETAPES = 30 * n;
  const NB_LIVRABLES = 200 * n;
  const REGLES_PAR_TYPE = 10 * n;
  const NB_REUNIONS = shape.modulesPlafonnes ? 50 : 50 * n;
  const projectFields: FieldDef[] = [
    { key: 'criticite', label: 'Criticité', type: 'enum', required: true, options: CRIT.map((k) => ({ key: k, label: k })) },
    { key: 'chef', label: 'Chef de projet', type: 'person' },
    { key: 'budget', label: 'Budget', type: 'number', min: 0 },
    { key: 'date_debut', label: 'Début', type: 'date' },
  ];
  const commonFields = (): FieldDef[] => [
    { key: 'responsable', label: 'Responsable', type: 'person' },
    { key: 'description', label: 'Description', type: 'longtext' },
    { key: 'debut', label: 'Début', type: 'date' },
    { key: 'echeance', label: 'Échéance', type: 'date' },
    { key: 'charge', label: 'Charge', type: 'number', min: 0 },
    { key: 'criticite', label: 'Criticité', type: 'enum', options: CRIT.map((k) => ({ key: k, label: k })) },
    { key: 'duree', label: 'Durée', type: 'number', formula: { op: 'days_between', from: { field: 'debut' }, to: { field: 'echeance' } } },
  ];
  const fkeys = ['responsable', 'description', 'debut', 'echeance', 'charge'];
  const objectTypes: ObjectTypeDef[] = [];
  const workflows: WorkflowDef[] = [];
  const views: ViewDef[] = [];
  // 10 types de travail, 10 règles chacun = 100 règles
  const workKinds = ['action', 'decision', 'risque', 'anomalie', 'exigence', 'cas_test', 'changement', 'reserve', 'jalon_suivi', 'reunion'];
  workKinds.forEach((k, ti) => {
    const rules: RuleDef[] = Array.from({ length: REGLES_PAR_TYPE }, (_, r) => ({
      key: `regle_${r}`,
      condition: ruleCondition(ti * REGLES_PAR_TYPE + r, fkeys),
      severity: r % 3 === 0 ? 'error' : 'warning',
      message: `Règle ${ti * REGLES_PAR_TYPE + r} du type ${k}.`,
    }));
    // Les règles « error » ne doivent pas être impossibles : any(not eq…, …) est satisfaisable.
    objectTypes.push({
      key: k,
      label: k,
      pluralLabel: `${k}s`,
      refPrefix: `T${ti}`,
      traits: k === 'reunion' ? ['meeting'] : k === 'action' ? ['action'] : k === 'decision' ? ['decision'] : [],
      fields: commonFields(),
      workflow: `wf_${k}`,
      roles: { start: 'debut', due: 'echeance', assignee: 'responsable', description: 'description' },
      rules,
    });
    workflows.push(workflowFor(`wf_${k}`, `Étapes ${k}`, true, fkeys));
    views.push({ key: `liste_${k}`, label: `Liste ${k}`, kind: 'list', typeKeys: [k], columns: ['ref', 'title', 'state', 'responsable', 'echeance'] });
    views.push({ key: `kanban_${k}`, label: `Tableau ${k}`, kind: 'kanban', typeKeys: [k] });
  });

  const phases: PhaseDef[] = [];
  if (shape.types === 'options') {
    objectTypes.push({
      key: 'livrable',
      label: 'Livrable',
      pluralLabel: 'Livrables',
      refPrefix: 'L',
      traits: ['deliverable', 'document'],
      fields: [
        { key: 'sorte', label: 'Sorte de livrable', type: 'enum', required: true, options: Array.from({ length: NB_LIVRABLES }, (_, i) => ({ key: `liv_${pad(i)}`, label: `Livrable ${i}` })) },
        ...commonFields(),
      ],
      workflow: 'wf_livrable',
      roles: { start: 'debut', due: 'echeance', assignee: 'responsable', description: 'description' },
    });
    workflows.push(workflowFor('wf_livrable', 'Étapes livrable', true, fkeys));
    views.push({ key: 'liste_livrable', label: 'Livrables', kind: 'list', typeKeys: ['livrable'], columns: ['ref', 'title', 'state', 'sorte', 'echeance'] });
    for (let p = 0; p < NB_ETAPES; p++) {
      // 200×n livrables répartis (6 ou 7 par étape), chacun un prérequis min_items.
      const checks: PhaseCheck[] = [];
      for (let d = 0; d < NB_LIVRABLES; d++) {
        if (d % NB_ETAPES !== p) continue;
        checks.push({
          kind: 'min_items',
          typeKeys: ['livrable'],
          scope: 'project',
          min: 1,
          condition: { op: 'all', conditions: [{ op: 'eq', field: 'sorte', value: `liv_${pad(d)}` }, { op: 'eq', field: 'category', value: 'done' }] },
          message: `Livrable ${d} validé.`,
        });
      }
      checks.push({ kind: 'all_items', typeKeys: ['action'], scope: 'phase', condition: { op: 'in', field: 'category', values: ['done', 'cancelled'] }, message: 'Actions de la phase closes.' });
      checks.push({ kind: 'project', condition: { op: 'filled', field: 'criticite' }, message: 'Criticité renseignée.' });
      phases.push({ key: `phase_${pad(p)}`, label: `Étape ${p}`, deliverableTypes: ['livrable', 'action'], exit: { label: `Jalon ${p}`, checks, derogable: true }, suggestedDurationDays: 20 });
    }
  } else {
    for (let d = 0; d < NB_LIVRABLES; d++) {
      objectTypes.push({
        key: `livrable_${pad(d)}`,
        label: `Livrable ${d}`,
        pluralLabel: `Livrables ${d}`,
        refPrefix: `L${d}`,
        traits: ['deliverable'],
        fields: commonFields(),
        workflow: 'wf_livrable',
        roles: { start: 'debut', due: 'echeance', assignee: 'responsable', description: 'description' },
      });
    }
    workflows.push(workflowFor('wf_livrable', 'Étapes livrable', true, fkeys));
    views.push({ key: 'liste_livrables', label: 'Livrables', kind: 'list', typeKeys: Array.from({ length: NB_LIVRABLES }, (_, d) => `livrable_${pad(d)}`), columns: ['ref', 'title', 'state'] });
    for (let p = 0; p < NB_ETAPES; p++) {
      const own = Array.from({ length: NB_LIVRABLES }, (_, d) => d).filter((d) => d % NB_ETAPES === p).map((d) => `livrable_${pad(d)}`);
      phases.push({
        key: `phase_${pad(p)}`,
        label: `Étape ${p}`,
        deliverableTypes: [...own, 'action'],
        exit: { checks: [{ kind: 'all_items', typeKeys: own, scope: 'project', condition: { op: 'eq', field: 'category', value: 'done' }, message: 'Livrables validés.' }] },
      });
    }
  }

  const meetingTypes = Array.from({ length: NB_REUNIONS }, (_, m) => ({
    key: `reunion_${pad(m)}`,
    label: `Réunion ${m}`,
    description: 'Type de réunion d’essai.',
    agenda: ['Avancement', 'Décisions', 'Risques', 'Prochaines étapes'],
    sections: [
      { key: 'participants', kind: 'participants', title: 'Participants' },
      { key: 'odj', kind: 'agenda', title: 'Ordre du jour' },
      { key: 'faits', kind: 'facts', title: 'Points examinés' },
      { key: 'valide', kind: 'validated', title: 'Validé' },
      { key: 'attente', kind: 'pending', title: 'En attente' },
      { key: 'livrables', kind: 'items', title: 'Livrables', items: { typeKey: 'action', states: ['en_cours'] } },
    ],
  }));
  const starterItems = Array.from({ length: NB_REUNIONS }, (_, s) => ({ key: `depart_${pad(s)}`, typeKey: 'action', title: `Action de départ ${s}`, phase: `phase_${pad(s % NB_ETAPES)}` }));

  const v1: MethodDefinition = {
    format: 'project-os/method',
    formatVersion: 1,
    key: n === 1 ? 'user.essai_volumineux' : shape.modulesPlafonnes ? 'user.essai_volumineux_x3p' : 'user.essai_volumineux_x3',
    version: '1.0.0',
    name: n === 1 ? 'Méthode volumineuse d’essai' : shape.modulesPlafonnes ? 'Méthode volumineuse d’essai ×3 plafonnée' : 'Méthode volumineuse d’essai ×3',
    description: `Jeu de mesure du §33 ×${n} (${NB_ETAPES} étapes, ${NB_LIVRABLES} livrables, ${10 * REGLES_PAR_TYPE} règles, ${NB_REUNIONS} réunions, 4 niveaux de criticité).`,
    projectFields,
    objectTypes,
    workflows,
    phases,
    views,
    closure: { checks: [{ kind: 'project', condition: { op: 'filled', field: 'chef' }, message: 'Chef de projet désigné.' }] },
    modules: { meetings: { meetingTypes }, starter: { items: starterItems } },
  };
  if (!shape.v2) return v1;

  // Format 2 (SM-13) : membres neufs au même facteur ; les réunions attendues ne sont pas plafonnées (bloc du noyau, pas d'un module).
  const NB_REUNIONS_ATTENDUES = 50 * n;
  const NB_REGLES = 100 * n;
  const etape = (i: number) => `phase_${pad(i % NB_ETAPES)}`;
  const pointDe = (i: number) => `pt_${pad(i % NB_ETAPES)}_a`;
  return {
    ...v1,
    formatVersion: 2,
    key: `${v1.key}_v2`,
    name: `${v1.name} (format 2)`,
    phases: v1.phases.map((ph, p) => ({
      ...ph,
      ...(p % 3 === 0 ? { color: 'blue' } : {}),
      points: [
        { id: `pt_${pad(p)}_a`, label: `Revue de l’étape ${p}`, level: 'required' as const, checks: [{ id: `pre_${pad(p)}_a`, kind: 'project' as const, condition: { op: 'filled' as const, field: 'criticite' }, message: `Criticité renseignée avant la revue ${p}.` }], derogable: true },
        { id: `pt_${pad(p)}_b`, label: `Point d’information de l’étape ${p}`, level: 'info' as const, checks: [], appliesByDefault: false },
      ],
    })),
    projectCriticality: { field: 'criticite' },
    durationUnit: 'work',
    deliverableCategories: Array.from({ length: 10 }, (_, c) => ({ id: `cat_${pad(c)}`, label: `Catégorie ${c}` })),
    deliverables: Array.from({ length: NB_LIVRABLES }, (_, d) => ({
      id: `doc_${pad(d)}`,
      label: `Document attendu ${d}`,
      phase: d % 50 === 49 ? null : etape(d),
      ...(d % 50 === 49 ? {} : { point: pointDe(d) }),
      category: `cat_${pad(d % 10)}`,
      typeKey: shape.types === 'options' ? 'livrable' : `livrable_${pad(d)}`,
      obligation: d % 2 === 0 ? ('required' as const) : ('optional' as const),
    })),
    expectedMeetings: Array.from({ length: NB_REUNIONS_ATTENDUES }, (_, m) => ({
      id: `reu_${pad(m)}`,
      label: `Réunion attendue ${m}`,
      phase: etape(m),
      point: pointDe(m),
      obligation: m % 2 === 0 ? ('optional' as const) : ('required' as const),
    })),
    conditionalRules: Array.from({ length: NB_REGLES }, (_, r) => ({
      id: `regle_${pad(r)}`,
      label: `Règle de la méthode ${r}`,
      when: {
        op: 'any' as const,
        conditions: [
          { op: 'at_least' as const, field: 'criticite', value: CRIT[r % 4]! },
          { op: 'all' as const, conditions: [{ op: 'filled' as const, field: 'chef' }, { op: 'gte' as const, field: 'budget', value: r }] },
          { op: 'point' as const, point: pointDe(r), is: 'refused' as const },
        ],
      },
      then: [
        { do: 'require' as const, target: { kind: 'deliverable' as const, id: `doc_${pad(r % NB_LIVRABLES)}` } },
        { do: 'include' as const, target: { kind: 'point' as const, id: `pt_${pad(r % NB_ETAPES)}_b` } },
        { do: 'make_optional' as const, target: { kind: 'meeting' as const, id: `reu_${pad(r % NB_REUNIONS_ATTENDUES)}` } },
      ],
    })),
  };
}
