/**
 * D-714 à D-716 — modèles de page, de rapport, de sondage et de tâche : gardés sans rien du projet, repris par les opérations ordinaires ; gardés par
 * leur auteur tant qu'ils ne sont pas proposés à l'équipe. Dates fixes.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { WorkTemplateContent } from '../../src/core/work-templates';
import { fitTask, pageTemplateFrom, planTask, reportTemplateFrom } from '../../src/core/work-templates';
import { emptyReport, REPORT_TEMPLATES } from '../../src/core/portfolio/report-templates';
import { fromTemplate } from '../../src/core/surveys';
import type { CopyCall } from '../../src/renderer/features/projects/project-copy/project-copy-run';
import { openRoles } from '../../src/core/project-templates';
import { createTaskFromTemplate, readTaskTarget, readTaskTemplate } from '../../src/renderer/features/projects/task-templates/task-template-run';
import { testEnv, type TestEnv } from '../helpers/backend';
import { admet, ana, equipeAssemblee, membre, ordinateur, profil, projetPartage, tour, type Ordinateur } from '../helpers/equipe-assemblee';
import { lotOf } from '../helpers/lot-ecran';

const callOf = (app: BackendApp): CopyCall => (m, p) => (app.call as (m: string, p?: unknown) => Promise<unknown>)(m, p);
const page = (text: string): WorkTemplateContent => ({ kind: 'page', blocks: [{ kind: 'text', text }] });

describe('sur un ordinateur', () => {
  let env: TestEnv;
  let app: BackendApp;
  beforeEach(async () => {
    env = testEnv();
    app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  });
  afterEach(() => env.cleanup());
  const projet = (name: string, methodKey = 'builtin.phases') => app.call('projects.create', { name, methodKey, ...(methodKey === 'builtin.phases' ? { fields: { objectifs: 'Livrer', chef_projet: 'Camille Martin' } } : {}) });

  it('une page, gardée puis reprise dans un autre projet, est la même page', async () => {
    const [un, deux] = [await projet('Un'), await projet('Deux')];
    const blocks = [
      { kind: 'heading' as const, text: 'Étapes', level: 2 as const },
      { kind: 'text' as const, text: 'Appeler puis écrire', spans: [{ kind: 'strong' as const, text: 'Appeler' }, { kind: 'text' as const, text: ' puis écrire' }] },
      { kind: 'text' as const, text: 'Relire', role: 'todo' as const },
      { kind: 'table' as const, columns: ['Qui', 'Quoi'], rows: [{ cells: ['Achats', 'Commander'] }] },
    ];
    const doc = await app.call('documents.createPage', { projectId: un.id, typeKey: 'document', title: 'Mode d’emploi', blocks });
    const read = await app.call('documents.readNative', { documentId: doc.item.id });
    const { content, lost } = pageTemplateFrom(read.blocks);
    expect(lost).toEqual({ values: 0, images: 0, passages: 0, boards: 0, queries: 0, styled: 0 });
    const made = await app.call('worktemplate.create', { title: 'Mode d’emploi', content: content! });
    expect(made).toMatchObject({ kind: 'page', parts: 4, archived: false, shared: false, rev: 1 });
    const kept = await app.call('worktemplate.read', { id: made.id });
    if (kept.content.kind !== 'page') throw new Error('sorte');
    const copy = await app.call('documents.createPage', { projectId: deux.id, typeKey: 'document', title: 'Autre titre', blocks: kept.content.blocks });
    const again = await app.call('documents.readNative', { documentId: copy.item.id });
    expect(again.blocks.slice(1)).toEqual(read.blocks.slice(1));
    expect(again.blocks[0]).toMatchObject({ kind: 'title', text: 'Autre titre' });
  });

  it('un rapport et un sondage se reprennent par leur création ordinaire', async () => {
    const definition = emptyReport('€', REPORT_TEMPLATES[0]!.widgets);
    const r = await app.call('worktemplate.create', { title: 'Point mensuel', content: reportTemplateFrom(definition).content });
    const s = await app.call('worktemplate.create', { title: 'Avis', content: { kind: 'survey', questionnaire: fromTemplate('satisfaction') } });
    expect([r.parts, s.parts]).toEqual([REPORT_TEMPLATES[0]!.widgets.length, 3]);
    expect((await app.call('worktemplate.list', {})).map((t) => t.title)).toEqual(['Avis', 'Point mensuel']);
    expect((await app.call('worktemplate.list', { kind: 'survey' })).map((t) => t.title)).toEqual(['Avis']);
    const rapport = (await app.call('worktemplate.read', { id: r.id })).content;
    const sondage = (await app.call('worktemplate.read', { id: s.id })).content;
    if (rapport.kind !== 'report' || sondage.kind !== 'survey') throw new Error('sorte');
    expect((await app.call('portfolio.saveReport', { name: 'Mars', definition: rapport.definition })).definition).toEqual(definition);
    const survey = await app.call('survey.create', { projectId: (await projet('Un')).id, mode: 'named', questionnaire: sondage.questionnaire });
    expect(survey).toMatchObject({ state: 'draft', title: 'Satisfaction après la réunion' });
  });

  /** Une tâche du 2 au 13 mars 2026, deux sous-tâches qui s'enchaînent, une étiquette, une case. */
  async function tache(projectId: string) {
    const item = (title: string, debut: string, echeance: string, responsable: string, parentId?: string) => app.call('items.create', { projectId, typeKey: 'action', title, phase: 'cadrage', fields: { debut, echeance, responsable }, ...(parentId ? { parentId } : {}) });
    const top = await item('Accueillir', '2026-03-02', '2026-03-13', 'Camille Martin');
    const a = await item('Préparer le poste', '2026-03-02', '2026-03-04', 'Alex Petit', top.id);
    const b = await item('Former', '2026-03-05', '2026-03-10', 'Camille Martin', top.id);
    await app.call('links.create', { projectId, fromId: b.id, toId: a.id, kind: 'depends_on', dependencyType: 'fs' });
    const { labels } = await app.call('label.create', { projectId, name: 'Arrivée', color: 'bleu' });
    await app.call('label.attach', { itemId: a.id, labelId: labels.find((l) => l.name === 'Arrivée')!.id });
    const list = await app.call('checklist.add', { itemId: a.id, text: 'Badge' });
    await app.call('checklist.toggle', { id: list.lists[0]!.entries[0]!.id, done: true });
    return top;
  }
  async function garder(): Promise<string> {
    const { id } = await projet('Origine');
    const top = await tache(id);
    const before = JSON.stringify([await app.call('items.list', { projectId: id }), await app.call('history.list', { projectId: id })]);
    const made = await readTaskTemplate(callOf(app), id, top.id);
    if (!made.ok) throw new Error(made.message);
    const t = await app.call('worktemplate.create', { title: 'Arrivée', content: { kind: 'task', task: made.content } });
    // Le projet d'origine n'est jamais touché.
    expect(JSON.stringify([await app.call('items.list', { projectId: id }), await app.call('history.list', { projectId: id })])).toBe(before);
    return t.id;
  }
  async function poser(templateId: string, projectId: string, people: Record<string, string>, breakAt?: string) {
    const { content } = await app.call('worktemplate.read', { id: templateId });
    if (content.kind !== 'task') throw new Error('sorte');
    const target = await readTaskTarget(callOf(app), projectId);
    const fitted = fitTask(content.task, target.method.definition);
    if (!fitted.ok) throw new Error(fitted.message);
    const named = new Map(fitted.content.roles.flatMap((r) => (people[r.label] ? [[r.key, people[r.label]!] as const] : [])));
    const planned = planTask({ content: fitted.content, def: target.method.definition, startsOn: '2026-04-30', calendar: target.calendar, people: named });
    if (!planned.ok) throw new Error(planned.message);
    if (breakAt) planned.plan.items.find((i) => i.title === breakAt)!.fields.echeance = 'demain';
    return createTaskFromTemplate(callOf(app), target, planned, await lotOf(app));
  }

  it('une tâche et ses sous-tâches se posent dans un autre projet : jours, enchaînement, étiquette, case et rôles', async () => {
    const id = await garder();
    expect(app.currentSession!.db.get<{ content: string }>('SELECT content FROM work_templates WHERE id = ?', id)!.content).not.toMatch(/Camille|Alex|2026-|cadrage/);
    const cible = await projet('Cible');
    await app.call('label.create', { projectId: cible.id, name: 'arrivée', color: 'rouge' });
    const deja = await app.call('items.create', { projectId: cible.id, typeKey: 'action', title: 'Déjà là' });
    const r = await poser(id, cible.id, { 'Intervenant 1': 'Sacha Bernard', 'Intervenant 2': 'Morgan Leroy' });
    expect(r).toMatchObject({ complete: true, failure: null, itemsDone: 3, linksDone: 1, peopleLeftOut: [] });
    const items = await app.call('items.list', { projectId: cible.id });
    const by = (t: string) => items.find((i) => i.title === t)!;
    expect(items).toHaveLength(4);
    expect(r.rootId).toBe(by('Accueillir').id);
    expect(by('Accueillir')).toMatchObject({ phase: deja.phase, fields: { debut: '2026-04-30', echeance: '2026-05-18', responsable: 'Sacha Bernard' } });
    expect(by('Préparer le poste')).toMatchObject({ parentId: by('Accueillir').id, fields: { echeance: '2026-05-05', responsable: 'Morgan Leroy' } });
    expect((await app.call('links.list', { projectId: cible.id })).map((l) => [l.fromId, l.toId])).toEqual([[by('Former').id, by('Préparer le poste').id]]);
    // L'étiquette de même nom sert ; aucune en double.
    const labels = await app.call('label.get', { projectId: cible.id });
    expect(labels.labels.map((l) => l.name)).toEqual(['arrivée']);
    expect(labels.assignments.map((a) => a.itemId)).toEqual([by('Préparer le poste').id]);
    expect((await app.call('checklist.list', { itemId: by('Préparer le poste').id })).lists[0]!.entries).toMatchObject([{ text: 'Badge', done: false }]);
  });

  it('un rôle laissé vide devient un profil à pourvoir, et ce profil redonne le nom du rôle (D-728)', async () => {
    const id = await garder();
    const cible = await projet('Cible');
    const { content } = await app.call('worktemplate.read', { id });
    if (content.kind !== 'task') throw new Error('sorte');
    const target = await readTaskTarget(callOf(app), cible.id);
    const known = (await app.call('people.list')).people.map((p) => ({ name: p.name, profile: !!p.profile }));
    const open = openRoles(content.task, new Map(), known);
    expect(open.profiles).toEqual(['Intervenant 1', 'Intervenant 2']);
    const planned = planTask({ content: content.task, def: target.method.definition, startsOn: '2026-04-30', calendar: target.calendar, people: open.people });
    if (!planned.ok) throw new Error(planned.message);
    const r = await createTaskFromTemplate(callOf(app), target, planned, await lotOf(app), open.profiles);
    expect(r).toMatchObject({ complete: true, peopleLeftOut: [] });
    expect((await app.call('people.list')).people.filter((p) => p.profile).map((p) => p.name).sort()).toEqual(['Intervenant 1', 'Intervenant 2']);
    const again = await readTaskTemplate(callOf(app), cible.id, r.rootId!);
    if (!again.ok) throw new Error(again.message);
    expect(again.roles.map((x) => [x.label, x.profile])).toEqual([['Intervenant 1', true], ['Intervenant 2', true]]);
  });

  it('un refus en cours de route ne laisse aucun élément', async () => {
    const id = await garder();
    const cible = await projet('Cible');
    const r = await poser(id, cible.id, {}, 'Former');
    expect(r).toMatchObject({ complete: false, rolledBack: true, rootId: null });
    expect(await app.call('items.list', { projectId: cible.id })).toEqual([]);
  });

  it('se renomme, se remplace, s’archive et se restaure ; le Journal ne garde pas le contenu', async () => {
    const made = await app.call('worktemplate.create', { title: 'A', content: page('Secret') });
    await app.call('worktemplate.update', { id: made.id, content: page('Autre secret'), rev: 1 });
    expect((await app.call('worktemplate.update', { id: made.id, title: 'B', rev: 2 })).rev).toBe(3);
    // Rien ne change : ni révision, ni ligne au Journal.
    expect((await app.call('worktemplate.update', { id: made.id, title: 'B', content: page('Autre secret'), rev: 3 })).rev).toBe(3);
    await expect(app.call('worktemplate.update', { id: made.id, title: 'C', rev: 1 })).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(app.call('worktemplate.update', { id: made.id, content: { kind: 'survey', questionnaire: fromTemplate('vote') }, rev: 3 })).rejects.toMatchObject({ code: 'VALIDATION' });
    await app.call('worktemplate.archive', { id: made.id, archived: true });
    expect(await app.call('worktemplate.list', {})).toEqual([]);
    expect(await app.call('worktemplate.list', { includeArchived: true })).toMatchObject([{ archived: true, title: 'B' }]);
    await expect(app.call('worktemplate.update', { id: made.id, title: 'Non', rev: 4 })).rejects.toMatchObject({ code: 'IMMUTABLE' });
    await expect(app.call('worktemplate.share', { id: made.id })).rejects.toMatchObject({ code: 'CONFLICT' });
    await app.call('worktemplate.archive', { id: made.id, archived: false });
    const said = app.currentSession!.db.all<{ action: string; data: string }>("SELECT action, data FROM events WHERE entity_kind = 'work_template' ORDER BY rowid");
    expect(said.map((e) => e.action.replace('work_template.', ''))).toEqual(['created', 'updated', 'updated', 'archived', 'restored']);
    expect(said[0]!.data).toContain('Modèle de page');
    expect(JSON.stringify(said)).not.toContain('secret');
  });

  it('un contenu abîmé se dit à la lecture, sans empêcher la liste', async () => {
    const made = await app.call('worktemplate.create', { title: 'A', content: page('x') });
    for (const content of ['{', '{}', JSON.stringify({ kind: 'survey', questionnaire: fromTemplate('vote') })]) {
      app.currentSession!.db.run('UPDATE work_templates SET content = ? WHERE id = ?', content, made.id);
      await expect(app.call('worktemplate.read', { id: made.id })).rejects.toMatchObject({ code: 'VALIDATION' });
      expect(await app.call('worktemplate.list', {})).toHaveLength(1);
    }
    await expect(app.call('worktemplate.create', { title: 'X', content: { kind: 'page', blocks: [{ kind: 'keep', from: 0 }] } })).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});

