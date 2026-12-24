/** D-603 : automatismes d'un projet sur l'API réelle (déclencheurs, conditions, gestes, échec sans perte, plafond, pause, échéances). */
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FlowSpec } from '../../src/core/contracts/api/flows';
import { addDays, toIsoDate } from '../../src/core/domain/dates';
import { FLOW_CAP } from '../../src/core/domain/flows';
import { collectProject } from '../../src/backend/modules/projectfile/select';
import { AUTO_REMINDERS_MAX } from '../../src/core/reminders/personal';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const today = toIsoDate(new Date());

async function monde() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  const p = await app.call('projects.create', { name: 'Refonte', code: 'REF', methodKey: 'builtin.simple' });
  const regle = (spec: Partial<FlowSpec> & Pick<FlowSpec, 'when' | 'then'>, name = 'Essai') => app.call('flow.save', { projectId: p.id, name, spec: { typeKey: 'action', only: [], ...spec } });
  const action = (title: string, fields: Record<string, unknown> = {}, more: object = {}) => app.call('items.create', { projectId: p.id, typeKey: 'action', title, fields, ...more } as never);
  const lire = (id: string) => app.call('items.get', { id });
  const vers = async (id: string, ...states: string[]) => {
    let it = await lire(id);
    for (const to of states) it = await app.call('items.transition', { id, rev: it.rev, to });
    return it;
  };
  const etat = () => app.call('flow.list', { projectId: p.id });
  return { app, p, regle, action, lire, vers, etat };
}

