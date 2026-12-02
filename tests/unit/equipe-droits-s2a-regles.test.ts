/**
 * EQUIPE-DROITS, S2a, point 6 — règle, bouton ou répétition qui **archive** (conception § 2.1, règle 3 ; réponse 3 de
 * D-276 : archiver = Suppression). Un compte en Modification partout, sans Suppression, ne l'exécute pas (`decide` refuse
 * `board.archiveCards`), ne la crée pas et ne la change pas : `decide` ne voit pas les paramètres de `rule.create`, donc une
 * fonction pure juge les actions ; S3a l'appellera sur `rule.create`, `rule.update`, `automation.saveButton`.
 */
import { describe, expect, it } from 'vitest';
import { API_MODULE_PARAMS } from '../../src/core/contracts/api';
import { ACCESS_PROFILE_FORMAT, ACCESS_PROFILE_VERSION, type AccessProfile } from '../../src/core/contracts/api/access';
import { BASE_PROFILES, buildRules, compileProfile, decide, profileGrants, profileRightOf, ruleActionsNeedDelete, type AccessState, type CallTarget } from '../../src/core/access';
import { ACTION_KINDS, type RuleAction } from '../../src/core/domain/automation-rules';
import { STEP_KINDS } from '../../src/core/domain/automation-steps';

const RULES = buildRules(API_MODULE_PARAMS);
const ALPHA = '01JS2A00000000000000ALPHA0';
const PAUL = { id: 'paul', name: 'Paul', active: true };
const state = (profile: AccessProfile): AccessState => {
  const accounts: AccessState['accounts'] = [{ ...PAUL, note: '', createdAt: '', createdBy: '', rev: 1 }];
  const roles: AccessState['roles'] = [{ id: 'role', name: 'Profil', description: '', permissions: compileProfile(profile, ALPHA, [{ key: 'action', traits: ['action'] }]), fromPreset: null, createdAt: '', rev: 1 }];
  const assignments: AccessState['assignments'] = [{ id: 'a', accountId: PAUL.id, roleId: 'role', scope: { kind: 'workspace' }, createdAt: '', createdBy: '' }];
  // S3a-1b : champ obligatoire, toujours calculé.
  return { accounts, roles, assignments, profileGrants: profileGrants(accounts, roles, assignments, []) };
};
const can = (profile: AccessProfile, method: string): boolean => {
  const target: CallTarget = { projectId: ALPHA };
  return decide({ rule: RULES.get(method)!, target, account: PAUL, state: state(profile), projectName: () => 'Alpha' }).allowed;
};

const SAMPLE: Record<RuleAction['kind'], RuleAction> = {
  move: { kind: 'move', column: 'colonne' },
  label: { kind: 'label', mode: 'add', label: 'etiquette' },
  done: { kind: 'done', done: true },
  comment: { kind: 'comment', text: 'fait' },
  archive: { kind: 'archive' },
};

describe('S2a, point 6 : règle, bouton ou répétition qui archive', () => {
  it('`ruleActionsNeedDelete` regarde les actions : seule « archiver » demande la Suppression', () => {
    expect(ruleActionsNeedDelete([])).toBe(false);
    for (const kind of ACTION_KINDS) expect(ruleActionsNeedDelete([SAMPLE[kind]]), kind).toBe(kind === 'archive');
    expect(ruleActionsNeedDelete([SAMPLE.move, SAMPLE.label, SAMPLE.done, SAMPLE.comment])).toBe(false);
    expect(ruleActionsNeedDelete([SAMPLE.move, SAMPLE.archive])).toBe(true);
    expect(ruleActionsNeedDelete([SAMPLE.comment, SAMPLE.done, SAMPLE.archive, SAMPLE.move])).toBe(true);
  });

  it('les étapes d’un bouton portent le même mot : la fonction les juge aussi', () => {
    expect(STEP_KINDS).toContain('archive');
    expect(ACTION_KINDS).toContain('archive');
    expect(ruleActionsNeedDelete([{ kind: 'due' }, { kind: 'assignee' }, { kind: 'move' }])).toBe(false);
    expect(ruleActionsNeedDelete([{ kind: 'due' }, { kind: 'archive' }])).toBe(true);
  });

  it('ce qui n’est pas compris demande la Suppression (au plus prudent) : action sans mot, mot inconnu, valeur qui n’est pas une liste', () => {
    expect(ruleActionsNeedDelete([{} as unknown as RuleAction])).toBe(true);
    expect(ruleActionsNeedDelete([null as unknown as RuleAction])).toBe(true);
    expect(ruleActionsNeedDelete(undefined as unknown as RuleAction[])).toBe(true);
    expect(ruleActionsNeedDelete([{ kind: 'geste-inconnu' }])).toBe(true);
  });

  it('Modification partout, sans Suppression : la règle se crée et se change par `decide`, mais ne s’exécute pas si elle archive', () => {
    const paul = BASE_PROFILES.write;
    // `decide` ne voit pas les actions : il accorde créer et changer. C'est la garde de S3a qui refusera, par la fonction.
    for (const m of ['rule.create', 'rule.update', 'automation.saveButton', 'automation.saveRepeat']) {
      expect(can(paul, m), m).toBe(true);
      expect(profileRightOf(m), m).toBe('edit');
    }
    // Exécuter une règle qui archive passe par `board.archiveCards` : refusé.
    expect(can(paul, 'rule.begin')).toBe(true);
    expect(can(paul, 'board.archiveCards')).toBe(false);
    expect(can(BASE_PROFILES.delete, 'board.archiveCards')).toBe(true);
    // Le droit exigé par la règle qui archive est celui de `board.archiveCards`.
    expect(profileRightOf('board.archiveCards')).toBe('delete');
  });

  it('la garde que S3a posera : créer ou changer une règle qui archive demande ce que demande `board.archiveCards`', () => {
    /** Ce que S3a fera : la capacité par `decide`, puis, si une action archive, le droit d'archiver des cartes. */
    const maySave = (profile: AccessProfile, method: string, then: readonly RuleAction[]): boolean => can(profile, method) && (!ruleActionsNeedDelete(then) || can(profile, 'board.archiveCards'));
    const elementsDelete: AccessProfile = { format: ACCESS_PROFILE_FORMAT, version: ACCESS_PROFILE_VERSION, cells: { ...BASE_PROFILES.delete.cells, temps: 'edit' } };
    const oneMissing: AccessProfile = { format: ACCESS_PROFILE_FORMAT, version: ACCESS_PROFILE_VERSION, cells: { ...BASE_PROFILES.delete.cells, budget: 'edit' } };
    for (const m of ['rule.create', 'rule.update', 'automation.saveButton']) {
      expect(maySave(BASE_PROFILES.write, m, [SAMPLE.move]), `${m} sans archive`).toBe(true);
      expect(maySave(BASE_PROFILES.write, m, [SAMPLE.move, SAMPLE.archive]), `${m} qui archive, Modification`).toBe(false);
      expect(maySave(BASE_PROFILES.delete, m, [SAMPLE.move, SAMPLE.archive]), `${m} qui archive, Suppression`).toBe(true);
      // Suppression sur toutes les rubriques d'éléments : Temps n'est pas exigé ; une rubrique d'éléments manquante ferme.
      expect(maySave(elementsDelete, m, [SAMPLE.archive]), `${m} sans Temps`).toBe(true);
      expect(maySave(oneMissing, m, [SAMPLE.archive]), `${m} sans Budget`).toBe(false);
    }
  });
});
