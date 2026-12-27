/** Un modèle reste chez son auteur tant qu'il n'est ni publié ni proposé, et sert à ses propres projets quel que soit son accès (D-660). */
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { createDeliverable } from '../../src/renderer/features/documents/create-deliverable-steps';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { admet, ana, env, equipeAssemblee, membre, ordinateur, profil, projetPartage, tour, type Ordinateur } from '../helpers/equipe-assemblee';
import { methodeV2, modelePublie, NOTE_METHOD_KEY } from '../helpers/sm19-modeles';

equipeAssemblee();

const messages = (o: Ordinateur) => o.s.db.all<{ title: string; body: string }>('SELECT title, body FROM message_templates ORDER BY title').map((m) => `${m.title} : ${m.body}`);
const modeles = (o: Ordinateur) =>
  o.s.db.all<{ name: string; versions: string | null }>("SELECT t.name, group_concat(v.version || ' ' || v.status) AS versions FROM document_templates t LEFT JOIN document_template_versions v ON v.template_id = t.id GROUP BY t.id ORDER BY t.name").map((t) => `${t.name} : ${t.versions}`);
const importe = (o: Ordinateur, name: string) => o.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, `${name}.docx`)), name, methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
const enLecture = async (avant?: (cy: Ordinateur) => Promise<unknown>): Promise<{ cy: Ordinateur; projet: string; bo: Ordinateur }> => {
  const { bo, projet } = await projetPartage();
  const cy = await ordinateur('Cy');
  await avant?.(cy);
  await admet(ana, cy);
  await ana.call('team.setAccess', { projectId: projet, memberId: (await membre(cy)).id, access: { kind: 'profile', profileId: (await profil('Lecture')).id } });
  await tour(ana, cy, bo);
  return { cy, projet, bo };
};

it('en Lecture, un livrable se crée dans son propre projet, et rien n’en part', async () => {
  const { cy } = await enLecture();
  const prive = await cy.call('projects.create', { name: 'Projet à moi', code: 'MOI', methodKey: 'builtin.simple' });
  const { method } = await cy.call('projects.get', { id: prive.id });
  const docTypeKey = method.definition.objectTypes.find((t) => t.traits.includes('document'))!.key;
  const fait = await createDeliverable(((m: never, p: never) => cy.call(m, p)) as never, { libraryKey: 'generique.note_cadrage', def: method.definition, docTypeKey });
  expect(fait).toMatchObject({ ok: true, reused: false });
  const avant = modeles(cy);
  expect(avant).toEqual([expect.stringMatching(/ : 1 published$/)]);
  await tour(cy, ana, cy);
  expect([modeles(cy), modeles(ana)]).toEqual([avant, []]);
}, 120_000);

it('en Lecture, ses modèles de message s’écrivent ; les proposer est refusé, avec la vraie raison', async () => {
  const { cy } = await enLecture();
  const m = await cy.call('communications.createTemplate', { title: 'Relance', subject: '', body: 'un' });
  const n = await cy.call('communications.updateTemplate', { id: m.id, title: 'Relance', subject: '', body: 'deux', rev: m.rev });
  await expect(cy.call('communications.shareTemplate', { id: m.id })).rejects.toMatchObject({ code: 'FORBIDDEN', message: expect.stringContaining('il faut pouvoir modifier un projet partagé') });
  expect(n.shared).toBe(false);
  await cy.call('communications.archiveTemplate', { id: m.id, archived: true });
  await tour(cy, ana);
  expect(messages(ana)).toEqual([]);
}, 120_000);

it('un modèle de message part quand on le propose, puis suit ses changements', async () => {
  const { bo, cy } = await enLecture();
  const m = await bo.call('communications.createTemplate', { title: 'Brouillon perso', subject: '', body: 'un' });
  await tour(bo, ana, cy);
  expect(messages(ana)).toEqual([]);
  const p = await bo.call('communications.shareTemplate', { id: m.id });
  await tour(bo, ana, cy);
  expect([messages(ana), messages(cy)]).toEqual([['Brouillon perso : un'], ['Brouillon perso : un']]);
  await bo.call('communications.updateTemplate', { id: m.id, title: 'Relance', subject: '', body: 'deux', rev: p.rev });
  await tour(bo, ana, cy);
  expect([messages(ana), messages(cy)]).toEqual([['Relance : deux'], ['Relance : deux']]);
  // Il est maintenant à l'équipe : en Lecture, il se lit seulement.
  await expect(cy.call('communications.archiveTemplate', { id: m.id, archived: true })).rejects.toMatchObject({ code: 'FORBIDDEN' });
}, 120_000);

