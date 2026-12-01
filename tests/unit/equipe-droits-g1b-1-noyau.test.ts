/**
 * EQUIPE-DROITS, G1b-1 — la grille dans l'état de décision, noyau pur (D-274 ; fiche EQUIPE-DROITS, tranche G1b-1 ; conception
 * `docs/conception/grille-droits-2026-11-27.md` § 3.2 à 3.6). Rien n'est ouvert : la garde `UNSUPPORTED` du contrat G0 reste.
 *
 * - réponse 17 : « Importer : Modifier » n'est compilé que si les dix lignes d'éléments sont au moins sur Modifier ;
 * - réponse 28 : `people.list` (lecture seule) dès qu'une ligne d'éléments est au moins sur Modifier ;
 * - `gridGrants` : liste à part de l'état, lue par `grantsFor` et `heldPermissions`, jamais rangée dans `roles` (C8) ;
 * - `isSystemRole` : les trois rôles de partage et le rôle personnalisé ;
 * - réception (`projectReach`) : seize sujets au moins sur Voir → `entire` ; sinon `partial` ; grille incomprise → rien.
 *
 * Prénoms : Paul (accès personnalisé à Alpha), Tom (Lecture sur Alpha), Sophie (N+1 de Paul), Nadia (lit tout l'espace),
 * Hugo (compte désactivé).
 */
import { describe, expect, it } from 'vitest';
import { projectReach } from '../../src/backend/modules/access/reach';
import { API_MODULE_PARAMS } from '../../src/core/contracts/api';
import {
  ACCESS_GRID_FORMAT,
  ACCESS_GRID_LINES,
  type AccessAccount,
  type AccessAssignment,
  type AccessGrid,
  type AccessGridLineKey,
  type AccessLevel,
  type AccessRole,
} from '../../src/core/contracts/api/access';
import {
  CUSTOM_SHARING_ROLE_ID,
  CUSTOM_SHARING_ROLE_NAME,
  GRID_CAPABILITY_PLACES,
  GRID_ELEMENT_LINES,
  SHARING_ROLE_IDS,
  SHARING_ROLE_PERMISSIONS,
  buildRules,
  compileGrid,
  compileGridGrants,
  decide,
  derivedReads,
  grantsFor,
  gridPlaceOf,
  heldPermissions,
  isSharingRole,
  isSystemRole,
  levelOfRole,
  type AccessState,
  type CallTarget,
  type GridTypeDef,
} from '../../src/core/access';

const RULES = buildRules(API_MODULE_PARAMS);
const ALPHA = '01JG1B10000000000000ALPHA0';
const BETA = '01JG1B100000000000000BETA0';
const names = (id: string) => (id === ALPHA ? 'Alpha' : id === BETA ? 'Bêta' : id);
const subject = { title: 'Élément', state: null, fields: {} };

const TYPES: readonly GridTypeDef[] = [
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
];

const grid = (cells: Partial<Record<AccessGridLineKey, AccessLevel>>): AccessGrid => ({ format: ACCESS_GRID_FORMAT, version: 1, cells });
const TEN_EDIT = Object.fromEntries(GRID_ELEMENT_LINES.map((l) => [l, 'edit'])) as AccessGrid['cells'];
const ALL_VIEW = grid(Object.fromEntries(ACCESS_GRID_LINES.map((l) => [l.key, 'view'])));

const account = (id: string, name: string, extra: Partial<AccessAccount> = {}): AccessAccount => ({ id, name, active: true, note: '', createdAt: '', createdBy: '', rev: 1, ...extra });
const PAUL = account('acc-paul', 'Paul', { managerId: 'acc-sophie' });
const TOM = account('acc-tom', 'Tom');
const SOPHIE = account('acc-sophie', 'Sophie');
const NADIA = account('acc-nadia', 'Nadia');
const HUGO = account('acc-hugo', 'Hugo', { active: false });

