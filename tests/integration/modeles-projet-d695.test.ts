/**
 * D-695, D-696 — modèles de projet : tirés d'un projet, gardés sans date ni nom, repris dans un projet neuf avec une date de début et qui tient
 * chaque rôle ; gardés par leur auteur tant qu'ils ne sont pas proposés à l'équipe. Dates fixes.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import { addItem, emptyProjectTemplate, openRoles, planFromTemplate, templateFromProject, type ProjectTemplateContent } from '../../src/core/project-templates';
import { createFromTemplate, readTeamCalendar, readTemplateMethod, readTemplateSource } from '../../src/renderer/features/projects/project-templates/project-template-run';
import type { CopyCall } from '../../src/renderer/features/projects/project-copy/project-copy-run';
import { testEnv, type TestEnv } from '../helpers/backend';
import { admet, ana, equipeAssemblee, membre, ordinateur, profil, projetPartage, tour, type Ordinateur } from '../helpers/equipe-assemblee';
import { lotOf } from '../helpers/lot-ecran';

const callOf = (app: BackendApp): CopyCall => (m, p) => (app.call as (m: string, p?: unknown) => Promise<unknown>)(m, p);

function method(): MethodDefinition {
  const def = structuredClone(phasesMethod) as MethodDefinition;
  def.key = 'test.modeles';
  def.name = 'Méthode des modèles';
  def.projectRoles = [{ key: 'chef', label: 'Chef de projet' }];
  def.objectTypes.find((t) => t.key === 'action')!.fields.push({ key: 'suite_de', label: 'Suite de', type: 'reference', refType: 'action' });
  return def;
}
const vide = (): ProjectTemplateContent => emptyProjectTemplate({ key: 'builtin.simple', version: '1.0.0', name: 'Projet simple' });
const compose = (title: string): ProjectTemplateContent => ({ ...vide(), items: [{ key: 'e1', typeKey: 'action', title, fields: {}, days: {}, people: {}, refs: {}, phase: null, labels: [], lists: [] }] });

describe('sur un ordinateur', () => {
  let env: TestEnv;
  let app: BackendApp;
  beforeEach(async () => {
    env = testEnv();
    app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  });
  afterEach(() => env.cleanup());

  /** Projet du 2 au 20 mars 2026 : deux tâches qui s'enchaînent, un livrable, deux personnes. */
  async function projet() {
    await app.call('methods.importDefinition', { definition: method() });
    const p = await app.call('projects.create', { name: 'Refonte', description: 'Menée par Camille Martin', methodKey: 'test.modeles', fields: { objectifs: 'Livrer', chef_projet: 'Camille Martin', date_debut: '2026-03-02' } });
    const projectId = p.id;
    await app.call('phases.plan', { projectId, phaseKey: 'cadrage', plannedEnd: '2026-03-06', previousPlannedEnd: null });
    await app.call('phases.assignRole', { projectId, roleKey: 'chef', person: 'Camille Martin' });
    const l = await app.call('items.create', { projectId, typeKey: 'livrable', title: 'Rapport', fields: { echeance: '2026-03-20' } });
    const a = await app.call('items.create', { projectId, typeKey: 'action', title: 'Préparer', phase: 'cadrage', fields: { debut: '2026-03-02', echeance: '2026-03-06', responsable: 'Camille Martin' } });
    const b = await app.call('items.create', { projectId, typeKey: 'action', title: 'Réaliser', phase: 'realisation', parentId: l.id, fields: { debut: '2026-03-09', echeance: '2026-03-13', responsable: 'Alex Petit', suite_de: a.id } });
    await app.call('links.create', { projectId, fromId: b.id, toId: a.id, kind: 'depends_on', dependencyType: 'fs', lagDays: 0 });
    await app.call('items.setScheduling', { id: b.id, constraint: null, deadline: '2026-03-18' });
    const list = await app.call('checklist.add', { itemId: a.id, text: 'Appeler' });
    await app.call('checklist.setDetails', { id: list.lists[0]!.entries[0]!.id, assignee: 'Alex Petit', dueOn: '2026-03-04' });
    return projectId;
  }
  async function modele(projectId: string): Promise<string> {
    const { read } = await readTemplateSource(callOf(app), projectId);
    const made = templateFromProject({ ...read!, typeKeys: ['action', 'livrable'], withSheet: false });
    if (!made.ok) throw new Error(made.message);
    return (await app.call('projecttemplate.create', { title: 'Refonte type', content: made.content })).id;
  }
  async function creer(id: string, startsOn: string, people: [string, string][], atomic?: Parameters<typeof createFromTemplate>[2]) {
    const { content } = await app.call('projecttemplate.read', { id });
    const m = (await readTemplateMethod(callOf(app), content))!;
    const planned = planFromTemplate({ content: m.content, def: m.record.definition, startsOn, calendar: await readTeamCalendar(callOf(app)), people: new Map(people) });
    if (!planned.ok) throw new Error(planned.message);
    return createFromTemplate(callOf(app), { name: 'Nouveau', method: m.record, planned }, atomic);
  }

  it('d’un projet au modèle, puis au projet neuf : dates recomptées, enchaînement, cases et rôles', async () => {
    const id = await modele(await projet());
    const stored = app.currentSession!.db.get<{ content: string }>('SELECT content FROM project_templates WHERE id = ?', id)!.content;
    expect(stored).not.toMatch(/Camille|Alex|2026-/);
    expect(await app.call('projecttemplate.list', {})).toMatchObject([{ title: 'Refonte type', methodKey: 'test.modeles', items: 3, archived: false, shared: false, rev: 1 }]);

    const { content } = await app.call('projecttemplate.read', { id });
    const role = (label: string) => content.roles.find((r) => r.label === label)!.key;
    const r = await creer(id, '2026-04-30', [[role('Chef de projet'), 'Sacha Bernard'], [role('Intervenant 2'), 'Morgan Leroy']], await lotOf(app));
    expect(r).toMatchObject({ complete: true, failure: null, peopleLeftOut: [], itemsDone: 3, linksDone: 1 });
    const projectId = r.project!.id;
    const { project } = await app.call('projects.get', { id: projectId });
    expect(project.fields).toMatchObject({ chef_projet: 'Sacha Bernard', date_debut: '2026-04-30' });
    const items = await app.call('items.list', { projectId });
    const by = (t: string) => items.find((i) => i.title === t)!;
    // Jeudi 30 avril ; le 1er mai et le 8 mai 2026 sont fériés.
    expect(by('Préparer')).toMatchObject({ phase: 'cadrage', fields: { debut: '2026-04-30', echeance: '2026-05-07', responsable: 'Sacha Bernard' } });
    expect(by('Réaliser')).toMatchObject({ phase: 'realisation', parentId: by('Rapport').id, fields: { debut: '2026-05-11', echeance: '2026-05-18', responsable: 'Morgan Leroy', suite_de: by('Préparer').id }, deadline: '2026-05-21' });
    expect((await app.call('links.list', { projectId })).map((l) => [l.fromId, l.toId])).toEqual([[by('Réaliser').id, by('Préparer').id]]);
    expect((await app.call('checklist.list', { itemId: by('Préparer').id })).lists[0]!.entries[0]).toMatchObject({ text: 'Appeler', assignee: 'Morgan Leroy', dueOn: '2026-05-05', done: false });
    const { roles, phases } = await app.call('phases.overview', { projectId });
    expect(roles).toMatchObject([{ key: 'chef', person: 'Sacha Bernard' }]);
    expect(phases.find((p) => p.key === 'cadrage')!.plannedEnd).toBe('2026-05-07');
  });

  it('un rôle à pourvoir plus tard laisse le champ vide', async () => {
    const r = await creer(await modele(await projet()), '2026-04-30', []);
    const items = await app.call('items.list', { projectId: r.project!.id });
    expect(items.every((i) => i.fields.responsable === undefined)).toBe(true);
    expect((await app.call('phases.overview', { projectId: r.project!.id })).roles).toMatchObject([{ person: null }]);
  });

  it('un refus en cours de route ne laisse aucun projet', async () => {
    const id = await modele(await projet());
    const before = (await app.call('projects.list', {})).length;
    const { content } = await app.call('projecttemplate.read', { id });
    const m = (await readTemplateMethod(callOf(app), content))!;
    const planned = planFromTemplate({ content: m.content, def: m.record.definition, startsOn: '2026-04-30', calendar: await readTeamCalendar(callOf(app)), people: new Map() });
    if (!planned.ok) throw new Error(planned.message);
    const r = await createFromTemplate(callOf(app), { name: 'Nouveau', method: m.record, planned: { ...planned, methodRoles: [{ roleKey: 'inconnu', person: 'Sacha Bernard' }] } }, await lotOf(app));
    expect(r).toMatchObject({ project: null, complete: false, rolledBack: true });
    expect(await app.call('projects.list', {})).toHaveLength(before);
  });

  it('un rôle non pourvu devient un profil à pourvoir, qui redevient un rôle ; un refus n’en laisse aucun', async () => {
    const id = await modele(await projet());
    const { content } = await app.call('projecttemplate.read', { id });
    const m = (await readTemplateMethod(callOf(app), content))!;
    const { people } = await app.call('people.list');
    const opened = openRoles(m.content, new Map([['r1', 'Sacha Bernard']]), people.map((p) => ({ name: p.name, profile: p.profile === true })));
    expect(opened.profiles).toEqual(['Intervenant 2']);
    const planned = planFromTemplate({ content: m.content, def: m.record.definition, startsOn: '2026-04-30', calendar: await readTeamCalendar(callOf(app)), people: opened.people });
    if (!planned.ok) throw new Error(planned.message);
    const wanted = { name: 'Nouveau', method: m.record, planned, profiles: opened.profiles };
    const profils = async () => (await app.call('people.list')).people.filter((p) => p.profile).map((p) => p.name);
    await createFromTemplate(callOf(app), { ...wanted, planned: { ...planned, methodRoles: [{ roleKey: 'inconnu', person: 'Sacha Bernard' }] } }, await lotOf(app));
    expect(await profils()).toEqual([]);
    const r = await createFromTemplate(callOf(app), wanted, await lotOf(app));
    expect(r.complete).toBe(true);
    expect(await profils()).toEqual(['Intervenant 2']);
    const items = await app.call('items.list', { projectId: r.project!.id });
    expect(items.find((i) => i.title === 'Réaliser')!.fields.responsable).toBe('Intervenant 2');
    const { read } = await readTemplateSource(callOf(app), r.project!.id);
    const again = templateFromProject({ ...read!, typeKeys: ['action'], withSheet: false });
    expect(again.ok && again.roles.filter((x) => x.profile).map((x) => x.label)).toEqual(['Intervenant 2']);
  });

  it('le projet d’origine n’est jamais touché, et un projet supprimé ne sert pas de modèle', async () => {
    const projectId = await projet();
    const before = JSON.stringify([await app.call('items.list', { projectId }), await app.call('history.list', { projectId })]);
    await modele(projectId);
    expect(JSON.stringify([await app.call('items.list', { projectId }), await app.call('history.list', { projectId })])).toBe(before);
    await app.call('projects.delete', { id: projectId, rev: (await app.call('projects.get', { id: projectId })).project.rev });
    expect(await readTemplateSource(callOf(app), projectId)).toMatchObject({ refusal: expect.stringContaining('restaurez-le'), read: null });
  });

  it('la méthode absente de l’Espace de travail est dite, pas devinée', async () => {
    expect(await readTemplateMethod(callOf(app), { ...vide(), methodKey: 'inconnue' })).toBeNull();
  });

  it('se renomme, se recompose, s’archive et se restaure ; le Journal ne garde pas le contenu', async () => {
    const made = await app.call('projecttemplate.create', { title: 'A', content: compose('Secret') });
    const drawn = await app.call('projecttemplate.update', { id: made.id, content: compose('Autre secret'), rev: 1 });
    expect((await app.call('projecttemplate.update', { id: made.id, title: 'B', rev: drawn.rev })).rev).toBe(3);
    // Rien ne change : ni révision, ni ligne au Journal.
    expect((await app.call('projecttemplate.update', { id: made.id, title: 'B', content: compose('Autre secret'), rev: 3 })).rev).toBe(3);
    await expect(app.call('projecttemplate.update', { id: made.id, title: 'C', rev: 1 })).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(app.call('projecttemplate.update', { id: made.id, content: { ...compose('x'), methodKey: 'autre' }, rev: 3 })).rejects.toMatchObject({ code: 'VALIDATION' });
    await app.call('projecttemplate.archive', { id: made.id, archived: true });
    expect(await app.call('projecttemplate.list', {})).toEqual([]);
    expect(await app.call('projecttemplate.list', { includeArchived: true })).toMatchObject([{ archived: true, title: 'B' }]);
    await expect(app.call('projecttemplate.update', { id: made.id, title: 'Non', rev: 4 })).rejects.toMatchObject({ code: 'IMMUTABLE' });
    await app.call('projecttemplate.archive', { id: made.id, archived: false });
    const said = app.currentSession!.db.all<{ action: string; data: string }>("SELECT action, data FROM events WHERE entity_kind = 'project_template' ORDER BY rowid");
    expect(said.map((e) => e.action.replace('project_template.', ''))).toEqual(['created', 'updated', 'updated', 'archived', 'restored']);
    expect(JSON.stringify(said)).not.toContain('secret');
  });

  it('un contenu abîmé se dit à la lecture, sans empêcher la liste', async () => {
    const made = await app.call('projecttemplate.create', { title: 'A', content: compose('x') });
    for (const content of ['{', '{}', JSON.stringify({ ...compose('x'), methodKey: 'autre' })]) {
      app.currentSession!.db.run('UPDATE project_templates SET content = ? WHERE id = ?', content, made.id);
      await expect(app.call('projecttemplate.read', { id: made.id })).rejects.toMatchObject({ code: 'VALIDATION' });
      expect(await app.call('projecttemplate.list', {})).toHaveLength(1);
    }
    await expect(app.call('projecttemplate.create', { title: 'X', content: { methodKey: 'x' } as never })).rejects.toThrow();
    const type = phasesMethod.objectTypes.find((t) => t.key === 'action')!;
    expect(addItem(vide(), type, 'Une', null).content.items).toHaveLength(1);
  });
});

