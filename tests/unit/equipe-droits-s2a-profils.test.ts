/**
 * EQUIPE-DROITS, S2a, point 3 — calcul d'un profil (D-275, D-276 ; conception
 * `docs/conception/droits-simples-2026-12-01.md` § 2.1 à 2.6). Noyau pur : rien n'est branché.
 *
 * Tout est jugé par `decide`, sur un monde Alpha (ses dix types), Bêta (**les mêmes clés de type**) et l'espace. Le rôle
 * d'un profil porte les permissions calculées et est attribué **sur tout l'espace** : seules les portées calculées bornent
 * donc ce qu'il ouvre (une portée sans projet se verrait sur Bêta).
 */
import { describe, expect, it } from 'vitest';
import { API_MODULE_PARAMS } from '../../src/core/contracts/api';
import {
  ACCESS_PROFILE_FORMAT,
  ACCESS_PROFILE_VERSION,
  ACCESS_RUBRICS,
  accessProfileSchema,
  type AccessPermission,
  type AccessProfile,
  type AccessProfileCellRight,
  type AccessRubricKey,
  type AssignmentScope,
} from '../../src/core/contracts/api/access';
import {
  BASE_PROFILES,
  GRID_OWN_TIME_WRITES,
  PROFILE_ASSISTANT_HISTORY_READS,
  PROFILE_DELETE_METHODS,
  PROFILE_ELEMENT_RUBRICS,
  PROFILE_OUTSIDE_PROJECT_DELETE_METHODS,
  PROFILE_OUTSIDE_PROJECT_DELETE_SIBLINGS,
  PROFILE_PEOPLE_LIST_WRITES,
  PROFILE_PENDING_EDIT_METHODS,
  PROFILE_WHOLE_PROJECT_METHODS,
  PROFILE_WORKSPACE_EDIT_METHODS,
  SHARING_METHODS,
  SHARING_ROLE_IDS,
  SHARING_ROLE_PERMISSIONS,
  buildRules,
  compileProfile,
  compileProfileWorkspace,
  decide,
  findPreset,
  gridTargetTyping,
  mergeProfiles,
  profileRightOf,
  type AccessState,
  type CallTarget,
  type CapabilityRule,
} from '../../src/core/access';

const RULES = buildRules(API_MODULE_PARAMS);
const ALPHA = '01JS2A00000000000000ALPHA0';
const BETA = '01JS2A000000000000000BETA0';
const SECRET = 'Titre que Paul ne doit pas lire dans un refus';

/** Un type par trait, plus un type sans trait : chaque rubrique d'éléments a au moins un type. */
const TYPES = [
  { key: 'action', traits: ['action'] },
  { key: 'decision', traits: ['decision'] },
  { key: 'risque', traits: ['risk'] },
  { key: 'jalon', traits: ['milestone'] },
  { key: 'livrable', traits: ['deliverable'] },
  { key: 'changement', traits: ['change'] },
  { key: 'cout', traits: ['cost'] },
  { key: 'reunion', traits: ['meeting'] },
  { key: 'document', traits: ['document'] },
  { key: 'note', traits: [] },
] as unknown as Parameters<typeof compileProfile>[2];

const prof = (cells: Partial<Record<AccessRubricKey, AccessProfileCellRight>>): AccessProfile => ({ format: ACCESS_PROFILE_FORMAT, version: ACCESS_PROFILE_VERSION, cells });
const every = (right: AccessProfileCellRight, rubrics: readonly AccessRubricKey[] = ACCESS_RUBRICS): AccessProfile => prof(Object.fromEntries(rubrics.map((r) => [r, right])));
/** Exemples de D-276 (lecture de la coordination). */
const CONTRIBUTEUR = prof({ taches: 'edit', risques: 'edit' });
const CONTROLEUR = prof({ budget: 'edit' });
const ELEMENTS_EDIT = every('edit', PROFILE_ELEMENT_RUBRICS);
const ELEMENTS_DELETE = every('delete', PROFILE_ELEMENT_RUBRICS);

const typed = (projectId: string, typeKey: string): CallTarget => ({ projectId, typeKey, objectId: `objet-${typeKey}`, subject: { title: SECRET, state: null, fields: {} } });
const onProject = (projectId: string): CallTarget => ({ projectId });
/** Entité résolue au seul projet par l'historique (point d'ordre du jour, circuit de visa…) : jamais de type. */
const entity = (projectId: string): CallTarget => ({ projectId, objectId: 'entite-sans-type' });
const targetsOf = (projectId: string): CallTarget[] => [onProject(projectId), entity(projectId), ...TYPES.map((t) => typed(projectId, t.key)), typed(projectId, 'type-inconnu')];
const WORKSPACE: CallTarget = { projectId: null };
const UNRESOLVED: CallTarget = { projectId: null, objectId: 'introuvable', unresolved: 'introuvable' };
const ALPHA_TARGETS = targetsOf(ALPHA);
const BETA_TARGETS = targetsOf(BETA);
const ALL_TARGETS = [...ALPHA_TARGETS, ...BETA_TARGETS, WORKSPACE, UNRESOLVED];

const PAUL = { id: 'paul', name: 'Paul', active: true };
const WS: AssignmentScope = { kind: 'workspace' };
function world(permissions: readonly AccessPermission[], scope: AssignmentScope = WS): AccessState {
  return {
    accounts: [{ ...PAUL, note: '', createdAt: '', createdBy: '', rev: 1 }],
    roles: [{ id: 'role', name: 'Rôle de l’essai', description: '', permissions: [...permissions], fromPreset: null, createdAt: '', rev: 1 }],
    assignments: [{ id: 'attribution', accountId: PAUL.id, roleId: 'role', scope, createdAt: '', createdBy: '' }],
  };
}
const rule = (method: string): CapabilityRule => {
  const r = RULES.get(method);
  if (!r) throw new Error(`méthode absente du catalogue : ${method}`);
  return r;
};
const judge = (state: AccessState, method: string, target: CallTarget) => decide({ rule: rule(method), target, account: PAUL, state, projectName: (id) => (id === ALPHA ? 'Alpha' : 'Bêta') });
const can = (state: AccessState, method: string, target: CallTarget): boolean => judge(state, method, target).allowed;
const canSomewhere = (state: AccessState, method: string, targets: readonly CallTarget[]): boolean => targets.some((t) => can(state, method, t));