const role = (id: string, name: string, permissions: AccessRole['permissions']): AccessRole => ({ id, name, description: '', permissions: permissions.map((p) => structuredClone(p)), fromPreset: null, createdAt: '', rev: 1 });
const ROLES: AccessRole[] = [
  role(SHARING_ROLE_IDS.read, 'Partage : Lecture', [...SHARING_ROLE_PERMISSIONS[SHARING_ROLE_IDS.read]]),
  role(SHARING_ROLE_IDS.write, 'Partage : Modification', [...SHARING_ROLE_PERMISSIONS[SHARING_ROLE_IDS.write]]),
  role(CUSTOM_SHARING_ROLE_ID, CUSTOM_SHARING_ROLE_NAME, []),
  role('role-lecteur-espace', 'Lecteur de l’espace', [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }]),
];
const onAlpha = { kind: 'project', projectId: ALPHA } as const;
const custom = (who: AccessAccount, g: AccessGrid | null, id = `asg-grille-${who.id}`): AccessAssignment => ({ id, accountId: who.id, roleId: CUSTOM_SHARING_ROLE_ID, scope: onAlpha, createdAt: '', createdBy: '', grid: g });
const assigned = (who: AccessAccount, roleId: string, scope: AccessAssignment['scope'] = onAlpha): AccessAssignment => ({ id: `asg-${roleId}-${who.id}`, accountId: who.id, roleId, scope, createdAt: '', createdBy: '' });

/** État tel que le service le lit : `gridGrants` et `derivedReads` calculés, jamais rangés dans `roles`. */
function stateOf(assignments: AccessAssignment[], types: readonly GridTypeDef[] | null = TYPES): AccessState {
  const accounts = [PAUL, TOM, SOPHIE, NADIA, HUGO];
  return {
    accounts,
    roles: ROLES,
    assignments,
    derivedReads: derivedReads(accounts, assignments, ROLES, RULES),
    gridGrants: compileGridGrants(assignments, (projectId) => (projectId === ALPHA ? types : null)),
  };
}

const may = (state: AccessState, who: AccessAccount, method: string, target: CallTarget) => decide({ rule: RULES.get(method)!, target, account: who, state, projectName: names }).allowed;
const item = (typeKey: string, projectId = ALPHA): CallTarget => ({ projectId, typeKey, objectId: `obj-${typeKey}-${projectId}`, subject });
const paulWith = (cells: Partial<Record<AccessGridLineKey, AccessLevel>>) => stateOf([custom(PAUL, grid(cells))]);

const IMPORT_WRITES = GRID_CAPABILITY_PLACES['import:edit']!;
const IMPORT_READS = GRID_CAPABILITY_PLACES['import:view']!;
const grantedOn = (state: AccessState, who: AccessAccount, methods: readonly string[], target: CallTarget) => methods.filter((m) => may(state, who, m, target)).sort();

describe('G1b-1, réponse 17 : « Importer : Modifier » seulement s’il modifie tout (par `decide`)', () => {
  it('Paul, « Importer : Modifier » et « Risques : Aucun » : aucune écriture de la ligne `import` ; les lectures de la ligne restent', () => {
    const state = paulWith({ ...TEN_EDIT, risques: 'none', import: 'edit' });
    expect(grantedOn(state, PAUL, IMPORT_WRITES, { projectId: ALPHA })).toEqual([]);
    expect(grantedOn(state, PAUL, IMPORT_WRITES, item('action'))).toEqual([]);
    expect(grantedOn(state, PAUL, IMPORT_READS, { projectId: ALPHA })).toEqual([...IMPORT_READS].sort());
  });

  it('une seule ligne d’éléments sous Modifier suffit à fermer, que la méthode lui donne un type ou non', () => {
    for (const line of GRID_ELEMENT_LINES) {
      const state = stateOf([custom(PAUL, grid({ ...TEN_EDIT, [line]: 'view', import: 'edit' }))], [{ key: 'action', traits: ['action'] }]);
      expect(grantedOn(state, PAUL, IMPORT_WRITES, { projectId: ALPHA }), line).toEqual([]);
    }
  });

  it('dix lignes sur Modifier : les écritures de la ligne `import` sont accordées sur Alpha, jamais sur Bêta', () => {
    const state = paulWith({ ...TEN_EDIT, import: 'edit' });
    expect(grantedOn(state, PAUL, IMPORT_WRITES, { projectId: ALPHA })).toEqual([...IMPORT_WRITES].sort());
    expect(grantedOn(state, PAUL, IMPORT_WRITES, { projectId: BETA })).toEqual([]);
  });

  it('« Importer : Voir » seul : lectures de la ligne inchangées, aucune écriture ; monter une case ne retire jamais rien', () => {
    const view = paulWith({ import: 'view' });
    expect(grantedOn(view, PAUL, IMPORT_READS, { projectId: ALPHA })).toEqual([...IMPORT_READS].sort());
    expect(grantedOn(view, PAUL, IMPORT_WRITES, { projectId: ALPHA })).toEqual([]);
    const text = (cells: Partial<Record<AccessGridLineKey, AccessLevel>>) => new Set(compileGrid(grid(cells), ALPHA, TYPES).map((p) => JSON.stringify(p)));
    const lower = text({ ...TEN_EDIT, risques: 'none', import: 'view' });
    const higher = text({ ...TEN_EDIT, risques: 'none', import: 'edit' });
    expect([...lower].filter((p) => !higher.has(p))).toEqual([]);
  });
});