it('un brouillon de modèle de document ne montre rien aux autres ; il arrive entier avec sa publication', async () => {
  await ana.call('methods.importDefinition', { definition: methodeV2() });
  const { bo } = await projetPartage();
  await importe(bo, 'Brouillon de Bo');
  await tour(bo, ana);
  expect(modeles(ana)).toEqual([]);
  await modelePublie(bo.app, env.root, { name: 'Note de Bo', file: 'note-de-bo.docx' });
  await tour(bo, ana);
  expect(modeles(ana)).toEqual(['Note de Bo : 1 published']);
}, 120_000);

it('les modèles d’avant l’entrée restent chez soi ; le nom changé d’un modèle publié n’en envoie pas la moitié', async () => {
  const bo = await ordinateur('Bo');
  await bo.call('methods.importDefinition', { definition: methodeV2() });
  const { id } = await modelePublie(bo.app, env.root, { name: 'Ancien', file: 'ancien.docx' });
  await bo.call('communications.createTemplate', { title: 'Ancien', subject: '', body: 'un' });
  await admet(ana, bo);
  const projet = (await ana.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: 'builtin.simple' })).id;
  await ana.call('team.shareProject', { projectId: projet, access: [{ memberId: (await membre(bo)).id, access: { kind: 'profile', profileId: (await profil('Modification')).id } }] });
  await tour(ana, bo);
  await bo.call('documents.updateTemplate', { templateId: id, name: 'Ancien renommé' });
  await tour(bo, ana);
  expect([modeles(ana), messages(ana)]).toEqual([[], []]);
  // Choisi pour un livrable de l'équipe, il part entier.
  await bo.call('documents.setDeliverableTemplate', { methodKey: NOTE_METHOD_KEY, deliverableId: 'doc_note', templateId: id });
  await tour(bo, ana);
  expect(modeles(ana)).toEqual(['Ancien renommé : 1 published']);
}, 120_000);

it('un choix de modèle fait chez soi cède à celui de l’équipe', async () => {
  const { cy, bo } = await enLecture((o) => o.call('methods.importDefinition', { definition: methodeV2() }));
  await ana.call('methods.importDefinition', { definition: methodeV2() });
  const choisit = (o: Ordinateur, templateId: string) => o.call('documents.setDeliverableTemplate', { methodKey: NOTE_METHOD_KEY, deliverableId: 'doc_note', templateId });
  const choix = (o: Ordinateur) => o.s.db.get<{ id: string }>('SELECT template_id AS id FROM document_template_links WHERE method_key = ?', NOTE_METHOD_KEY)?.id;
  const [sien, commun] = [(await importe(cy, 'À moi')).id, (await modelePublie(ana.app, env.root, { name: 'Commun', file: 'commun.docx' })).id];
  await choisit(cy, sien);
  await choisit(ana, commun);
  for (let n = 0; n < 2; n++) await tour(ana, bo, cy);
  expect([choix(ana), choix(bo), choix(cy)]).toEqual([commun, commun, commun]);
  expect(modeles(cy)).toEqual(['Commun : 1 published', 'À moi : 1 draft'].sort());
}, 120_000);

it('proposé à une autre équipe, un modèle ne l’est pas à celle-ci ; hors équipe, rien ne se propose', async () => {
  const { bo, cy } = await enLecture();
  const m = await bo.call('communications.createTemplate', { title: 'De Bo', subject: '', body: 'un' });
  bo.s.tx(() => bo.s.db.run("UPDATE message_templates SET team_id = 'autre équipe' WHERE id = ?", m.id));
  const n = await bo.call('communications.updateTemplate', { id: m.id, title: 'De Bo', subject: '', body: 'deux', rev: m.rev });
  await tour(bo, ana, cy);
  expect([n.shared, messages(ana)]).toEqual([false, []]);
  expect((await bo.call('communications.shareTemplate', { id: m.id })).shared).toBe(true);
  await tour(bo, ana, cy);
  expect(messages(ana)).toEqual(['De Bo : deux']);
  const autre = await bo.call('communications.createTemplate', { title: 'Autre', subject: '', body: 'un' });
  await bo.call('team.removeMember', { memberId: (await membre(bo)).id });
  await expect(bo.call('communications.shareTemplate', { id: autre.id })).rejects.toMatchObject({ code: 'CONFLICT' });
  expect((await bo.call('communications.listTemplates', {})).map((t) => t.shared)).toEqual([false, false]);
}, 120_000);