const onAlpha = (profile: AccessProfile | null): AccessState => world(compileProfile(profile, ALPHA, TYPES));
/** « Partage : Modification » d'aujourd'hui sur Alpha, et l'Observateur d'aujourd'hui sur Alpha. */
const MODIFICATION_TODAY = world(SHARING_ROLE_PERMISSIONS[SHARING_ROLE_IDS.write], { kind: 'project', projectId: ALPHA });
const OBSERVER_TODAY = world(findPreset('observateur')!.permissions, { kind: 'project', projectId: ALPHA });
/** Les rôles d'espace d'aujourd'hui : Responsable de projet (lectures et écritures) et Observateur. */
const MANAGER_WORKSPACE_TODAY = world(findPreset('responsable-projet')!.permissions);
const OBSERVER_WORKSPACE_TODAY = world(findPreset('observateur')!.permissions);
/** Un profil donné sur tout l'espace : hors des projets, plus le profil sur chaque projet (ce que fera S3a). */
const onWorkspace = (profile: AccessProfile | null): AccessState => world([...compileProfileWorkspace(profile), ...compileProfile(profile, ALPHA, TYPES), ...compileProfile(profile, BETA, TYPES)]);

const FAMILY: [string, AccessProfile][] = [
  ['Lecture', BASE_PROFILES.read],
  ['Modification', BASE_PROFILES.write],
  ['Suppression', BASE_PROFILES.delete],
  ['Contributeur', CONTRIBUTEUR],
  ['Contrôleur de budget', CONTROLEUR],
  ['éléments en Modification', ELEMENTS_EDIT],
  ['éléments en Suppression', ELEMENTS_DELETE],
  ['mélange', prof({ pilotage: 'delete', taches: 'edit', temps: 'delete', documents: 'edit' })],
  ...ACCESS_RUBRICS.flatMap((r): [string, AccessProfile][] => [
    [`${r} en Modification`, prof({ [r]: 'edit' })],
    [`${r} en Suppression`, prof({ [r]: 'delete' })],
  ]),
];
const METHODS = [...RULES.keys()];
/** Cibles qu'un appel réel peut produire : une méthode d'espace ne vise jamais un projet (`resolveTarget`). */
const reachable = (method: string, targets: readonly CallTarget[]): CallTarget[] => (rule(method).target.kind === 'workspace' ? targets.filter((t) => t.projectId === null && !t.unresolved) : [...targets]);
/** Accordé sans rien devoir à un rôle : toujours permise, ou permise à tout compte actif hors des projets. */
const free = (method: string, target: CallTarget): boolean => rule(method).status === 'always' || (rule(method).anyAccount === true && target.projectId === null && !target.unresolved);

describe('S2a, point 3 : constantes et forme', () => {
  it('profils de base : Lecture sans case, Modification neuf cases « edit », Suppression neuf cases « delete »', () => {
    expect(BASE_PROFILES.read.cells).toEqual({});
    expect(BASE_PROFILES.write.cells).toEqual(Object.fromEntries(ACCESS_RUBRICS.map((r) => [r, 'edit'])));
    expect(BASE_PROFILES.delete.cells).toEqual(Object.fromEntries(ACCESS_RUBRICS.map((r) => [r, 'delete'])));
    for (const p of Object.values(BASE_PROFILES)) expect(accessProfileSchema.safeParse(p).success).toBe(true);
    expect(Object.keys(BASE_PROFILES)).toEqual(['read', 'write', 'delete']);
  });

  it('forme : une capacité nommée, aucune règle, portée projet ou type toujours avec le projet, jamais l’espace ; ordre stable', () => {
    for (const [name, profile] of FAMILY) {
      const out = compileProfile(profile, ALPHA, TYPES);
      expect(out.length, name).toBeGreaterThan(100);
      for (const p of out) {
        expect(p.grant.kind, name).toBe('capability');
        expect(p.rule, name).toBeUndefined();
        expect(Object.keys(p).sort(), name).toEqual(['grant', 'scope']);
        expect(['project', 'type'], name).toContain(p.scope.kind);
        expect((p.scope as { projectId?: string }).projectId, `${name} : ${JSON.stringify(p)}`).toBe(ALPHA);
        expect(RULES.has((p.grant as { method: string }).method), name).toBe(true);
      }
      expect(new Set(out.map((p) => JSON.stringify(p))).size, `${name} : doublon`).toBe(out.length);
      expect(compileProfile(profile, ALPHA, [...TYPES].reverse()), `${name} : ordre`).toEqual(out);
    }
  });

  it('profil `null` (illisible), refusé par le schéma, ou sans projet : rien, pas même la Lecture', () => {
    expect(compileProfile(null, ALPHA, TYPES)).toEqual([]);
    expect(compileProfileWorkspace(null)).toEqual([]);
    const refused: unknown[] = [
      { ...CONTRIBUTEUR, version: 2 },
      { ...CONTRIBUTEUR, format: 'project-os/access-grid' },
      { ...CONTRIBUTEUR, extra: true },
      { ...CONTRIBUTEUR, cells: { taches: 'validate' } },
      { ...CONTRIBUTEUR, cells: { actions: 'edit' } },
      { ...CONTRIBUTEUR, cells: { taches: 'read' } },
      {},
    ];
    for (const bad of refused) {
      expect(compileProfile(bad as AccessProfile, ALPHA, TYPES), JSON.stringify(bad)).toEqual([]);
      expect(compileProfileWorkspace(bad as AccessProfile), JSON.stringify(bad)).toEqual([]);
    }
    expect(compileProfile(BASE_PROFILES.delete, '', TYPES)).toEqual([]);
    expect(compileProfile(BASE_PROFILES.delete, undefined as unknown as string, TYPES)).toEqual([]);
    // Par `decide` : un profil illisible ne lit rien, sur aucune cible.
    const state = onAlpha(null);
    for (const m of METHODS) for (const t of ALL_TARGETS) if (!free(m, t)) expect(can(state, m, t), m).toBe(false);
    expect(can(onAlpha(BASE_PROFILES.read), 'items.get', typed(ALPHA, 'action'))).toBe(true);
  });
});