describe('dans une équipe', () => {
  equipeAssemblee();
  const titres = async (o: Ordinateur) => (await o.call('projecttemplate.list', {})).map((t) => t.title);

  it('un modèle reste chez son auteur, part quand il le propose, puis suit ses changements ; en Lecture, rien ne change', async () => {
    const { bo, projet } = await projetPartage();
    const cy = await ordinateur('Cy');
    await admet(ana, cy);
    await ana.call('team.setAccess', { projectId: projet, memberId: (await membre(cy)).id, access: { kind: 'profile', profileId: (await profil('Lecture')).id } });
    await tour(ana, cy, bo);
    const made = await bo.call('projecttemplate.create', { title: 'Perso', content: compose('un') });
    await tour(bo, ana, cy);
    expect([await titres(ana), await titres(cy)]).toEqual([[], []]);
    const shared = await bo.call('projecttemplate.share', { id: made.id });
    await tour(bo, ana, cy);
    expect([await titres(ana), await titres(cy)]).toEqual([['Perso'], ['Perso']]);
    await bo.call('projecttemplate.update', { id: made.id, title: 'Commun', content: compose('deux'), rev: shared.rev });
    await tour(bo, ana, cy);
    const { rev, content } = await cy.call('projecttemplate.read', { id: made.id });
    expect(content.items[0]!.title).toBe('deux');
    await expect(cy.call('projecttemplate.update', { id: made.id, title: 'Pris', rev })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const perso = await cy.call('projecttemplate.create', { title: 'À moi', content: compose('un') });
    await expect(cy.call('projecttemplate.share', { id: perso.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  }, 120_000);

  it('changé en même temps par deux personnes : « À vérifier » montre les deux, lisibles', async () => {
    const { bo } = await projetPartage();
    const m = await ana.call('projecttemplate.create', { title: 'Commun', content: compose('un') });
    const s = await ana.call('projecttemplate.share', { id: m.id });
    await tour(ana, bo);
    const chezBo = await bo.call('projecttemplate.read', { id: m.id });
    await ana.call('projecttemplate.update', { id: m.id, content: compose('version d’Ana'), rev: s.rev });
    await bo.call('projecttemplate.update', { id: m.id, content: compose('version de Bo'), rev: chezBo.rev });
    await tour(ana, bo, ana, bo);
    const vus = JSON.stringify(await ana.call('team.review', {}));
    expect(vus).toContain('version d’Ana');
    expect(vus).toContain('version de Bo');
    expect(vus).not.toContain('schemaVersion');
  }, 120_000);
});