describe('dans une équipe', () => {
  equipeAssemblee();
  const titres = async (o: Ordinateur) => (await o.call('worktemplate.list', {})).map((t) => t.title);

  it('un modèle reste chez son auteur, part quand il le propose, puis suit ses changements ; en Lecture, rien ne change', async () => {
    const { bo, projet } = await projetPartage();
    const cy = await ordinateur('Cy');
    await admet(ana, cy);
    await ana.call('team.setAccess', { projectId: projet, memberId: (await membre(cy)).id, access: { kind: 'profile', profileId: (await profil('Lecture')).id } });
    await tour(ana, cy, bo);
    const made = await bo.call('worktemplate.create', { title: 'Perso', content: page('un') });
    await tour(bo, ana, cy);
    expect([await titres(ana), await titres(cy)]).toEqual([[], []]);
    const shared = await bo.call('worktemplate.share', { id: made.id });
    await tour(bo, ana, cy);
    expect([await titres(ana), await titres(cy)]).toEqual([['Perso'], ['Perso']]);
    await bo.call('worktemplate.update', { id: made.id, title: 'Commun', content: page('deux'), rev: shared.rev });
    await tour(bo, ana, cy);
    const { rev, content } = await cy.call('worktemplate.read', { id: made.id });
    expect(content).toEqual(page('deux'));
    await expect(cy.call('worktemplate.update', { id: made.id, title: 'Pris', rev })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const perso = await cy.call('worktemplate.create', { title: 'À moi', content: page('un') });
    await expect(cy.call('worktemplate.share', { id: perso.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  }, 120_000);

  it('changé en même temps par deux personnes : « À vérifier » montre les deux, lisibles', async () => {
    const { bo } = await projetPartage();
    const m = await ana.call('worktemplate.create', { title: 'Commun', content: page('un') });
    const s = await ana.call('worktemplate.share', { id: m.id });
    await tour(ana, bo);
    const chezBo = await bo.call('worktemplate.read', { id: m.id });
    await ana.call('worktemplate.update', { id: m.id, content: page('version d’Ana'), rev: s.rev });
    await bo.call('worktemplate.update', { id: m.id, content: page('version de Bo'), rev: chezBo.rev });
    await tour(ana, bo, ana, bo);
    const vus = JSON.stringify(await ana.call('team.review', {}));
    expect(vus).toContain('version d’Ana');
    expect(vus).toContain('version de Bo');
    expect(vus).not.toContain('blocks');
  }, 120_000);
});
