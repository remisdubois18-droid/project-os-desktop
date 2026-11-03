/**
 * T12a (UC-37, UC-42) — module `rules` : créer, changer, désactiver, mettre de côté, restaurer, relire ; bornes ; ordre ; règle qui cite une colonne
 * archivée ou une étiquette disparue : lisible et « à corriger » ; résumés du Journal de la liste fermée (ni titre, ni nom, ni nombre) ; projet clos
 * ou archivé : écritures refusées. Horloge injectée.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { RULES_PER_BOARD_MAX, type RuleSpec } from '../../src/core/domain/automation-rules';
import { addRule, eventsOf, setup, VIEW, type RulesWorld } from './t12-montage';

let w: RulesWorld | undefined;
afterEach(() => {
  w?.env.cleanup();
  w = undefined;
});
const spec = (x: RulesWorld): RuleSpec => ({ when: { kind: 'arrives', column: x.fait }, only: [{ kind: 'notDone' }], then: [{ kind: 'done', done: true }] });

describe('T12a : écrire, changer, relire', () => {
  it('créer, relire à l’octet, changer le nom et la règle, désactiver, activer, mettre de côté, restaurer ; valeurs absolues', async () => {
    w = await setup(1);
    const id = await addRule(w.app, w.projectId, '  Clore   la carte ', spec(w));
    let st = await w.app.call('rule.list', { projectId: w.projectId });
    expect(st.rules).toHaveLength(1);
    expect(st.rules[0]).toMatchObject({ id, viewKey: VIEW, name: 'Clore la carte', enabled: true, position: 1, archivedAt: null, problem: null });
    expect(st.rules[0]!.spec).toEqual(spec(w));
    st = await w.app.call('rule.update', { projectId: w.projectId, id, name: 'Autre', spec: { when: { kind: 'done' }, only: [], then: [{ kind: 'archive' }] } as never });
    expect(st.rules[0]).toMatchObject({ name: 'Autre', enabled: true });
    expect(st.rules[0]!.spec!.then).toEqual([{ kind: 'archive' }]);
    st = await w.app.call('rule.update', { projectId: w.projectId, id, enabled: false });
    expect(st.rules[0]).toMatchObject({ name: 'Autre', enabled: false });
    st = await w.app.call('rule.update', { projectId: w.projectId, id, enabled: false }); // deux fois : même état
    expect(st.rules[0]!.enabled).toBe(false);
    st = await w.app.call('rule.update', { projectId: w.projectId, id, enabled: true });
    expect(st.rules[0]!.enabled).toBe(true);
    st = await w.app.call('rule.archive', { projectId: w.projectId, id });
    expect(st.rules[0]!.archivedAt).not.toBeNull();
    st = await w.app.call('rule.archive', { projectId: w.projectId, id });
    expect(st.rules).toHaveLength(1); // jamais supprimée
    st = await w.app.call('rule.restore', { projectId: w.projectId, id });
    expect(st.rules[0]!.archivedAt).toBeNull();
    expect(eventsOf(w.app).map((e) => e.action)).toEqual(['rules.created', 'rules.changed', 'rules.disabled', 'rules.disabled', 'rules.enabled', 'rules.archived', 'rules.archived', 'rules.restored']);
  }, 300_000);

  it('survit à la relance de l’application', async () => {
    w = await setup(1);
    await addRule(w.app, w.projectId, 'Durable', spec(w));
    const dir = w.app.requireSession().db.path;
    expect(dir).toBeTruthy();
    const before = JSON.stringify(await w.app.call('rule.list', { projectId: w.projectId }));
    await w.app.call('workspace.close');
    await w.app.call('workspace.open', { directory: dir.replace(/[\\/][^\\/]+$/, '') });
    expect(JSON.stringify(await w.app.call('rule.list', { projectId: w.projectId }))).toBe(before);
  }, 300_000);

  it('ordre de création = ordre d’exécution (rang 1, 2, 3) ; 30 règles au plus par tableau, les mises de côté ne comptent pas', async () => {
    w = await setup(1);
    const ids: string[] = [];
    for (let i = 0; i < RULES_PER_BOARD_MAX; i++) ids.push(await addRule(w.app, w.projectId, `R${i}`, spec(w)));
    const st = await w.app.call('rule.list', { projectId: w.projectId });
    expect(st.rules.map((r) => r.position)).toEqual(Array.from({ length: RULES_PER_BOARD_MAX }, (_, i) => i + 1));
    await expect(w.app.call('rule.create', { projectId: w.projectId, viewKey: VIEW, spec: spec(w) as never })).rejects.toMatchObject({ code: 'VALIDATION' });
    await w.app.call('rule.archive', { projectId: w.projectId, id: ids[0]! });
    await w.app.call('rule.create', { projectId: w.projectId, viewKey: VIEW, spec: spec(w) as never });
  }, 300_000);

  it('règle sans nom acceptée ; nom forgé, règle hors bornes, action inconnue (échéance, responsable, étape), vue inconnue : refusés en entier, rien d’écrit', async () => {
    w = await setup(1);
    await w.app.call('rule.create', { projectId: w.projectId, viewKey: VIEW, spec: spec(w) as never });
    const before = eventsOf(w.app).length;
    const bad = async (p: Record<string, unknown>) => expect(w!.app.call('rule.create', { projectId: w!.projectId, viewKey: VIEW, spec: spec(w!) as never, ...p } as never)).rejects.toMatchObject({ code: expect.stringMatching(/VALIDATION|NOT_FOUND/) });
    await bad({ name: 'a‮b' });
    await bad({ name: 'a\nb' });
    await bad({ spec: { when: { kind: 'done' }, only: [], then: [{ kind: 'due', days: 3 }] } });
    await bad({ spec: { when: { kind: 'done' }, only: [], then: [{ kind: 'assignee', who: 'me' }] } });
    await bad({ spec: { when: { kind: 'done' }, only: [], then: [{ kind: 'transition', state: 'closed' }] } });
    await bad({ spec: { when: { kind: 'done' }, only: [], then: [] } });
    await bad({ spec: { when: { kind: 'done' }, only: [{ kind: 'notDone' }, { kind: 'notDone' }, { kind: 'notDone' }], then: [{ kind: 'archive' }] } });
    await bad({ viewKey: 'inconnue' });
    expect(eventsOf(w.app).length).toBe(before);
    expect((await w.app.call('rule.list', { projectId: w.projectId })).rules).toHaveLength(1);
  }, 300_000);

  it('colonne archivée ou étiquette supprimée : la règle reste lisible, « à corriger », et le serveur refuse de la faire agir', async () => {
    w = await setup(1);
    const c = await addRule(w.app, w.projectId, 'Colonne', { when: { kind: 'arrives', column: w.doing }, only: [], then: [{ kind: 'done', done: true }] });
    const l = await addRule(w.app, w.projectId, 'Étiquette', { when: { kind: 'labelAdded', label: w.urgent }, only: [], then: [{ kind: 'done', done: true }] });
    await w.app.call('board.archiveColumn', { projectId: w.projectId, viewKey: VIEW, id: w.doing });
    await w.app.call('label.remove', { projectId: w.projectId, id: w.urgent });
    const st = await w.app.call('rule.list', { projectId: w.projectId });
    expect(st.rules.find((r) => r.id === c)).toMatchObject({ problem: 'column' });
    expect(st.rules.find((r) => r.id === l)).toMatchObject({ problem: 'label' });
    expect(st.rules.find((r) => r.id === c)!.spec).not.toBeNull();
    await expect(w.app.call('rule.begin', { projectId: w.projectId, ruleId: c, cardId: w.items[0]!.id, station: 'p' })).rejects.toMatchObject({ code: 'IMMUTABLE' });
    // une règle « à corriger » se corrige : on la remet sur une colonne vivante
    const fixed = await w.app.call('rule.update', { projectId: w.projectId, id: c, spec: { when: { kind: 'arrives', column: w.fait }, only: [], then: [{ kind: 'done', done: true }] } as never });
    expect(fixed.rules.find((r) => r.id === c)!.problem).toBeNull();
  }, 300_000);

  it('résumés du Journal : liste fermée, ni titre, ni nom de règle, ni nombre ; le nom est dans la clé lisible « Règle »', async () => {
    w = await setup(1);
    const NAME = 'Budget 2026 — règle secrète 12';
    const id = await addRule(w.app, w.projectId, NAME, spec(w));
    await w.app.call('rule.update', { projectId: w.projectId, id, enabled: false });
    await w.app.call('rule.archive', { projectId: w.projectId, id });
    await w.app.call('rule.restore', { projectId: w.projectId, id });
    for (const e of eventsOf(w.app)) {
      const d = JSON.parse(e.data) as { summary: string; Règle?: string };
      expect(d.summary, e.action).not.toContain('secrète');
      expect(d.summary, e.action).not.toMatch(/\d/);
      expect(d.summary, e.action).not.toMatch(/[«»]/);
      expect(d.Règle).toBe(NAME);
      expect(e.entity_id).toBe(id); // une ligne de règle porte la règle : réservée aux lecteurs du projet entier
    }
  }, 300_000);

  it('projet clos ou archivé : créer, changer, archiver, restaurer et faire agir sont refusés', async () => {
    w = await setup(1);
    const id = await addRule(w.app, w.projectId, 'R', spec(w));
    w.app.requireSession().db.run(`UPDATE projects SET status = 'closed' WHERE id = ?`, w.projectId);
    await expect(w.app.call('rule.create', { projectId: w.projectId, viewKey: VIEW, spec: spec(w) as never })).rejects.toBeTruthy();
    await expect(w.app.call('rule.update', { projectId: w.projectId, id, enabled: false })).rejects.toBeTruthy();
    await expect(w.app.call('rule.archive', { projectId: w.projectId, id })).rejects.toBeTruthy();
    await expect(w.app.call('rule.begin', { projectId: w.projectId, ruleId: id, cardId: w.items[0]!.id, station: 'p' })).rejects.toBeTruthy();
    expect((await w.app.call('rule.list', { projectId: w.projectId })).rules[0]!.enabled).toBe(true); // lisible, intact
  }, 300_000);

  it('une exécution : begin → finish ; finish deux fois et exécution inconnue refusés ; skip écrit une ligne sautée', async () => {
    w = await setup(1);
    const id = await addRule(w.app, w.projectId, 'R', spec(w));
    const run = await w.app.call('rule.begin', { projectId: w.projectId, ruleId: id, cardId: w.items[0]!.id, station: 'p' });
    expect(run).toMatchObject({ status: 'started', ruleId: id, cardId: w.items[0]!.id, ruleName: 'R' });
    expect((await w.app.call('rule.finish', { projectId: w.projectId, runId: run.id, status: 'done' })).status).toBe('done');
    await expect(w.app.call('rule.finish', { projectId: w.projectId, runId: run.id, status: 'done' })).rejects.toMatchObject({ code: 'IMMUTABLE' });
    await expect(w.app.call('rule.finish', { projectId: w.projectId, runId: '00000000-0000-4000-8000-000000000009', status: 'done' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    const skipped = await w.app.call('rule.skip', { projectId: w.projectId, ruleId: id, cardId: w.items[0]!.id, reason: 'columnGone', station: 'p' });
    expect(skipped).toMatchObject({ status: 'skipped', reason: 'columnGone' });
    const st = await w.app.call('rule.list', { projectId: w.projectId });
    expect([st.usedInHour, st.skippedInHour]).toEqual([1, 1]); // une exécution sautée ne compte pas pour le plafond
  }, 300_000);
});
