/** D-687 — modèles de schémas de l'Espace de travail : dessinés une fois, repris dans les projets, gardés par leur auteur tant qu'ils ne sont pas proposés. */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { checkDiagram, emptyDiagram, whiteboardFromTemplate, type AnyDiagramModel } from '../../src/core/diagrams';
import { testEnv, type TestEnv } from '../helpers/backend';
import { admet, ana, equipeAssemblee, membre, ordinateur, profil, projetPartage, tour, type Ordinateur } from '../helpers/equipe-assemblee';

const TACHE = '01900000-0000-7000-8000-000000000001';
const carte = (label: string): AnyDiagramModel => emptyDiagram('mindmap', label);

describe('sur un ordinateur', () => {
  let env: TestEnv;
  let app: BackendApp;
  beforeEach(async () => {
    env = testEnv();
    app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  });
  afterEach(() => env.cleanup());

  it('se crée, se redessine, se renomme, s’archive et se restaure', async () => {
    const made = await app.call('documents.createDiagramTemplate', { title: 'Cadrage', content: carte('But') });
    expect(made).toMatchObject({ title: 'Cadrage', kind: 'mindmap', archived: false, shared: false, rev: 1 });
    const drawn = await app.call('documents.updateDiagramTemplate', { id: made.id, content: carte('Objectif'), rev: 1 });
    const named = await app.call('documents.updateDiagramTemplate', { id: made.id, title: 'Cadrage court', rev: drawn.rev });
    expect(named).toMatchObject({ title: 'Cadrage court', rev: 3 });
    const read = await app.call('documents.readDiagramTemplate', { id: made.id });
    expect(read.content).toEqual(carte('Objectif'));
    expect(read.outline).toContain('Objectif');
    // Rien ne change : ni révision, ni ligne au Journal.
    expect((await app.call('documents.updateDiagramTemplate', { id: made.id, title: 'Cadrage court', content: carte('Objectif'), rev: 3 })).rev).toBe(3);
    await app.call('documents.archiveDiagramTemplate', { id: made.id, archived: true });
    expect(await app.call('documents.listDiagramTemplates', {})).toEqual([]);
    expect(await app.call('documents.listDiagramTemplates', { includeArchived: true })).toMatchObject([{ archived: true }]);
    await expect(app.call('documents.updateDiagramTemplate', { id: made.id, title: 'Non', rev: 4 })).rejects.toMatchObject({ code: 'IMMUTABLE' });
    await app.call('documents.archiveDiagramTemplate', { id: made.id, archived: false });
    expect(await app.call('documents.listDiagramTemplates', {})).toHaveLength(1);
    const said = app.currentSession!.db.all<{ action: string; data: string }>("SELECT action, data FROM events WHERE entity_kind = 'diagram_template' ORDER BY rowid");
    expect(said.map((e) => e.action.replace('documents.diagram_template_', ''))).toEqual(['created', 'updated', 'updated', 'archived', 'restored']);
    expect(JSON.stringify(said)).not.toContain('Objectif');
  });

  it('garde le dessin seul : ni tâche, ni vote', async () => {
    const carteLiee = { ...carte('But'), nodes: [{ id: 'n1', label: 'But', x: 0, y: 0, itemId: TACHE }] };
    const a = await app.call('documents.createDiagramTemplate', { title: 'A', content: carteLiee as never });
    expect((await app.call('documents.readDiagramTemplate', { id: a.id })).content.nodes).toEqual([{ id: 'n1', label: 'But', x: 0, y: 0 }]);
    const tableau = checkDiagram({ schemaVersion: 4, kind: 'whiteboard', nodes: [{ id: 'e1', shape: 'note', label: 'Idée', x: 0, y: 0, votes: 3, itemId: TACHE }], edges: [], strokes: [] });
    const b = await app.call('documents.createDiagramTemplate', { title: 'B', content: tableau });
    const lu = (await app.call('documents.readDiagramTemplate', { id: b.id })).content;
    expect(JSON.stringify(lu)).not.toMatch(/votes|itemId/);
    expect(lu.schemaVersion).toBe(2);
  });

  it('refuse une ancienne révision, une autre sorte et un contenu abîmé, sans rien changer', async () => {
    const made = await app.call('documents.createDiagramTemplate', { title: 'A', content: carte('But') });
    await app.call('documents.updateDiagramTemplate', { id: made.id, title: 'B', rev: 1 });
    await expect(app.call('documents.updateDiagramTemplate', { id: made.id, title: 'C', rev: 1 })).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(app.call('documents.updateDiagramTemplate', { id: made.id, content: whiteboardFromTemplate('ideas'), rev: 2 })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('documents.createDiagramTemplate', { title: 'X', content: { kind: 'mindmap' } as never })).rejects.toThrow();
    app.currentSession!.db.run("UPDATE diagram_templates SET content = '{}' WHERE id = ?", made.id);
    await expect(app.call('documents.readDiagramTemplate', { id: made.id })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await app.call('documents.listDiagramTemplates', {})).toMatchObject([{ title: 'B', rev: 2 }]);
  });

  it('contenu reçu d’un collègue : liens retirés à la lecture, sorte différente refusée', async () => {
    const made = await app.call('documents.createDiagramTemplate', { title: 'Reçu', content: carte('But') });
    const pose = (content: unknown) => app.currentSession!.db.run('UPDATE diagram_templates SET content = ? WHERE id = ?', JSON.stringify(content), made.id);
    const liee = { ...carte('But'), nodes: [{ id: 'n1', label: 'But', x: 0, y: 0, itemId: TACHE }] };
    pose(liee);
    expect(JSON.stringify((await app.call('documents.readDiagramTemplate', { id: made.id })).content)).not.toContain('itemId');
    pose(emptyDiagram('procedure', 'Autre'));
    await expect(app.call('documents.readDiagramTemplate', { id: made.id })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('sert à un projet, dont la copie reste indépendante', async () => {
    const p = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const made = await app.call('documents.createDiagramTemplate', { title: 'Cadrage', content: carte('But') });
    const { content } = await app.call('documents.readDiagramTemplate', { id: made.id });
    const { method } = await app.call('projects.get', { id: p.id });
    const typeKey = method.definition.objectTypes.find((t) => t.traits.includes('document'))!.key;
    const doc = await app.call('documents.createDiagram', { projectId: p.id, typeKey, title: 'Notre cadrage', content });
    await app.call('documents.updateDiagramTemplate', { id: made.id, content: carte('Autre'), rev: 1 });
    expect((await app.call('documents.readDiagram', { documentId: doc.item.id })).content).toEqual(carte('But'));
  });

  it('un brouillon se garde et attend, sauf pour un modèle archivé', async () => {
    const made = await app.call('documents.createDiagramTemplate', { title: 'Cadrage', content: carte('But') });
    const brouillon = { kind: 'diagram' as const, subjectId: made.id, baseVersion: 1, content: JSON.stringify(carte('En cours')), open: true };
    await app.call('ui.keepDraft', brouillon);
    expect(await app.call('ui.waitingDrafts', {})).toMatchObject([{ kind: 'diagram', subjectId: made.id, projectId: null, ref: 'Schéma', title: 'Cadrage' }]);
    await app.call('documents.archiveDiagramTemplate', { id: made.id, archived: true });
    expect(await app.call('ui.waitingDrafts', {})).toEqual([]);
    await expect(app.call('ui.keepDraft', brouillon)).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});

describe('dans une équipe', () => {
  equipeAssemblee();
  const titres = async (o: Ordinateur) => (await o.call('documents.listDiagramTemplates', {})).map((t) => t.title);

  it('un modèle reste chez son auteur, part quand il le propose, puis suit ses changements', async () => {
    const { bo } = await projetPartage();
    const cy = await ordinateur('Cy');
    await admet(ana, cy);
    await tour(ana, cy, bo);
    const made = await bo.call('documents.createDiagramTemplate', { title: 'Perso', content: carte('un') });
    await tour(bo, ana, cy);
    expect([await titres(ana), await titres(cy)]).toEqual([[], []]);
    const shared = await bo.call('documents.shareDiagramTemplate', { id: made.id });
    expect(shared.shared).toBe(true);
    await tour(bo, ana, cy);
    expect([await titres(ana), await titres(cy)]).toEqual([['Perso'], ['Perso']]);
    await bo.call('documents.updateDiagramTemplate', { id: made.id, title: 'Commun', content: carte('deux'), rev: shared.rev });
    await tour(bo, ana, cy);
    expect((await ana.call('documents.readDiagramTemplate', { id: made.id })).content).toEqual(carte('deux'));
    expect(await titres(cy)).toEqual(['Commun']);
  }, 120_000);

  it('en Lecture, le proposer ou changer celui de l’équipe est refusé ; un modèle à soi s’écrit', async () => {
    const { bo, projet } = await projetPartage();
    const cy = await ordinateur('Cy');
    await admet(ana, cy);
    await ana.call('team.setAccess', { projectId: projet, memberId: (await membre(cy)).id, access: { kind: 'profile', profileId: (await profil('Lecture')).id } });
    await tour(ana, cy, bo);
    const commun = await bo.call('documents.createDiagramTemplate', { title: 'Commun', content: carte('un') });
    await bo.call('documents.shareDiagramTemplate', { id: commun.id });
    await tour(bo, ana, cy);
    const { rev } = await cy.call('documents.readDiagramTemplate', { id: commun.id });
    await expect(cy.call('documents.updateDiagramTemplate', { id: commun.id, title: 'Pris', rev })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const perso = await cy.call('documents.createDiagramTemplate', { title: 'À moi', content: carte('un') });
    await expect(cy.call('documents.shareDiagramTemplate', { id: perso.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await tour(cy, ana);
    expect(await titres(ana)).toEqual(['Commun']);
  }, 120_000);

  it('deux dessins changés en même temps : « À vérifier » montre les deux plans, sans coordonnées', async () => {
    const { bo } = await projetPartage();
    const m = await ana.call('documents.createDiagramTemplate', { title: 'Commun', content: carte('un') });
    const s = await ana.call('documents.shareDiagramTemplate', { id: m.id });
    await tour(ana, bo);
    const chezBo = await bo.call('documents.readDiagramTemplate', { id: m.id });
    await ana.call('documents.updateDiagramTemplate', { id: m.id, content: carte('version d’Ana'), rev: s.rev });
    await bo.call('documents.updateDiagramTemplate', { id: m.id, content: carte('version de Bo'), rev: chezBo.rev });
    await tour(ana, bo, ana, bo);
    const vus = JSON.stringify(await ana.call('team.review', {}));
    expect(vus).toContain('version d’Ana');
    expect(vus).toContain('version de Bo');
    expect(vus).toContain('Dessin');
    expect(vus).not.toContain('schemaVersion');
  }, 120_000);
});
