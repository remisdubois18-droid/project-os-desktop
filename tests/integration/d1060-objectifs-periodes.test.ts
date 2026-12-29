/** D-1060 à D-1064 sur la partie locale réelle : objectif qui suit ses projets, gains, périodes interdites, rencontres, réglage, effacement d'un projet, réouverture. */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const TODAY = '2031-03-01';

async function world() {
  env = testEnv();
  const app = env.makeApp();
  const directory = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory, name: 'WS' });
  const project = async (name: string) => (await app.call('projects.create', { name, methodKey: 'builtin.simple' })).id;
  const [a, b] = [await project('Portail'), await project('Téléphonie')];
  const release = async (projectId: string, title: string, day: string) => (await app.call('items.create', { projectId, typeKey: 'mise_en_production', title, fields: { debut: day } })).id;
  const goal = { programId: null, title: 'Guichet en ligne', owner: '', kind: 'number' as const, unit: '%', start: 0, target: 80, startsOn: null, dueOn: null, projectIds: [a, b] };
  const freeze = { title: 'Clôture des comptes', reason: 'Paie', startsOn: '2031-04-01', endsOn: '2031-04-10', projectIds: null };
  return { app, directory, a, b, release, goal, freeze };
}

describe('objectifs et gains', () => {
  it('suivre ses projets : 0 à 100 %, jamais mesuré à la main ; changer de façon demande de retirer les mesures', async () => {
    const { app, goal, a } = await world();
    const g = await app.call('portfolio.saveGoal', { ...goal, source: 'projects' });
    expect(g).toMatchObject({ source: 'projects', unit: '%', start: 0, target: 100, gainPlanned: null, gainUnit: '€', gains: [] });
    await expect(app.call('portfolio.measureGoal', { id: g.id, on: TODAY, value: 5 })).rejects.toMatchObject({ code: 'VALIDATION' });
    // Un ancien écran ne connaît pas la source : il la garde, et ne peut pas la laisser sans projet.
    await expect(app.call('portfolio.saveGoal', { ...goal, id: g.id, rev: g.rev, projectIds: [] })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await app.call('portfolio.saveGoal', { ...goal, id: g.id, rev: g.rev, projectIds: [a] })).toMatchObject({ source: 'projects', target: 100 });
    const typed = await app.call('portfolio.saveGoal', goal);
    const measured = await app.call('portfolio.measureGoal', { id: typed.id, on: TODAY, value: 5 });
    await expect(app.call('portfolio.saveGoal', { ...goal, id: typed.id, rev: measured.rev, source: 'projects' })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('gain : noter, corriger en gardant la remarque, retirer ; l’unité ne change plus ; tout au Journal', async () => {
    const { app, goal } = await world();
    const g = await app.call('portfolio.saveGoal', { ...goal, gainPlanned: 40000, gainUnit: 'heures' });
    await app.call('portfolio.recordGain', { id: g.id, on: '2031-02-01', amount: 100, note: 'Relevé' });
    await app.call('portfolio.recordGain', { id: g.id, on: '2031-01-01', amount: -20 });
    const fixed = await app.call('portfolio.recordGain', { id: g.id, on: '2031-02-01', amount: 120 });
    expect(fixed.gains).toEqual([{ on: '2031-01-01', amount: -20, note: '' }, { on: '2031-02-01', amount: 120, note: 'Relevé' }]);
    await expect(app.call('portfolio.saveGoal', { ...goal, id: g.id, rev: fixed.rev, gainUnit: '€' })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await app.call('portfolio.saveGoal', { ...goal, id: g.id, rev: fixed.rev })).toMatchObject({ gainPlanned: 40000, gainUnit: 'heures' });
    expect((await app.call('portfolio.recordGain', { id: g.id, on: '2031-01-01', amount: null })).gains).toHaveLength(1);
    await expect(app.call('portfolio.recordGain', { id: g.id, on: '2031-02-31', amount: 1 })).rejects.toMatchObject({ code: 'VALIDATION' });
    await app.call('portfolio.archiveGoal', { id: g.id, archived: true });
    await expect(app.call('portfolio.recordGain', { id: g.id, on: TODAY, amount: 1 })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const actions = (await app.call('history.list', { limit: 50 })).filter((e) => e.entityKind === 'portfolio_goal').map((e) => e.action);
    expect(actions.filter((x) => x === 'portfolio.goal_gain')).toHaveLength(4);
  });
});

describe('mises en production et périodes', () => {
  it('deux projets le même jour, une période : dites dans la vue et dans les deux fiches ; un déroulé départage', async () => {
    const { app, a, b, release, freeze } = await world();
    const [x, y] = [await release(a, 'Ouverture', '2031-04-05'), await release(b, 'Bascule', '2031-04-05')];
    const f = await app.call('portfolio.saveFreeze', { ...freeze, projectIds: [a] });
    const seen = await app.call('portfolio.releases', { today: TODAY });
    expect(seen.releases.map((r) => [r.itemId, r.freezeIds, r.clashes]).sort()).toEqual([[x, [f.id], [{ itemId: y, hours: false }]], [y, [], [{ itemId: x, hours: false }]]].sort());
    expect(await app.call('portfolio.releaseAlerts', { projectId: a, itemId: x, today: TODAY })).toMatchObject({ freezes: [{ title: 'Clôture des comptes', reason: 'Paie' }], clashes: [{ itemId: y, title: 'Bascule', projectName: 'Téléphonie', hours: false }] });
    // Lue avec un autre projet, une fiche ne dit rien.
    expect(await app.call('portfolio.releaseAlerts', { projectId: b, itemId: x, today: TODAY })).toEqual({ freezes: [], clashes: [], moreClashes: 0 });
    const steps = [{ title: 'Couper', offsetMin: 0, durationMin: 60 }];
    await app.call('runsheet.create', { projectId: a, title: 'A', startAt: '2031-04-05T08:00:00.000Z', itemId: x, steps });
    await app.call('runsheet.create', { projectId: b, title: 'B', startAt: '2031-04-05T12:00:00.000Z', itemId: y, steps });
    expect((await app.call('portfolio.releases', { today: TODAY })).releases.flatMap((r) => r.clashes)).toEqual([]);
    expect((await app.call('portfolio.roadmap', { today: TODAY, includeClosed: false })).freezes).toEqual([{ id: f.id, title: f.title, startsOn: f.startsOn, endsOn: f.endsOn, projectIds: [a] }]);
  });

  it('période : modifier avec sa version, supprimer ; dates impossibles, projet inconnu ou aucun projet refusés', async () => {
    const { app, a, freeze } = await world();
    const f = await app.call('portfolio.saveFreeze', freeze);
    expect(f).toMatchObject({ rev: 1, projectIds: null });
    const g = await app.call('portfolio.saveFreeze', { ...freeze, id: f.id, rev: 1, projectIds: [a] });
    expect(g).toMatchObject({ rev: 2, projectIds: [a] });
    await expect(app.call('portfolio.saveFreeze', { ...freeze, id: f.id, rev: 1 })).rejects.toMatchObject({ code: 'CONFLICT' });
    for (const bad of [{ endsOn: '2031-03-01' }, { startsOn: '2031-02-31' }, { projectIds: [] }, { title: ' ' }]) await expect(app.call('portfolio.saveFreeze', { ...freeze, ...bad })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('portfolio.saveFreeze', { ...freeze, projectIds: ['inconnu'] })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(app.call('portfolio.removeFreeze', { id: f.id, rev: 1 })).rejects.toMatchObject({ code: 'CONFLICT' });
    await app.call('portfolio.removeFreeze', { id: f.id, rev: 2 });
    expect(await app.call('portfolio.freezes', undefined)).toEqual([]);
  });

  it('réglage des types, gardé à la réouverture ; un projet effacé quitte ses périodes sans les ouvrir à tous', async () => {
    const { app, directory, a, b, release, freeze } = await world();
    await release(a, 'Ouverture', '2031-04-05');
    await app.call('portfolio.setReleaseTypes', { types: [{ key: 'mise_en_production', counted: false }] });
    await app.call('portfolio.saveFreeze', { ...freeze, projectIds: [b] });
    const trashed = await app.call('projects.get', { id: b });
    await app.call('projects.delete', { id: b, rev: trashed.project.rev });
    await app.call('trash.purgeProject', { projectId: b, confirmName: 'Téléphonie' });
    app.dispose();
    const again = env.makeApp();
    await again.call('workspace.open', { directory });
    const r = await again.call('portfolio.releases', { today: TODAY });
    expect(r.releases).toEqual([]);
    expect(r.types.find((t) => t.key === 'mise_en_production')).toMatchObject({ counted: false });
    expect(r.freezes.map((f) => f.projectIds)).toEqual([[]]);
  });
});

it('un espace d’avant garde ses objectifs et ses mesures', async () => {
  env = testEnv();
  const NEW = ['portfolio.0010_gains_periodes', 'portfolio.0011_objectifs_partages'];
  const before = env.makeApp({ modules: BACKEND_MODULES.map((m) => (m.id === 'portfolio' ? { ...m, migrations: m.migrations.filter((x) => !NEW.includes(x.id)) } : m)) });
  const directory = join(env.workspacesDir, 'ancien');
  await before.call('workspace.create', { directory, name: 'Ancien' });
  const db = before.requireSession().db;
  db.run(`INSERT INTO portfolio_goals (id, program_id, title, owner, kind, unit, start_value, target_value, starts_on, due_on, archived_at, created_at, created_by, updated_at, updated_by, rev) VALUES ('g', NULL, 'Délai', '', 'number', 'jours', 30, 10, NULL, NULL, NULL, 'x', 'Ana', 'x', 'Ana', 3)`);
  db.run(`INSERT INTO portfolio_goal_measures (goal_id, measured_on, value, note) VALUES ('g', '2031-01-01', 20, 'Relevé')`);
  before.dispose();
  const app = env.makeApp();
  await app.call('workspace.open', { directory });
  expect(await app.call('portfolio.goals', undefined)).toMatchObject([{ title: 'Délai', source: 'measures', start: 30, target: 10, rev: 3, gainPlanned: null, gainUnit: '€', gains: [], measures: [{ value: 20, note: 'Relevé' }] }]);
});

it('D-1170 : projets cités gardés à la mise à jour, puis un projet absent peut l’être ; enregistrer ne le perd pas', async () => {
  env = testEnv();
  const NEW = 'portfolio.0011_objectifs_partages';
  const before = env.makeApp({ modules: BACKEND_MODULES.map((m) => (m.id === 'portfolio' ? { ...m, migrations: m.migrations.filter((x) => x.id !== NEW) } : m)) });
  const directory = join(env.workspacesDir, 'avant-equipe');
  await before.call('workspace.create', { directory, name: 'Avant' });
  const projectId = (await before.call('projects.create', { name: 'Portail', methodKey: 'builtin.simple' })).id;
  const goal = { programId: null, title: 'Délai', owner: '', kind: 'number' as const, unit: 'jours', start: 30, target: 10, startsOn: null, dueOn: null, projectIds: [projectId] };
  const freeze = { title: 'Paie', reason: '', startsOn: '2031-04-01', endsOn: '2031-04-02', projectIds: [projectId] };
  const g = await before.call('portfolio.saveGoal', goal);
  // L'application d'aujourd'hui écrit une colonne que cet espace n'a pas encore.
  const old = before.requireSession().db;
  old.run("INSERT INTO portfolio_freezes (id, title, reason, starts_on, ends_on, scope, created_at, created_by, updated_at, updated_by) VALUES ('fz', 'Paie', '', '2031-04-01', '2031-04-02', 'some', '2026-01-01T00:00:00.000Z', 'Ana', '2026-01-01T00:00:00.000Z', 'Ana')");
  old.run("INSERT INTO portfolio_freeze_projects (freeze_id, project_id) VALUES ('fz', ?)", projectId);
  before.dispose();
  const app = env.makeApp();
  await app.call('workspace.open', { directory });
  expect(await app.call('portfolio.goals', undefined)).toEqual([g]);
  const f = (await app.call('portfolio.freezes', undefined))[0]!;
  expect(f).toMatchObject({ id: 'fz', ...freeze });
  const { db } = app.requireSession();
  expect(db.all('PRAGMA foreign_key_check')).toEqual([]);
  expect(db.all("SELECT name FROM sqlite_master WHERE tbl_name IN ('portfolio_goal_projects', 'portfolio_freeze_projects') AND type = 'index' AND sql IS NOT NULL ORDER BY name").map((r) => (r as { name: string }).name)).toEqual(['portfolio_freeze_projects_project', 'portfolio_goal_projects_project']);
  db.run("INSERT INTO portfolio_goal_projects (goal_id, project_id) VALUES (?, 'ailleurs')", g.id);
  db.run("INSERT INTO portfolio_freeze_projects (freeze_id, project_id) VALUES (?, 'ailleurs')", f.id);
  expect((await app.call('portfolio.saveGoal', { ...goal, id: g.id, rev: g.rev, title: 'Délai moyen', projectIds: ['ailleurs'] })).projectIds).toEqual(['ailleurs']);
  expect((await app.call('portfolio.saveFreeze', { ...freeze, id: f.id, rev: f.rev, projectIds: ['ailleurs'] })).projectIds).toEqual(['ailleurs']);
  const said = (await app.call('history.list', { limit: 20 })).flatMap((e) => e.changes.filter((c) => c.field === 'projects' || c.field === 'freezeProjects').map((c) => [c.before, c.after]));
  expect(said).toEqual([['Portail, Projet absent de cet ordinateur', 'Projet absent de cet ordinateur'], ['Portail, Projet absent de cet ordinateur', 'Projet absent de cet ordinateur']]);
  await expect(app.call('portfolio.saveGoal', { ...goal, projectIds: ['inconnu'] })).rejects.toMatchObject({ code: 'NOT_FOUND' });
});