describe('G1b-1 : la grille dans l’état de décision (`gridGrants`), par `decide`', () => {
  const paul = paulWith({ actions: 'view', budget: 'edit', temps: 'validate' });

  it('Paul sur Alpha (Actions : Voir ; Budget : Modifier ; Temps : Valider) : lit une action, pas un risque ni une réunion ; écrit une ligne de budget', () => {
    expect(may(paul, PAUL, 'items.get', item('action'))).toBe(true);
    expect(may(paul, PAUL, 'items.get', item('risque'))).toBe(false);
    expect(may(paul, PAUL, 'items.get', item('reunion'))).toBe(false);
    expect(may(paul, PAUL, 'meetings.get', item('reunion'))).toBe(false);
    expect(may(paul, PAUL, 'items.update', item('cout'))).toBe(true);
    expect(may(paul, PAUL, 'items.update', item('action'))).toBe(false);
    expect(may(paul, PAUL, 'timesheets.approve', { projectId: ALPHA })).toBe(true);
    expect(may(paul, PAUL, 'projects.get', { projectId: ALPHA })).toBe(true);
  });

  it('rien sur Bêta, ni sur l’espace hors socle', () => {
    expect(may(paul, PAUL, 'projects.get', { projectId: BETA })).toBe(false);
    expect(may(paul, PAUL, 'items.get', item('action', BETA))).toBe(false);
    expect(may(paul, PAUL, 'items.update', item('cout', BETA))).toBe(false);
    expect(may(paul, PAUL, 'projects.list', { projectId: null })).toBe(true);
    expect(may(paul, PAUL, 'methods.list', { projectId: null })).toBe(true);
    for (const m of ['portfolio.dependencies', 'resources.person', 'people.add', 'access.accounts', 'backup.create']) expect(may(paul, PAUL, m, { projectId: null }), m).toBe(false);
    // « Budget : Modifier » est une ligne d'éléments sur Modifier : la liste des personnes est lue (réponse 28, plus bas).
    expect(may(paul, PAUL, 'people.list', { projectId: null })).toBe(true);
  });

  it('la raison rendue nomme le rôle « Partage : Personnalisé » et l’attribution ; le rôle garde zéro permission dans `roles`', () => {
    const d = decide({ rule: RULES.get('items.get')!, target: item('action'), account: PAUL, state: paul, projectName: names });
    expect(d.reasons.map((r) => [r.assignmentId, r.roleId, r.roleName])).toEqual([['asg-grille-acc-paul', CUSTOM_SHARING_ROLE_ID, CUSTOM_SHARING_ROLE_NAME]]);
    expect(d.message).toContain('« Partage : Personnalisé »');
    expect(paul.roles.find((r) => r.id === CUSTOM_SHARING_ROLE_ID)!.permissions).toEqual([]);
  });

  it('`heldPermissions` et `grantsFor` lisent les mêmes entrées, bornées au projet de l’attribution', () => {
    const held = heldPermissions(paul, PAUL.id);
    expect(held.length).toBe(paul.gridGrants![0]!.permissions.length);
    expect(held.every((h) => h.rule === null && h.scope.kind !== 'workspace' && h.scope.kind !== 'object' && h.scope.projectId === ALPHA)).toBe(true);
    expect(grantsFor(paul, PAUL.id, RULES.get('items.get')!, names).map((g) => g.scope)).toEqual([
      { kind: 'type', typeKey: 'action', projectId: ALPHA },
      { kind: 'type', typeKey: 'cout', projectId: ALPHA },
    ]);
    // Une entrée dont une permission viserait un autre projet n'ouvre rien hors du projet de l'attribution.
    const forged: AccessState = { ...paul, gridGrants: [{ ...paul.gridGrants![0]!, permissions: [{ grant: { kind: 'capability', method: 'projects.get' }, scope: { kind: 'project', projectId: BETA } }, { grant: { kind: 'capability', method: 'items.get' }, scope: { kind: 'workspace' } }] }] };
    expect(may(forged, PAUL, 'projects.get', { projectId: BETA })).toBe(false);
    expect(may(forged, PAUL, 'items.get', item('action', BETA))).toBe(false);
    expect(may(forged, PAUL, 'items.get', item('action'))).toBe(true);
    expect(heldPermissions(forged, PAUL.id).map((h) => h.scope)).toEqual([{ kind: 'project', projectId: ALPHA }]);
  });

  it('ses heures (réponse 15) : Paul, grille vide, saisit ses heures et son reste à faire sur Alpha, pas sur Bêta ; jamais celles des autres', () => {
    const empty = paulWith({});
    for (const m of ['timesheets.set', 'timesheets.setRemaining']) {
      expect(may(empty, PAUL, m, { projectId: ALPHA }), m).toBe(true);
      expect(may(empty, PAUL, m, { projectId: BETA }), m).toBe(false);
      expect(may(empty, PAUL, m, { projectId: null }), m).toBe(false);
    }
    expect(may(empty, PAUL, 'timesheets.setFor', { projectId: ALPHA })).toBe(false);
    expect(may(empty, PAUL, 'timesheets.approve', { projectId: ALPHA })).toBe(false);
  });

  it('témoin (réponse 16) : Tom, en Lecture sur Alpha, ne saisit pas ses heures', () => {
    const state = stateOf([assigned(TOM, SHARING_ROLE_IDS.read)]);
    expect(may(state, TOM, 'items.get', item('action'))).toBe(true);
    expect(may(state, TOM, 'timesheets.set', { projectId: ALPHA })).toBe(false);
    expect(may(state, TOM, 'timesheets.setRemaining', { projectId: ALPHA })).toBe(false);
  });

  it('C6 : grille `null`, refusée par le schéma, sur un autre rôle, de portée espace, ou projet sans méthode lisible → aucune entrée, aucun droit', () => {
    const v2 = { format: ACCESS_GRID_FORMAT, version: 2, cells: { actions: 'view' } } as unknown as AccessGrid;
    const unknownLine = { format: ACCESS_GRID_FORMAT, version: 1, cells: { inconnu: 'view' } } as unknown as AccessGrid;
    const cases: [string, AccessAssignment[], (readonly GridTypeDef[] | null)?][] = [
      ['grille null', [custom(PAUL, null)]],
      ['version 2', [custom(PAUL, v2)]],
      ['sujet inconnu', [custom(PAUL, unknownLine)]],
      ['autre rôle', [{ ...assigned(PAUL, 'role-inconnu'), grid: ALL_VIEW }]],
      ['portée espace', [{ ...custom(PAUL, ALL_VIEW), scope: { kind: 'workspace' } }]],
      ['méthode illisible', [custom(PAUL, ALL_VIEW)], null],
    ];
    for (const [label, assignments, types] of cases) {
      const state = stateOf(assignments, types === undefined ? TYPES : types);
      expect(state.gridGrants, label).toEqual([]);
      expect(may(state, PAUL, 'projects.get', { projectId: ALPHA }), label).toBe(false);
      expect(grantsFor(state, PAUL.id, RULES.get('projects.list')!, names), label).toEqual([]);
      expect(may(state, PAUL, 'timesheets.set', { projectId: ALPHA }), label).toBe(false);
      expect(heldPermissions(state, PAUL.id), label).toEqual([]);
    }
  });

  it('C8 : Sophie, N+1 de Paul, ne lit pas Alpha par l’accès personnalisé de Paul, même avec tout sur Voir', () => {
    const state = stateOf([custom(PAUL, ALL_VIEW)]);
    expect(may(state, PAUL, 'items.get', item('risque'))).toBe(true);
    expect(state.derivedReads).toEqual([]);
    expect(may(state, SOPHIE, 'projects.get', { projectId: ALPHA })).toBe(false);
    expect(may(state, SOPHIE, 'items.get', item('action'))).toBe(false);
    expect(heldPermissions(state, SOPHIE.id)).toEqual([]);
    // Témoin : avec Lecture, Sophie lit bien Alpha par son subordonné.
    const read = stateOf([assigned(PAUL, SHARING_ROLE_IDS.read)]);
    expect(may(read, SOPHIE, 'projects.get', { projectId: ALPHA })).toBe(true);
  });

  it('C7 : Nadia lit tout l’espace et a une grille sur Alpha → elle lit tout Alpha, et y modifie ce que la grille dit', () => {
    const state = stateOf([assigned(NADIA, 'role-lecteur-espace', { kind: 'workspace' }), custom(NADIA, grid({ risques: 'edit' }))]);
    expect(may(state, NADIA, 'items.get', item('reunion'))).toBe(true);
    expect(may(state, NADIA, 'items.get', item('action', BETA))).toBe(true);
    expect(may(state, NADIA, 'items.update', item('risque'))).toBe(true);
    expect(may(state, NADIA, 'items.update', item('action'))).toBe(false);
    expect(may(state, NADIA, 'items.update', item('risque', BETA))).toBe(false);
  });

  it('Hugo, compte désactivé : sa grille n’accorde rien', () => {
    const state = stateOf([custom(HUGO, ALL_VIEW)]);
    expect(may(state, HUGO, 'projects.get', { projectId: ALPHA })).toBe(false);
  });
});