describe('S2a, point 3 : jamais plus que « Partage : Modification » d’aujourd’hui', () => {
  it('tout profil ⊆ Modification d’aujourd’hui, capacité par capacité, sur Alpha, ses types, Bêta et l’espace', () => {
    const today = new Set<string>();
    for (const m of METHODS) ALL_TARGETS.forEach((t, i) => can(MODIFICATION_TODAY, m, t) && today.add(`${m}|${i}`));
    for (const [name, profile] of FAMILY) {
      const state = onAlpha(profile);
      const more: string[] = [];
      for (const m of METHODS) ALL_TARGETS.forEach((t, i) => can(state, m, t) && !today.has(`${m}|${i}`) && more.push(`${m} sur ${JSON.stringify(t)}`));
      expect(more, name).toEqual([]);
    }
  });

  it('rien sur Bêta, qui porte les mêmes clés de type qu’Alpha ; rien sur une cible introuvable', () => {
    for (const [name, profile] of FAMILY) {
      const state = onAlpha(profile);
      for (const m of METHODS) {
        if (rule(m).status === 'always') continue;
        for (const t of [...BETA_TARGETS, UNRESOLVED]) expect(can(state, m, t), `${name} : ${m} sur ${JSON.stringify(t)}`).toBe(false);
      }
    }
  });

  it('aucune capacité d’administration, aucune des trois méthodes de la liste des accès, pour aucun profil', () => {
    for (const [name, profile] of FAMILY) {
      for (const state of [onAlpha(profile), onWorkspace(profile)]) {
        for (const r of RULES.values()) {
          if (r.nature !== 'admin' || r.status === 'always') continue;
          for (const t of ALL_TARGETS) expect(can(state, r.method, t), `${name} : ${r.method}`).toBe(false);
        }
        for (const m of SHARING_METHODS) expect(canSomewhere(state, m, ALL_TARGETS), `${name} : ${m}`).toBe(false);
        for (const m of ['access.createRole', 'access.updateRole', 'access.deleteRole', 'access.assign', 'access.unassign', 'access.roles']) expect(canSomewhere(state, m, ALL_TARGETS), `${name} : ${m}`).toBe(false);
      }
    }
  });

  it('les neuf gestes sur le projet entier : refusés à tout profil, « Suppression » partout comprise, sur un projet comme sur tout l’espace', () => {
    expect(PROFILE_WHOLE_PROJECT_METHODS).toHaveLength(9);
    for (const [name, profile] of FAMILY) {
      for (const state of [onAlpha(profile), onWorkspace(profile)]) {
        for (const m of PROFILE_WHOLE_PROJECT_METHODS) expect(canSomewhere(state, m, ALL_TARGETS), `${name} : ${m}`).toBe(false);
      }
    }
    // Aujourd'hui, toute Modification les a : c'est bien un retrait (cas 2 du § 7.2).
    for (const m of PROFILE_WHOLE_PROJECT_METHODS) expect(can(MODIFICATION_TODAY, m, onProject(ALPHA)), m).toBe(true);
  });
});

describe('S2a, point 3 : la Lecture', () => {
  it('profil « Lecture » = Observateur d’aujourd’hui, exactement, sauf la liste des personnes (choix à confirmer)', () => {
    const lecture = onAlpha(BASE_PROFILES.read);
    const diff: string[] = [];
    for (const m of METHODS) for (const t of reachable(m, ALL_TARGETS)) if (can(lecture, m, t) !== can(OBSERVER_TODAY, m, t)) diff.push(`${m} sur ${t.projectId ?? (t.unresolved ? 'introuvable' : 'espace')}${can(lecture, m, t) ? ' : en plus' : ' : en moins'}`);
    expect(diff).toEqual(['people.list sur espace : en moins']);
    // Sur toute cible, même impossible, la seule méthode qui diffère est la liste des personnes.
    const methods = new Set<string>();
    for (const m of METHODS) for (const t of ALL_TARGETS) if (can(lecture, m, t) !== can(OBSERVER_TODAY, m, t)) methods.add(m);
    expect([...methods]).toEqual(['people.list']);
  });

  it('les sept lectures de l’assistant sont retirées de la Lecture (cas 1) ; les quatre des fournisseurs restent', () => {
    const lecture = onAlpha(BASE_PROFILES.read);
    for (const m of ['providers.preview', 'providers.runs', 'providers.askPreview', 'providers.askRuns', 'assistantFill.preview', 'assistantFill.marks', 'assistantSettings.dataClasses']) {
      expect(canSomewhere(lecture, m, ALL_TARGETS), m).toBe(false);
      expect(canSomewhere(MODIFICATION_TODAY, m, ALL_TARGETS), `${m} : lue aujourd’hui`).toBe(true);
    }
    for (const m of ['providers.catalog', 'providers.list', 'providers.get', 'providers.localEngine']) expect(can(lecture, m, WORKSPACE), m).toBe(true);
  });

  it('la Lecture ne change rien : aucune écriture, pas ses heures, pas de réponse à un sondage', () => {
    const lecture = onAlpha(BASE_PROFILES.read);
    for (const r of RULES.values()) {
      if (r.nature === 'read') continue;
      for (const t of ALL_TARGETS) if (!free(r.method, t)) expect(can(lecture, r.method, t), r.method).toBe(false);
    }
    for (const m of [...GRID_OWN_TIME_WRITES, 'survey.answer']) expect(can(lecture, m, onProject(ALPHA)), m).toBe(false);
  });

  it('tout profil lit tout le projet : la Lecture est comprise dans chacun', () => {
    const lecture = onAlpha(BASE_PROFILES.read);
    for (const [name, profile] of FAMILY) {
      const state = onAlpha(profile);
      for (const m of METHODS) for (const t of ALPHA_TARGETS) if (can(lecture, m, t)) expect(can(state, m, t), `${name} : ${m}`).toBe(true);
    }
  });

  it('historique et réglage de l’assistant : rendus par aucun profil (non tranché : refusé, choix à confirmer)', () => {
    for (const [name, profile] of FAMILY) for (const m of PROFILE_ASSISTANT_HISTORY_READS) expect(canSomewhere(onAlpha(profile), m, ALL_TARGETS), `${name} : ${m}`).toBe(false);
  });
});

