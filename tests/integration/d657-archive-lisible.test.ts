/** D-657 et D-658 : l'archive en clair d'un projet montre son suivi et le dessin de ses schémas, sans Project OS. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { fromTemplate } from '../../src/core/surveys';
import { sampleMindmap } from '../fixtures/schemas/models';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Intranet', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

async function archive() {
  const zip = join(env.root, 'intranet.zip');
  await app.call('backup.exportProjectDossier', { projectId, destination: zip, plain: true });
  const dir = join(env.root, 'extrait');
  const check = await app.call('backup.verifyProjectDossier', { path: zip, output: 'directory', destination: dir });
  return { dir, check, index: readFileSync(join(dir, 'index.html'), 'utf8') };
}

it('analyses, points d’avancement, communications et sondages se lisent dans l’index', async () => {
  await app.call('analysis.create', { projectId, kind: 'swot', title: 'Bilan', data: { strengths: ['Équipe <motivée>'], weaknesses: [], opportunities: [], threats: ['Budget serré'] } });
  const matrix = await app.call('analysis.create', {
    projectId, kind: 'decision_matrix', title: 'Hébergeur',
    data: { criteria: [{ id: 'prix', label: 'Prix', weight: 2, direction: 'higher_better' }], options: [{ id: 'a', label: 'Offre A', scores: { prix: 4 } }, { id: 'b', label: 'Offre B', scores: {} }] },
  });
  const opportunity = await app.call('analysis.create', { projectId, kind: 'opportunity', title: 'Dossier' });
  await app.call('analysis.update', { projectId, id: opportunity.id, rev: opportunity.rev, title: 'Dossier', data: { ...(opportunity.data as object), context: 'Site vieillissant', matrixId: matrix.id } as never });
  await app.call('analysis.create', { projectId, kind: 'ishikawa', title: 'Causes', data: { effect: 'Retards', families: [{ label: 'Méthodes', causes: ['Revue tardive'] }] } });
  await app.call('analysis.create', { projectId, kind: 'pareto', title: 'Demandes', data: { source: null, categories: [{ label: 'Accès', count: 3 }, { label: 'Panne', count: 1 }] } });
  await app.call('report.create', { projectId, reportDate: '2026-12-01', weather: 'watch', weatherNote: 'Recette décalée' });
  await app.call('communications.create', { projectId, title: 'Relance', subject: 'Votre avis', body: 'Bonjour,\nmerci de répondre.' });
  const survey = async (mode: 'named' | 'anonymous') => {
    const d = await app.call('survey.create', { projectId, mode, questionnaire: fromTemplate('satisfaction') });
    return app.call('survey.open', { id: d.id, rev: d.rev });
  };
  const named = await survey('named');
  await app.call('survey.answer', { surveyId: named.id, respondentName: 'Claire Martin', answers: { note: 4, commentaire: 'Très clair' } });
  const anonymous = await survey('anonymous');
  for (let i = 0; i < 2; i++) await app.call('survey.castBallot', { id: anonymous.id, answers: { note: 1, commentaire: `Secret ${i}` } });
  await app.call('survey.close', { id: anonymous.id, rev: anonymous.rev });

  const { index } = await archive();
  for (const text of ['Équipe &lt;motivée&gt;', 'Budget serré', 'Offre A', 'incomplet', 'Site vieillissant', 'Matrice de décision citée : Hébergeur', 'Effet étudié : Retards', 'Revue tardive', '75 %', 'Point du 01/12/2026', '⛅ À surveiller', 'Recette décalée', 'Objet : Votre avis', 'merci de répondre.', 'Claire Martin : Très clair', 'pas assez de réponses']) {
    expect(index, text).toContain(text);
  }
  expect(index).not.toContain('Secret');
  expect(index).not.toContain('<motivée>');
});

it('une analyse abîmée est dite illisible, sans empêcher l’export', async () => {
  const a = await app.call('analysis.create', { projectId, kind: 'swot', title: 'Abîmée' });
  app.requireSession().db.run('UPDATE analyses SET data = ? WHERE id = ?', '{"strengths":', a.id);
  expect((await archive()).index).toContain('Contenu illisible ici ; il est dans dossier.json.');
});

it('chaque version d’un schéma a son dessin, relu et contrôlé ; un projet sans suivi n’a pas de partie vide', async () => {
  const model = sampleMindmap();
  const d = await app.call('documents.createDiagram', { projectId, typeKey: 'document', title: 'Atelier', content: model });
  await app.call('documents.saveDiagramVersion', { documentId: d.item.id, baseVersion: 1, content: { ...model, nodes: model.nodes.map((n, i) => (i === 0 ? { ...n, label: 'Nouveau centre' } : n)) } });
  const { dir, check, index } = await archive();
  expect(check.counts).toMatchObject({ altered: 0, missing: 0, unexpected: 0, conforming: 4 });
  const entries = (JSON.parse(readFileSync(join(dir, 'dossier.json'), 'utf8')) as { drawings: { entry: string }[] }).drawings.map((x) => x.entry);
  expect(entries).toHaveLength(2);
  for (const entry of entries) {
    expect(index).toContain(`<a href="${entry}">Voir le dessin</a>`);
    expect(readFileSync(join(dir, ...entry.split('/')), 'utf8')).toMatch(/^<svg|^<\?xml/);
  }
  expect(readFileSync(join(dir, ...entries[1]!.split('/')), 'utf8')).toContain('Nouveau centre');
  for (const id of ['analyses', 'avancement', 'communications', 'sondages']) expect(index).not.toContain(`id="${id}"`);
});

it('réservations de salles et de matériel : l’archive dit qu’elles restent dans l’application', async () => {
  const item = await app.call('items.create', { projectId, typeKey: 'action', title: 'Préparer la salle' });
  const room = await app.call('bookings.addThing', { name: 'Salle A', kind: 'room', place: '', count: 1, notes: '' });
  const book = (day: string, link: { projectId: string | null; itemId: string | null }) => app.call('bookings.save', { thingId: room.id, startAt: `${day}T09:00`, endAt: `${day}T10:00`, quantity: 1, label: '', ...link });
  await book('2027-01-12', { projectId, itemId: item.id });
  await book('2027-01-13', { projectId, itemId: null });
  await book('2027-01-14', { projectId: null, itemId: null });
  const { index } = await archive();
  expect(index).toContain('2 réservations de salles ou de matériel ne sont pas reprises.');
});