describe('G1b-1, réponse 28 : la liste des personnes, en lecture, dès qu’une ligne d’éléments est sur Modifier', () => {
  const PEOPLE_WRITES = ['people.add', 'people.rename', 'people.setAccount', 'people.remove', 'people.merge', 'people.unmerge', 'people.markDistinct', 'people.unmarkDistinct'];

  it('place de `people.list` : une clé à elle, ni au socle, ni hors grille ; les écritures `people.*` et `resources.person` restent hors grille', () => {
    expect(gridPlaceOf('people.list', RULES.get('people.list')!)).toBe('personnes');
    expect(GRID_CAPABILITY_PLACES.personnes).toEqual(['people.list']);
    for (const m of [...PEOPLE_WRITES, 'resources.person']) expect(gridPlaceOf(m, RULES.get(m)!), m).toBe('hors-grille');
  });

  it('Paul, « Actions : Modifier » : `people.list` accordé (sur l’espace, par `anyScope`) ; aucune écriture `people.*`, ni `resources.person`', () => {
    const state = paulWith({ actions: 'edit' });
    expect(may(state, PAUL, 'people.list', { projectId: null })).toBe(true);
    expect(compileGrid(grid({ actions: 'edit' }), ALPHA, TYPES).filter((p) => (p.grant as { method: string }).method.startsWith('people.'))).toEqual([
      { grant: { kind: 'capability', method: 'people.list' }, scope: { kind: 'project', projectId: ALPHA } },
    ]);
    for (const m of [...PEOPLE_WRITES, 'resources.person']) expect(may(state, PAUL, m, { projectId: null }), m).toBe(false);
  });

  it('« Actions : Voir » seul, ou tout sur Voir, ou une ligne de module sur Modifier : refusé', () => {
    expect(may(paulWith({ actions: 'view' }), PAUL, 'people.list', { projectId: null })).toBe(false);
    expect(may(stateOf([custom(PAUL, ALL_VIEW)]), PAUL, 'people.list', { projectId: null })).toBe(false);
    expect(may(paulWith({ projet: 'edit', temps: 'validate', reunions: 'view', enregistrements: 'view' }), PAUL, 'people.list', { projectId: null })).toBe(false);
  });

  it('chacune des dix lignes d’éléments, sur Modifier ou Valider, suffit', () => {
    for (const line of GRID_ELEMENT_LINES) {
      expect(may(paulWith({ [line]: 'edit' }), PAUL, 'people.list', { projectId: null }), line).toBe(true);
      expect(may(paulWith({ [line]: 'validate' }), PAUL, 'people.list', { projectId: null }), line).toBe(true);
    }
  });
});