describe('S2a, point 3 : Modification sans Suppression', () => {
  /** § 2.2, recopié en clair : chaque méthode, une par une. */
  const SECTION_2_2 = [
    'items.delete', 'items.restore', 'cardfile.remove', 'links.delete', 'board.archiveCards', 'board.archiveColumnCards', 'board.restoreCards', 'board.archiveTemplate',
    'board.restoreTemplate', 'report.remove', 'survey.remove', 'survey.removeResponse', 'board.removeColumn', 'label.remove', 'analysis.archive', 'analysis.restore',
    'communications.archive', 'board.archiveColumn', 'board.restoreColumn', 'rule.archive', 'rule.restore', 'automation.archiveButton', 'automation.archiveRepeat',
    'automation.restoreButton', 'automation.restoreRepeat', 'timesheets.erasePerson', 'meetings.removeAttachment', 'docReview.withdraw', 'documents.setArchived', 'imports.revert',
    'connectors.archive',
  ];

  it('« Modification » partout ne supprime rien et n’archive rien : chaque méthode du § 2.2 est refusée sur toute cible', () => {
    expect(SECTION_2_2).toHaveLength(31);
    const state = onAlpha(BASE_PROFILES.write);
    for (const m of SECTION_2_2) for (const t of ALL_TARGETS) expect(can(state, m, t), `${m} sur ${JSON.stringify(t)}`).toBe(false);
    // Et rien de ce qu'elle ouvre ne demande la Suppression.
    for (const m of METHODS) if (canSomewhere(state, m, ALL_TARGETS) && rule(m).status !== 'always' && !rule(m).anyAccount) expect(profileRightOf(m), m).toBe('edit');
    // Aujourd'hui, la Modification les a toutes : c'est le retrait voulu (réponse 2 de D-276).
    for (const m of SECTION_2_2) expect(canSomewhere(MODIFICATION_TODAY, m, ALPHA_TARGETS), m).toBe(true);
  });

  it('« Suppression » partout les ouvre toutes sur Alpha', () => {
    const state = onAlpha(BASE_PROFILES.delete);
    for (const m of SECTION_2_2) expect(canSomewhere(state, m, ALPHA_TARGETS), m).toBe(true);
    expect(SECTION_2_2.slice().sort()).toEqual([...PROFILE_DELETE_METHODS].sort());
  });

  it('la Suppression se donne rubrique par rubrique', () => {
    const tasks = onAlpha(prof({ taches: 'delete', risques: 'edit' }));
    expect(can(tasks, 'items.delete', typed(ALPHA, 'action'))).toBe(true);
    expect(can(tasks, 'items.restore', typed(ALPHA, 'action'))).toBe(true);
    expect(can(tasks, 'cardfile.remove', typed(ALPHA, 'action'))).toBe(true);
    expect(can(tasks, 'board.archiveTemplate', typed(ALPHA, 'action'))).toBe(true);
    expect(can(tasks, 'items.delete', typed(ALPHA, 'risque'))).toBe(false);
    expect(can(tasks, 'items.update', typed(ALPHA, 'risque'))).toBe(true);
    expect(can(tasks, 'items.delete', typed(ALPHA, 'cout'))).toBe(false);
    // Archiver des cartes : cible sans type, donc Suppression sur toutes les rubriques d'éléments.
    expect(can(tasks, 'board.archiveCards', onProject(ALPHA))).toBe(false);
    expect(can(onAlpha(ELEMENTS_DELETE), 'board.archiveCards', onProject(ALPHA))).toBe(true);
    expect(can(onAlpha(ELEMENTS_EDIT), 'board.archiveCards', onProject(ALPHA))).toBe(false);
    for (const missing of PROFILE_ELEMENT_RUBRICS) {
      const state = onAlpha(prof({ ...ELEMENTS_DELETE.cells, [missing]: 'edit' }));
      for (const m of ['board.archiveCards', 'board.archiveColumnCards', 'board.restoreCards', 'links.delete', 'imports.revert', 'connectors.archive']) expect(canSomewhere(state, m, ALPHA_TARGETS), `${m} sans ${missing}`).toBe(false);
    }
  });

  it('modules : pilotage, Temps, Réunions, Documents', () => {
    const edit = onAlpha(prof({ pilotage: 'edit', temps: 'edit', reunions: 'edit', documents: 'edit' }));
    const del = onAlpha(prof({ pilotage: 'delete', temps: 'delete', reunions: 'delete', documents: 'delete' }));
    // S2c-1 : attente changée. Avant : `survey.answer` ouverte par la Modification de « Projet et étapes ». Depuis S2c-1 : « à confirmer », refusée même en Suppression.
    for (const state of [edit, del]) expect(can(state, 'survey.answer', onProject(ALPHA))).toBe(false);
    for (const m of ['projects.update', 'survey.create', 'phases.plan', 'phases.decide', 'baselines.capture', 'rule.create', 'timesheets.setFor', 'timesheets.approve', 'timesheets.unapprove', 'finance.setCapacity']) {
      expect(can(edit, m, onProject(ALPHA)), m).toBe(true);
    }
    for (const m of ['report.remove', 'board.removeColumn', 'rule.archive', 'analysis.archive', 'timesheets.erasePerson']) {
      expect(can(edit, m, onProject(ALPHA)), m).toBe(false);
      expect(can(del, m, onProject(ALPHA)), m).toBe(true);
    }
    // Réunions : la réunion est un élément de la rubrique ; l'enregistrement est une entité de son module.
    expect(can(edit, 'meetings.schedule', typed(ALPHA, 'reunion'))).toBe(true);
    expect(can(edit, 'meetings.schedule', typed(ALPHA, 'action'))).toBe(false);
    expect(can(edit, 'meetings.publishMinutes', typed(ALPHA, 'reunion'))).toBe(true);
    expect(can(edit, 'recordings.startCapture', typed(ALPHA, 'reunion'))).toBe(true);
    expect(can(edit, 'recordings.startCapture', typed(ALPHA, 'action'))).toBe(false);
    expect(can(edit, 'recordings.transcribe', entity(ALPHA))).toBe(true);
    expect(can(edit, 'recordingShares.stop', entity(ALPHA))).toBe(true);
    expect(can(edit, 'meetings.removeAttachment', typed(ALPHA, 'reunion'))).toBe(false);
    expect(can(del, 'meetings.removeAttachment', typed(ALPHA, 'reunion'))).toBe(true);
    // Documents : documents et livrables ; archiver un document et retirer un circuit de visa demandent la Suppression.
    for (const t of ['document', 'livrable']) expect(can(edit, 'documents.importFile', typed(ALPHA, t)), t).toBe(true);
    expect(can(edit, 'documents.importFile', typed(ALPHA, 'action'))).toBe(false);
    expect(can(edit, 'docReview.open', typed(ALPHA, 'document'))).toBe(true);
    expect(can(edit, 'documents.setArchived', typed(ALPHA, 'document'))).toBe(false);
    expect(can(del, 'documents.setArchived', typed(ALPHA, 'document'))).toBe(true);
    expect(can(edit, 'docReview.withdraw', typed(ALPHA, 'document'))).toBe(false);
    expect(can(del, 'docReview.withdraw', typed(ALPHA, 'document'))).toBe(true);
    // Une rubrique de module seule n'ouvre aucun geste sur un élément d'une autre rubrique.
    expect(can(del, 'items.update', typed(ALPHA, 'action'))).toBe(false);
    expect(can(onAlpha(prof({ temps: 'delete' })), 'projects.update', onProject(ALPHA))).toBe(false);
  });

  // S2b, point 3 : attente changée. Avant : « restent refusées à tout profil quand la cible se résout au seul projet ».
  // Depuis S2b, chacune s'ouvre sur le projet selon la preuve lue dans son service (`equipe-droits-s2b-entites.test.ts`) ;
  // ce qui reste vrai ici : sans le droit voulu sur la rubrique de la méthode, rien ne s'ouvre.
  it('S2b : sans le droit sur sa rubrique, une méthode de module à cible « entité » reste refusée quand la cible se résout au seul projet', () => {
    const ENTITY_WRITES = [
      'meetings.moveAgendaPoint', 'meetings.removeAgendaPoint', 'meetings.updateAgendaPoint', 'meetings.removeAttachment', 'meetings.restoreAttachmentFile',
      'meetings.removeParticipant', 'meetings.updateParticipant', 'meetings.acceptProposal', 'meetings.rejectProposal', 'docReview.changeVisa', 'docReview.close',
      'docReview.giveVisa', 'docReview.inscribeVisa', 'docReview.withdraw', 'documents.generate', 'documents.syncExternal',
    ];
    let refused = 0;
    for (const [name, profile] of FAMILY) {
      const state = onAlpha(profile);
      for (const m of ENTITY_WRITES) {
        const held = profile.cells[m.startsWith('meetings.') ? 'reunions' : 'documents'];
        if (held === 'delete' || (held === 'edit' && profileRightOf(m) === 'edit')) continue;
        refused += 1;
        for (const t of [entity(ALPHA), onProject(ALPHA)]) expect(can(state, m, t), `${name} : ${m}`).toBe(false);
      }
    }
    expect(refused).toBeGreaterThan(200);
    // Elles passent quand la cible est un élément de la rubrique.
    const all = onAlpha(BASE_PROFILES.delete);
    for (const m of ENTITY_WRITES) expect(can(all, m, typed(ALPHA, m.startsWith('meetings.') ? 'reunion' : 'document')), m).toBe(true);
    // Les lectures de ce groupe sont dans la Lecture du projet entier.
    for (const m of ['meetings.slideDeck', 'documents.reusePlan', 'documents.inspectFile']) expect(can(onAlpha(BASE_PROFILES.read), m, entity(ALPHA)), m).toBe(true);
  });
});