describe('D-603 — automatismes d’un projet', () => {
  it('à la création : échéance donnée à ce qui n’en a pas ; la réponse porte déjà le résultat et sa révision', async () => {
    const { app, regle, action, etat } = await monde();
    await regle({ when: { kind: 'created' }, only: [{ kind: 'filled', is: false, field: 'echeance' }], then: [{ kind: 'date', field: 'echeance', days: 7 }] });
    const a = await action('Sans date');
    expect(a.fields.echeance).toBe(addDays(today, 7));
    // La révision rendue est la bonne : la modification suivante passe.
    await app.call('items.update', { id: a.id, rev: a.rev, title: 'Renommée' });
    expect((await action('Avec date', { echeance: '2099-01-01' })).fields.echeance).toBe('2099-01-01');
    expect((await etat()).runs.map((r) => [r.itemTitle, r.status])).toEqual([['Renommée', 'done']]);
  });

  it('au changement de statut : commentaire, rappel et élément créé avec le même responsable, tracés au Journal', async () => {
    const { app, p, regle, action, vers } = await monde();
    await regle({
      when: { kind: 'state', to: 'terminee' },
      then: [
        { kind: 'comment', text: 'Fini : {titre} ({référence})' },
        { kind: 'remind', text: 'Relire {titre}' },
        { kind: 'create', typeKey: 'action', title: 'Vérifier : {titre}', days: 2, samePerson: true, child: true },
      ],
    }, 'Clore');
    const a = await action('Devis', { responsable: 'Nadia Exemple' });
    await vers(a.id, 'en_cours', 'terminee');
    expect((await app.call('comment.list', { itemId: a.id })).comments.map((c) => c.text)).toEqual([`Fini : Devis (${a.ref})`]);
    expect((await app.call('reminder.list')).map((r) => r.note)).toEqual(['Relire Devis']);
    const made = (await app.call('items.list', { projectId: p.id })).find((i) => i.title === 'Vérifier : Devis')!;
    expect(made).toMatchObject({ parentId: a.id, fields: { responsable: 'Nadia Exemple', echeance: addDays(today, 2) } });
    const fired = app.requireSession().db.all<{ data: string; entity_id: string }>("SELECT data, entity_id FROM events WHERE action = 'flows.fired'");
    expect(fired.map((e) => [e.entity_id, JSON.parse(e.data).Automatisme])).toEqual([[a.id, 'Clore']]);
  });

  it('un automatisme n’en réveille jamais un autre, même croisés', async () => {
    const { regle, action, vers, etat } = await monde();
    await regle({ when: { kind: 'state', to: 'en_cours' }, then: [{ kind: 'state', to: 'terminee' }] }, 'Finir');
    await regle({ when: { kind: 'state', to: 'terminee' }, then: [{ kind: 'create', typeKey: 'action', title: 'Suite', days: null, samePerson: false, child: false }] }, 'Suite');
    await regle({ when: { kind: 'created' }, then: [{ kind: 'create', typeKey: 'action', title: 'Copie', days: null, samePerson: false, child: false }] }, 'Copie');
    const a = await action('Départ');
    expect((await vers(a.id, 'en_cours')).state).toBe('terminee');
    expect((await etat()).runs.map((r) => r.flowName).sort()).toEqual(['Copie', 'Finir']);
  });

  it('échec : le geste de la personne reste, rien de l’automatisme n’est gardé, la raison est dite', async () => {
    const { app, p, regle, action, lire, etat } = await monde();
    await regle({ when: { kind: 'field', field: 'echeance' }, then: [{ kind: 'comment', text: 'Avant' }, { kind: 'state', to: 'a_faire' }, { kind: 'state', to: 'terminee' }, { kind: 'state', to: 'a_faire' }, { kind: 'state', to: 'en_cours' }] });
    const a = await action('Fragile');
    const sql = "CREATE TEMP TRIGGER panne BEFORE INSERT ON card_comments BEGIN SELECT RAISE(ABORT, 'panne'); END";
    app.requireSession().db.exec(sql);
    await app.call('items.update', { id: a.id, rev: a.rev, fields: { echeance: '2099-02-02' } });
    expect(await lire(a.id)).toMatchObject({ state: a.state, fields: { echeance: '2099-02-02' } });
    expect((await app.call('comment.list', { itemId: a.id })).comments).toEqual([]);
    expect((await etat()).runs[0]).toMatchObject({ status: 'failed', detail: expect.stringContaining('erreur') });
    expect((await app.call('items.list', { projectId: p.id }))).toHaveLength(1);
  });

  it('derniers sous-éléments terminés : l’élément parent se termine', async () => {
    const { regle, action, vers, lire } = await monde();
    await regle({ when: { kind: 'children' }, then: [{ kind: 'state', to: 'en_cours' }, { kind: 'state', to: 'terminee' }] });
    const parent = await action('Lot');
    const [x, y] = [await action('Un', {}, { parentId: parent.id }), await action('Deux', {}, { parentId: parent.id })];
    await vers(x.id, 'en_cours', 'terminee');
    expect((await lire(parent.id)).state).toBe(parent.state);
    await vers(y.id, 'en_cours', 'terminee');
    expect((await lire(parent.id)).state).toBe('terminee');
  });

  it('échéance : une fois par date, jamais pour un élément terminé ni pour ce qui était déjà passé au réglage', async () => {
    const { app, regle, action, vers, etat } = await monde();
    await action('Déjà en retard', { echeance: addDays(today, -10) });
    const soon = await action('Bientôt', { echeance: addDays(today, 2) });
    const done = await action('Finie', { echeance: addDays(today, 2) });
    await vers(done.id, 'en_cours', 'terminee');
    await regle({ when: { kind: 'due', days: -3 }, then: [{ kind: 'remind', text: 'Bientôt : {titre}' }] });
    await regle({ when: { kind: 'due', days: 1 }, then: [{ kind: 'remind', text: 'En retard : {titre}' }] });
    expect(await app.call('flow.runDue')).toEqual({ done: 1, failed: 0, waiting: false });
    expect(await app.call('flow.runDue')).toEqual({ done: 0, failed: 0, waiting: false });
    const cur = await app.call('items.get', { id: soon.id });
    await app.call('items.update', { id: soon.id, rev: cur.rev, fields: { echeance: addDays(today, 1) } });
    expect(await app.call('flow.runDue')).toEqual({ done: 1, failed: 0, waiting: false });
    expect((await etat()).runs.map((r) => r.itemTitle)).toEqual(['Bientôt', 'Bientôt']);
  });

  it('échéance : rien pour un élément annulé, ni pour une carte sans statuts marquée « Terminé »', async () => {
    const { app, regle, action, vers } = await monde();
    const dropped = await action('Abandonnée', { echeance: today });
    await vers(dropped.id, 'annulee');
    await regle({ when: { kind: 'due', days: 0 }, then: [{ kind: 'remind', text: '{titre}' }] });
    const board = await app.call('projects.create', { name: 'Tableau', methodKey: 'builtin.board' });
    const card = (title: string) => app.call('items.create', { projectId: board.id, typeKey: 'carte', title, fields: { echeance: today } });
    await card('À rendre');
    const done = await card('Rendue');
    await app.call('board.setDone', { itemId: done.id, done: true });
    await app.call('flow.save', { projectId: board.id, name: 'Le jour dit', spec: { typeKey: 'carte', when: { kind: 'due', days: 0 }, only: [], then: [{ kind: 'remind', text: '{titre}' }] } });
    expect(await app.call('flow.runDue')).toEqual({ done: 1, failed: 0, waiting: false });
    expect((await app.call('reminder.list')).map((r) => r.note)).toEqual(['À rendre']);
  });

  it('pause, arrêt et plafond de l’heure', async () => {
    const { app, p, regle, action, etat } = await monde();
    let s = await regle({ when: { kind: 'created' }, then: [{ kind: 'comment', text: 'Bonjour' }] });
    await app.call('automation.setPaused', { projectId: p.id, paused: true } as never);
    await action('En pause');
    expect((await etat())).toMatchObject({ paused: true, runs: [] });
    await app.call('automation.setPaused', { projectId: p.id, paused: false } as never);
    s = await app.call('flow.setEnabled', { projectId: p.id, id: s.flows[0]!.id, rev: 1, enabled: false });
    await action('Arrêté');
    expect((await etat()).runs).toEqual([]);
    await app.call('flow.setEnabled', { projectId: p.id, id: s.flows[0]!.id, rev: 2, enabled: true });
    for (let i = 0; i < FLOW_CAP + 3; i += 1) await action(`Action ${i}`);
    const end = await etat();
    expect(end.usedInHour).toBe(FLOW_CAP);
    expect(end.runs.filter((r) => r.status === 'capped')).toHaveLength(1);
  });

  it('refus : ce qui n’existe pas dans la méthode, et une validation faite à la place d’une personne', async () => {
    const { app, p, regle } = await monde();
    const refus = { code: 'VALIDATION' };
    await expect(regle({ when: { kind: 'state', to: 'inconnu' }, then: [{ kind: 'comment', text: 'x' }] })).rejects.toMatchObject(refus);
    await expect(regle({ when: { kind: 'created' }, then: [{ kind: 'value', field: 'absent', value: 'x' }] })).rejects.toMatchObject(refus);
    await expect(regle({ when: { kind: 'created' }, then: [] })).rejects.toMatchObject(refus);
    const definition = app.requireSession().projects.methodOf(app.requireSession().projects.get(p.id));
    const decision = definition.objectTypes.find((t) => t.traits.includes('decision'))!;
    const to = definition.workflows.find((w) => w.key === decision.workflow)!.states.at(-1)!.key;
    await expect(regle({ typeKey: decision.key, when: { kind: 'created' }, then: [{ kind: 'state', to }] })).rejects.toMatchObject({ ...refus, message: expect.stringContaining('à la main') });
  });

  it('modifié ailleurs : refusé ; supprimé : ses exécutions restent lisibles ; personne renommée : suivie', async () => {
    const { app, p, regle, action, etat } = await monde();
    const s = await regle({ when: { kind: 'created' }, then: [{ kind: 'person', field: 'responsable', name: 'Nadia Exemple' }] }, 'Confier');
    const f = s.flows[0]!;
    await action('Une');
    const people = await app.call('people.list');
    const nadia = people.people.find((x) => x.name === 'Nadia Exemple')!;
    await app.call('people.rename', { id: nadia.id, name: 'Nadia Modèle' });
    expect((await etat()).flows[0]!.spec!.then).toEqual([{ kind: 'person', field: 'responsable', name: 'Nadia Modèle' }]);
    await expect(app.call('flow.save', { projectId: p.id, id: f.id, rev: 1, name: 'x', spec: f.spec! })).rejects.toMatchObject({ code: 'CONFLICT' });
    await app.call('flow.remove', { projectId: p.id, id: f.id, rev: 2 });
    expect(await etat()).toMatchObject({ flows: [], runs: [{ flowName: 'Confier', status: 'done' }] });
  });

  it('ce qu’un import apporte ne réveille rien', async () => {
    const { app, p, regle, etat } = await monde();
    await regle({ when: { kind: 'created' }, then: [{ kind: 'comment', text: 'Bienvenue' }] });
    const s = app.requireSession();
    const appel = s.callInfo();
    s.callInfo = () => ({ ...appel, method: 'imports.execute' });
    s.items.create({ projectId: p.id, typeKey: 'action', title: 'Reprise', fields: {} });
    expect((await etat()).runs).toEqual([]);
    s.callInfo = () => ({ ...appel, method: 'items.create' });
    s.items.create({ projectId: p.id, typeKey: 'action', title: 'Saisie', fields: {} });
    expect((await etat()).runs.map((r) => r.itemTitle)).toEqual(['Saisie']);
  });

  it('projet clôturé : rien ne se règle, aucune échéance n’agit', async () => {
    const { app, p, regle, action, etat } = await monde();
    await regle({ when: { kind: 'due', days: -3 }, then: [{ kind: 'remind', text: '{titre}' }] });
    await action('Demain', { echeance: addDays(today, 1) });
    const projet = (await app.call('projects.list', {})).find((x) => x.id === p.id)!;
    await app.call('projects.close', { id: p.id, rev: projet.rev, kind: 'approved', comment: 'Terminé (essai).' });
    expect(await app.call('flow.runDue', {})).toEqual({ done: 0, failed: 0, waiting: false });
    const f = (await etat()).flows[0]!;
    await expect(app.call('flow.setEnabled', { projectId: p.id, id: f.id, rev: f.rev, enabled: false })).rejects.toThrow();
  });

  it('le fichier d’un projet emporte ses automatismes et leurs échéances déjà traitées', async () => {
    const { app, p, regle, action } = await monde();
    await regle({ when: { kind: 'due', days: -3 }, then: [{ kind: 'remind', text: '{titre}' }] });
    await action('Demain', { echeance: addDays(today, 1) });
    expect(await app.call('flow.runDue', {})).toEqual({ done: 1, failed: 0, waiting: false });
    const { tables } = collectProject(app.requireSession().db, app.modules, p.id);
    for (const name of ['flows', 'flow_runs', 'flow_due']) expect(tables.find((t) => t.name === name)?.rows, name).toHaveLength(1);
  });

  it('suppression annulée : même automatisme, rien n’est refait, même s’il est « à corriger »', async () => {
    const { app, p, regle, action, etat } = await monde();
    const f = (await regle({ when: { kind: 'due', days: -3 }, then: [{ kind: 'remind', text: '{titre}' }] })).flows[0]!;
    await action('Demain', { echeance: addDays(today, 1) });
    await app.call('flow.runDue', {});
    await app.call('flow.remove', { projectId: p.id, id: f.id, rev: f.rev });
    await app.call('flow.restore', { projectId: p.id, id: f.id });
    expect((await etat()).flows.map((x) => x.id)).toEqual([f.id]);
    expect(await app.call('flow.runDue', {})).toEqual({ done: 0, failed: 0, waiting: false });
    app.requireSession().db.run("UPDATE flows SET spec = replace(spec, '\"action\"', '\"disparu\"')");
    const casse = (await etat()).flows[0]!;
    expect(casse.problem).not.toBeNull();
    await app.call('flow.remove', { projectId: p.id, id: f.id, rev: casse.rev });
    expect((await app.call('flow.restore', { projectId: p.id, id: f.id })).flows).toHaveLength(1);
  });

  it('un élément abîmé n’arrête ni les autres échéances, ni le geste de la personne', async () => {
    const { app, regle, action, lire, vers, etat } = await monde();
    await regle({ when: { kind: 'due', days: -3 }, then: [{ kind: 'remind', text: '{titre}' }] });
    const parent = await action('Parent', { echeance: addDays(today, 1) });
    const enfant = await action('Enfant', { echeance: addDays(today, 1) }, { parentId: parent.id });
    app.requireSession().db.run('UPDATE items SET fields = ? WHERE id = ?', JSON.stringify({ echeance: addDays(today, 1), priorite: 12 }), parent.id);
    await expect(lire(parent.id)).rejects.toThrow();
    expect(await app.call('flow.runDue', {})).toEqual({ done: 1, failed: 1, waiting: false });
    // L'échec n'est pas retenté le jour même.
    expect(await app.call('flow.runDue', {})).toEqual({ done: 0, failed: 0, waiting: false });
    await regle({ when: { kind: 'children' }, then: [{ kind: 'comment', text: 'Tout est fini' }] });
    expect((await vers(enfant.id, 'en_cours', 'terminee')).state).toBe('terminee');
    expect((await etat()).runs[0]).toMatchObject({ itemId: enfant.id, status: 'failed' });
  });

  it('des milliers d’éléments sans échéance due se vérifient vite', async () => {
    const { app, p, regle } = await monde();
    await regle({ when: { kind: 'due', days: -3 }, then: [{ kind: 'remind', text: '{titre}' }] });
    const s = app.requireSession();
    s.tx(() => { for (let i = 0; i < 1000; i += 1) s.items.create({ projectId: p.id, typeKey: 'action', title: `Action ${i}`, fields: { echeance: '2099-01-01' } }); });
    const lus = vi.spyOn(s.items, 'get');
    expect(await app.call('flow.runDue', {})).toEqual({ done: 0, failed: 0, waiting: false });
    expect(lus).not.toHaveBeenCalled();
  });

  it('les rappels automatiques laissent de la place à ceux de la personne', async () => {
    const { app, regle, action, etat } = await monde();
    await regle({ when: { kind: 'created' }, then: [{ kind: 'remind', text: '{titre}' }] });
    const s = app.requireSession();
    const a = await action('Première');
    for (let i = 1; i < AUTO_REMINDERS_MAX; i += 1) s.db.run("INSERT INTO personal_reminders (id, project_id, item_id, note, remind_at, days_before, time_of_day, notified_for, rev, created_at, updated_at) SELECT ?, project_id, item_id, note, remind_at, days_before, time_of_day, notified_for, rev, created_at, updated_at FROM personal_reminders WHERE item_id = ? LIMIT 1", `copie-${i}`, a.id);
    await action('De trop');
    expect((await etat()).runs.map((r) => r.status).sort()).toEqual(['done', 'failed']);
    await app.call('reminder.create', { itemId: null, note: 'Le mien', when: { kind: 'at', at: '2099-01-01T08:00:00.000Z' } });
  });
});