describe('G1b-1 : verrou commun des rôles système', () => {
  it('`isSystemRole` : vrai pour Lecture, Modification, Propriétaire et Personnalisé ; faux pour un rôle libre', () => {
    for (const id of [...Object.values(SHARING_ROLE_IDS), CUSTOM_SHARING_ROLE_ID]) expect(isSystemRole(id), id).toBe(true);
    for (const id of ['role-lecteur-espace', '', 'systeme', 'derive-n-plus-un']) expect(isSystemRole(id), id).toBe(false);
  });

  it('le rôle personnalisé reste hors du partage simple : ni `isSharingRole`, ni niveau', () => {
    expect(isSharingRole(CUSTOM_SHARING_ROLE_ID)).toBe(false);
    expect(levelOfRole(CUSTOM_SHARING_ROLE_ID)).toBeNull();
    expect(Object.values(SHARING_ROLE_IDS)).toEqual(['systeme-lecture', 'systeme-modification', 'systeme-proprietaire']);
  });
});

describe('G1b-1 : réception d’un accès personnalisé (`projectReach`)', () => {
  const reach = (state: AccessState, who: AccessAccount, projectId = ALPHA) => projectReach({ state, account: who, projectId, rules: RULES, itemProject: () => null });

  it('un sujet sur Aucun → `partial` ; seize sujets au moins sur Voir → `entire`', () => {
    expect(reach(paulWith({ actions: 'view', budget: 'edit', temps: 'validate' }), PAUL)).toBe('partial');
    expect(reach(paulWith({}), PAUL)).toBe('partial');
    expect(reach(stateOf([custom(PAUL, ALL_VIEW)]), PAUL)).toBe('entire');
    expect(reach(stateOf([custom(PAUL, grid(Object.fromEntries(ACCESS_GRID_LINES.map((l) => [l.key, l.max]))))]), PAUL)).toBe('entire');
  });

  it('quinze sujets ne suffisent pas : chaque sujet retiré, un à un, donne `partial` (tout le reste au plus haut)', () => {
    for (const line of ACCESS_GRID_LINES) {
      if (line.min !== 'none') continue;
      // `enregistrements` ne dépasse jamais `reunions` (contrat) : les deux descendent ensemble.
      const cells = Object.fromEntries(ACCESS_GRID_LINES.map((l) => [l.key, l.max])) as AccessGrid['cells'];
      cells[line.key] = 'none';
      if (line.key === 'reunions') cells.enregistrements = 'none';
      expect(reach(stateOf([custom(PAUL, grid(cells))]), PAUL), line.key).toBe('partial');
    }
    // Paul a tout sur Modifier sauf « Risques : Aucun » (exemple de la décision (d)) : copies en lecture seule.
    expect(reach(paulWith({ ...TEN_EDIT, risques: 'none', projet: 'edit', temps: 'edit', enregistrements: 'edit', historique: 'view', import: 'edit', ia: 'edit' }), PAUL)).toBe('partial');
  });

  it('rien sur Bêta ; grille incomprise → `none` ; Hugo, compte désactivé → `none` ; Sophie (N+1) → `none`', () => {
    const all = stateOf([custom(PAUL, ALL_VIEW), custom(HUGO, ALL_VIEW)]);
    expect(reach(all, PAUL, BETA)).toBe('none');
    expect(reach(all, HUGO)).toBe('none');
    expect(reach(all, SOPHIE)).toBe('none');
    expect(reach(stateOf([custom(PAUL, null)]), PAUL)).toBe('none');
    expect(reach(stateOf([custom(PAUL, { format: ACCESS_GRID_FORMAT, version: 2, cells: {} } as unknown as AccessGrid)]), PAUL)).toBe('none');
    // Méthode du projet illisible : rien de compilé, rien de reçu.
    expect(reach(stateOf([custom(PAUL, ALL_VIEW)], null), PAUL)).toBe('none');
  });

  it('les autres attributions gardent la règle d’aujourd’hui : Nadia, qui lit tout l’espace, reste `entire` ; Tom en Lecture aussi', () => {
    const state = stateOf([assigned(NADIA, 'role-lecteur-espace', { kind: 'workspace' }), custom(NADIA, grid({ risques: 'edit' })), assigned(TOM, SHARING_ROLE_IDS.read)]);
    expect(reach(state, NADIA)).toBe('entire');
    expect(reach(state, NADIA, BETA)).toBe('entire');
    expect(reach(state, TOM)).toBe('entire');
    expect(reach(state, TOM, BETA)).toBe('none');
  });
});