describe('S2a, point 3 : « Contributeur » (Tâches et Risques)', () => {
  const state = onAlpha(CONTRIBUTEUR);

  it('change une tâche et un risque, pas le budget ni le reste ; ne supprime rien', () => {
    for (const t of ['action', 'risque']) {
      for (const m of ['items.create', 'items.update', 'items.transition', 'comment.add', 'checklist.add', 'label.attach', 'board.placeCard', 'proposals.create', 'proposals.accept', 'assistantFill.fill', 'assistantFill.preview']) {
        expect(can(state, m, typed(ALPHA, t)), `${m} sur ${t}`).toBe(true);
      }
      for (const m of ['items.delete', 'items.restore', 'cardfile.remove', 'board.archiveTemplate']) expect(can(state, m, typed(ALPHA, t)), `${m} sur ${t}`).toBe(false);
    }
    for (const t of ['cout', 'decision', 'changement', 'jalon', 'livrable', 'reunion', 'document', 'note', 'type-inconnu']) {
      for (const m of ['items.create', 'items.update', 'items.transition', 'comment.add', 'proposals.create', 'assistantFill.fill', 'assistantFill.preview']) expect(can(state, m, typed(ALPHA, t)), `${m} sur ${t}`).toBe(false);
      expect(can(state, 'items.get', typed(ALPHA, t)), `lit ${t}`).toBe(true);
    }
    for (const m of ['projects.update', 'timesheets.setFor', 'finance.setCapacity', 'meetings.schedule', 'documents.importFile']) expect(canSomewhere(state, m, ALPHA_TARGETS), m).toBe(false);
    for (const m of PROFILE_DELETE_METHODS) expect(canSomewhere(state, m, ALL_TARGETS), m).toBe(false);
  });

  it('« Contrôleur de budget » : change une ligne de budget, pas une tâche', () => {
    const budget = onAlpha(CONTROLEUR);
    expect(can(budget, 'items.update', typed(ALPHA, 'cout'))).toBe(true);
    expect(can(budget, 'items.update', typed(ALPHA, 'action'))).toBe(false);
    expect(can(budget, 'items.delete', typed(ALPHA, 'cout'))).toBe(false);
    expect(can(budget, 'finance.budget', onProject(ALPHA))).toBe(true);
  });

  it('rubrique non donnée : le refus ne nomme pas l’élément', () => {
    const d = judge(state, 'items.update', typed(ALPHA, 'cout'));
    expect(d.allowed).toBe(false);
    expect(d.message).not.toContain(SECRET);
    expect(d.message).not.toContain('objet-cout');
    expect(d.message).toContain('Modifier un objet');
  });

  it('gestes qui touchent toutes les rubriques : fermés à un profil partiel', () => {
    for (const m of ['board.moveAllCards', 'board.moveCards', 'board.sortColumn', 'label.create', 'label.setOnCards', 'rule.begin', 'automation.beginRun', 'links.create', 'links.update', 'imports.execute', 'connectors.create', 'providers.run', 'providers.ask', 'providers.preview', 'providers.askPreview', 'recordings.extractActions', 'recordingShares.publishProposals']) {
      expect(canSomewhere(state, m, ALL_TARGETS), m).toBe(false);
    }
  });
});

describe('S2a, point 3 : toutes les rubriques d’éléments', () => {
  const GESTURES = ['board.moveAllCards', 'board.moveCards', 'board.sortColumn', 'label.create', 'rule.begin', 'links.create', 'links.update', 'imports.execute', 'imports.mappings.save', 'connectors.create', 'providers.run', 'providers.ask', 'providers.preview', 'providers.askPreview', 'recordings.extractActions', 'recordingShares.publishProposals'];

  it('garde de l’assistant, de l’import, des liens et des gestes sans type : les huit rubriques d’éléments en Modification, Temps non compris', () => {
    const state = onAlpha(ELEMENTS_EDIT);
    for (const m of GESTURES) expect(canSomewhere(state, m, [onProject(ALPHA), entity(ALPHA)]), m).toBe(true);
    for (const m of GESTURES) expect(canSomewhere(onAlpha(prof({ temps: 'delete' })), m, ALL_TARGETS), `${m} avec Temps seul`).toBe(false);
  });

  it('une seule rubrique d’éléments manquante les ferme toutes, quelle qu’elle soit', () => {
    for (const missing of PROFILE_ELEMENT_RUBRICS) {
      const cells = { ...BASE_PROFILES.delete.cells };
      delete cells[missing];
      const state = onAlpha(prof(cells));
      for (const m of GESTURES) expect(canSomewhere(state, m, ALL_TARGETS), `${m} sans ${missing}`).toBe(false);
      // Les gestes sur un élément restent ouverts, type par type.
      expect(can(state, 'items.update', typed(ALPHA, missing === 'taches' ? 'risque' : 'action')), missing).toBe(true);
    }
  });

  it('gestes sur un élément dont le type est inconnu de la méthode : seulement avec toutes les rubriques d’éléments', () => {
    expect(can(onAlpha(ELEMENTS_EDIT), 'items.update', typed(ALPHA, 'type-inconnu'))).toBe(true);
    expect(can(onAlpha(prof({ ...ELEMENTS_EDIT.cells, autres: undefined })), 'items.update', typed(ALPHA, 'type-inconnu'))).toBe(false);
    expect(can(onAlpha(prof({ autres: 'edit' })), 'items.update', typed(ALPHA, 'note'))).toBe(true);
    expect(can(onAlpha(prof({ autres: 'edit' })), 'items.update', typed(ALPHA, 'type-inconnu'))).toBe(false);
  });
});

describe('S2a, point 3 : hors rubriques', () => {
  it('ses propres heures : dès une Modification quelque part sur le projet, jamais avec la Lecture seule, jamais sur Bêta', () => {
    for (const r of ACCESS_RUBRICS) {
      for (const right of ['edit', 'delete'] as const) {
        const state = onAlpha(prof({ [r]: right }));
        for (const m of GRID_OWN_TIME_WRITES) {
          expect(can(state, m, onProject(ALPHA)), `${m} avec ${r}`).toBe(true);
          expect(can(state, m, onProject(BETA)), `${m} sur Bêta`).toBe(false);
        }
      }
    }
    for (const m of GRID_OWN_TIME_WRITES) expect(canSomewhere(onAlpha(BASE_PROFILES.read), m, ALL_TARGETS), m).toBe(false);
    // Les heures des autres restent dans la rubrique Temps.
    expect(can(onAlpha(CONTRIBUTEUR), 'timesheets.setFor', onProject(ALPHA))).toBe(false);
  });

  it('liste des personnes : lue dès qu’une rubrique d’éléments est en Modification ; pas avec la Lecture seule ni avec Temps seul (choix à confirmer)', () => {
    expect(can(OBSERVER_TODAY, 'people.list', WORKSPACE)).toBe(true);
    expect(can(onAlpha(BASE_PROFILES.read), 'people.list', WORKSPACE)).toBe(false);
    expect(can(onAlpha(prof({ temps: 'delete' })), 'people.list', WORKSPACE)).toBe(false);
    for (const r of PROFILE_ELEMENT_RUBRICS) expect(can(onAlpha(prof({ [r]: 'edit' })), 'people.list', WORKSPACE), r).toBe(true);
  });

  it('tenir la liste des personnes : Modification sur toutes les rubriques d’un projet ; en retirer quelqu’un : jamais par un projet', () => {
    for (const m of PROFILE_PEOPLE_LIST_WRITES) {
      expect(can(onAlpha(BASE_PROFILES.write), m, WORKSPACE), m).toBe(true);
      expect(can(onAlpha(ELEMENTS_DELETE), m, WORKSPACE), `${m} sans Temps`).toBe(false);
      expect(can(onAlpha(CONTRIBUTEUR), m, WORKSPACE), `${m} pour Contributeur`).toBe(false);
    }
    expect(can(onAlpha(BASE_PROFILES.delete), 'people.remove', WORKSPACE)).toBe(false);
    expect(can(MODIFICATION_TODAY, 'people.remove', WORKSPACE)).toBe(true);
  });

  it('« Suppression » partout sur un seul projet : aucune des méthodes du cas 20, sauf la limite `boardmodel.*` (permise à tout compte par le catalogue)', () => {
    const state = onAlpha(BASE_PROFILES.delete);
    for (const m of [...PROFILE_OUTSIDE_PROJECT_DELETE_METHODS, ...PROFILE_OUTSIDE_PROJECT_DELETE_SIBLINGS]) {
      const limit = m === 'boardmodel.archive' || m === 'boardmodel.restore';
      expect(can(state, m, WORKSPACE), m).toBe(limit);
      // La limite ne vient pas du profil : un compte sans aucun droit l'a aussi.
      expect(can(onAlpha(null), m, WORKSPACE), `${m} sans profil`).toBe(limit);
    }
    for (const m of PROFILE_WORKSPACE_EDIT_METHODS) expect(can(state, m, WORKSPACE), m).toBe(rule(m).anyAccount === true);
  });

  it('écart exact entre « Modification » (profil) et « Partage : Modification » d’aujourd’hui sur Alpha : chaque perte est nommée', () => {
    const profile = onAlpha(BASE_PROFILES.write);
    const lostEverywhere: string[] = [];
    const lostOnEntityOnly: string[] = [];
    for (const m of METHODS) {
      const scope = reachable(m, [...ALPHA_TARGETS, WORKSPACE]);
      const lost = scope.filter((t) => can(MODIFICATION_TODAY, m, t) && !can(profile, m, t));
      if (lost.length === 0) continue;
      if (!canSomewhere(profile, m, scope)) lostEverywhere.push(m);
      // Méthode de module ouverte sur les éléments de sa rubrique : la perte ne compte que là où un appel réel peut tomber,
      // c'est-à-dire sur une cible résolue au seul projet, pour une méthode dont la cible n'est pas toujours un élément.
      else if (gridTargetTyping(rule(m).target) === 'mixed' && lost.some((t) => t.typeKey === undefined)) lostOnEntityOnly.push(m);
    }
    const named = [
      ...PROFILE_DELETE_METHODS, // réponses 2 et 3 de D-276
      ...PROFILE_WHOLE_PROJECT_METHODS, // cas 2
      'people.remove', // cas 20
      'people.merge', // S2b, point 2 : même droit que `people.remove` (avant : gardée par la Modification)
      ...PROFILE_ASSISTANT_HISTORY_READS, // non tranché : à confirmer
      // Non tranchés par la conception (à confirmer) : son compte Microsoft 365, la note d'un projet au portefeuille, un panneau d'extension.
      'connectors.m365Archive', 'connectors.m365Connect', 'connectors.m365Create', 'connectors.m365Disconnect', 'connectors.m365Test', 'portfolio.setScore', 'extensions.panelAction',
      // S2c-1 : attente changée. Avant : gardées par la Modification. Depuis S2c-1 : « à confirmer » (remplacent une réponse sans retour).
      ...Object.keys(PROFILE_PENDING_EDIT_METHODS),
    ];
    expect(lostEverywhere.sort()).toEqual([...named].sort());
    // S2b, point 3 : attente changée. Avant : quatorze méthodes refusées quand la cible se résout au seul projet
    // (`docReview.changeVisa`, `close`, `giveVisa`, `inscribeVisa`, `documents.generate`, `syncExternal`, `meetings.acceptProposal`,
    // `moveAgendaPoint`, `rejectProposal`, `removeAgendaPoint`, `removeParticipant`, `restoreAttachmentFile`, `updateAgendaPoint`,
    // `updateParticipant`). Depuis S2b, le profil « Modification » (neuf rubriques) n'en perd plus aucune.
    expect(lostOnEntityOnly.sort()).toEqual([]);
  });
});

describe('S2a, point 3 : profil donné sur tout l’espace', () => {
  it('forme : hors des projets, portée « espace » ; les écritures ont toutes une cible « espace » au catalogue', () => {
    for (const [name, profile] of FAMILY) {
      for (const p of compileProfileWorkspace(profile)) {
        expect(p.grant.kind, name).toBe('capability');
        expect(p.scope, name).toEqual({ kind: 'workspace' });
        expect(p.rule, name).toBeUndefined();
        const r = rule((p.grant as { method: string }).method);
        if (r.nature !== 'read') expect(r.target, `${name} : ${r.method}`).toEqual({ kind: 'workspace' });
        expect(r.nature, name).not.toBe('admin');
      }
    }
  });

  it('jamais plus que le Responsable de projet d’espace d’aujourd’hui, pour aucun profil', () => {
    const today = new Set<string>();
    for (const m of METHODS) ALL_TARGETS.forEach((t, i) => can(MANAGER_WORKSPACE_TODAY, m, t) && today.add(`${m}|${i}`));
    for (const [name, profile] of FAMILY) {
      const state = onWorkspace(profile);
      const more: string[] = [];
      for (const m of METHODS) ALL_TARGETS.forEach((t, i) => can(state, m, t) && !today.has(`${m}|${i}`) && more.push(`${m} sur ${JSON.stringify(t)}`));
      expect(more, name).toEqual([]);
    }
  });

  it('« Lecture » sur tout l’espace = Observateur d’espace d’aujourd’hui, sauf la liste des personnes', () => {
    const lecture = onWorkspace(BASE_PROFILES.read);
    const diff = new Set<string>();
    for (const m of METHODS) for (const t of ALL_TARGETS) if (can(lecture, m, t) !== can(OBSERVER_WORKSPACE_TODAY, m, t)) diff.add(m);
    expect([...diff]).toEqual(['people.list']);
  });

  it('profil partiel sur tout l’espace : aucune écriture à cible espace', () => {
    const partial: [string, AccessProfile][] = [
      ['Contributeur', CONTRIBUTEUR],
      ['éléments en Suppression (sans Temps)', ELEMENTS_DELETE],
      ['tout sauf Budget', prof({ ...BASE_PROFILES.delete.cells, budget: undefined })],
      ['Modification partout, Suppression sauf Temps', prof({ ...BASE_PROFILES.delete.cells, temps: 'edit' })],
    ];
    for (const [name, profile] of partial) {
      const state = onWorkspace(profile);
      const full = ACCESS_RUBRICS.every((r) => profile.cells[r] !== undefined);
      for (const r of RULES.values()) {
        if (r.nature !== 'write' || r.status === 'always' || r.anyAccount) continue;
        const allowed = [WORKSPACE, UNRESOLVED].some((t) => can(state, r.method, t));
        // Le dernier profil a toutes les rubriques en Modification : il a la Modification hors des projets, jamais la Suppression.
        if (full) expect(allowed && profileRightOf(r.method) === 'delete', `${name} : ${r.method}`).toBe(false);
        else expect(allowed, `${name} : ${r.method}`).toBe(false);
      }
    }
  });

  it('Modification sur toutes les rubriques sur tout l’espace : méthodes, modèles, portefeuille, packs, liste des personnes ; jamais archiver ni retirer', () => {
    const state = onWorkspace(BASE_PROFILES.write);
    for (const m of [...PROFILE_WORKSPACE_EDIT_METHODS, ...PROFILE_PEOPLE_LIST_WRITES]) expect(can(state, m, WORKSPACE), m).toBe(true);
    for (const m of [...PROFILE_OUTSIDE_PROJECT_DELETE_METHODS, ...PROFILE_OUTSIDE_PROJECT_DELETE_SIBLINGS]) expect(can(state, m, WORKSPACE), m).toBe(rule(m).anyAccount === true);
    // Écritures d'espace non tranchées : refusées, même à ce profil.
    for (const m of ['resources.setRate', 'extensions.run', 'extensions.create', 'providers.test', 'documents.setFolder', 'connectors.m365Connect']) expect(can(state, m, WORKSPACE), m).toBe(false);
  });

  it('Suppression sur toutes les rubriques sur tout l’espace : les cinq méthodes du cas 20 et leurs sœurs', () => {
    const state = onWorkspace(BASE_PROFILES.delete);
    for (const m of [...PROFILE_OUTSIDE_PROJECT_DELETE_METHODS, ...PROFILE_OUTSIDE_PROJECT_DELETE_SIBLINGS, ...PROFILE_WORKSPACE_EDIT_METHODS]) expect(can(state, m, WORKSPACE), m).toBe(true);
    for (const m of PROFILE_WHOLE_PROJECT_METHODS) expect(canSomewhere(state, m, ALL_TARGETS), m).toBe(false);
  });
});

describe('S2a, point 3 : plusieurs profils', () => {
  const A = prof({ pilotage: 'edit', taches: 'edit', risques: 'edit', decisions: 'edit' });
  const B = prof({ budget: 'edit', reunions: 'edit', documents: 'edit', autres: 'edit' });

  it('`mergeProfiles` : le plus large par rubrique ; un `null` n’apporte rien ; aucun profil lisible : `null`', () => {
    expect(mergeProfiles([])).toBeNull();
    expect(mergeProfiles([null])).toBeNull();
    expect(mergeProfiles([null, null])).toBeNull();
    expect(mergeProfiles([null, CONTRIBUTEUR])).toEqual(CONTRIBUTEUR);
    expect(mergeProfiles([BASE_PROFILES.read])).toEqual(BASE_PROFILES.read);
    expect(mergeProfiles([BASE_PROFILES.read, null])).toEqual(BASE_PROFILES.read);
    expect(mergeProfiles([prof({ taches: 'edit', budget: 'delete' }), prof({ taches: 'delete', risques: 'edit' }), prof({ budget: 'edit' })])).toEqual(prof({ taches: 'delete', risques: 'edit', budget: 'delete' }));
    expect(mergeProfiles([CONTRIBUTEUR, CONTROLEUR])).toEqual(prof({ taches: 'edit', risques: 'edit', budget: 'edit' }));
    // Un profil refusé par le schéma compte comme illisible.
    expect(mergeProfiles([{ ...CONTRIBUTEUR, version: 2 } as unknown as AccessProfile])).toBeNull();
    expect(mergeProfiles([{ ...BASE_PROFILES.delete, version: 2 } as unknown as AccessProfile, CONTROLEUR])).toEqual(CONTROLEUR);
    const merged = mergeProfiles([A, B, BASE_PROFILES.read])!;
    expect(accessProfileSchema.safeParse(merged).success).toBe(true);
    expect(merged).toEqual(ELEMENTS_EDIT);
    // Les profils reçus ne sont pas modifiés.
    expect(A.cells).toEqual({ pilotage: 'edit', taches: 'edit', risques: 'edit', decisions: 'edit' });
  });

  it('deux profils partiels qui couvrent ensemble les huit rubriques : les gestes « toutes les rubriques » sont ouverts par leur maximum, pas par leur addition', () => {
    const GESTURES = ['board.moveAllCards', 'links.create', 'imports.execute', 'providers.run', 'label.create'];
    const merged = onAlpha(mergeProfiles([A, B]));
    const separate = world([...compileProfile(A, ALPHA, TYPES), ...compileProfile(B, ALPHA, TYPES)]);
    for (const m of GESTURES) {
      expect(can(merged, m, onProject(ALPHA)), `${m} par le maximum`).toBe(true);
      expect(can(separate, m, onProject(ALPHA)), `${m} par l’addition`).toBe(false);
    }
    // S'il manque une rubrique, ils restent fermés.
    const short = onAlpha(mergeProfiles([A, prof({ budget: 'edit', reunions: 'edit', documents: 'edit' })]));
    for (const m of GESTURES) expect(can(short, m, onProject(ALPHA)), `${m} sans « Autres éléments »`).toBe(false);
    // Le maximum ne donne jamais la Suppression à qui n'a que des Modifications.
    for (const m of PROFILE_DELETE_METHODS) expect(canSomewhere(merged, m, ALL_TARGETS), m).toBe(false);
  });

  it('un niveau de partage et un profil : le plus large par rubrique', () => {
    const merged = mergeProfiles([BASE_PROFILES.write, prof({ taches: 'delete' })])!;
    const state = onAlpha(merged);
    expect(can(state, 'items.delete', typed(ALPHA, 'action'))).toBe(true);
    expect(can(state, 'items.delete', typed(ALPHA, 'risque'))).toBe(false);
    expect(can(state, 'items.update', typed(ALPHA, 'risque'))).toBe(true);
    expect(can(state, 'board.moveAllCards', onProject(ALPHA))).toBe(true);
    expect(can(state, 'board.archiveCards', onProject(ALPHA))).toBe(false);
  });
});
