/**
 * Formulaires à remplir sans Project OS (D-702 à D-704) : le formulaire enregistré, le fichier envoyé, la réponse relue puis classée, dans un projet
 * et dans les demandes ; et le sondage rempli de la même façon.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { FormFileKind, FormRecord } from '../../src/core/contracts/api/forms';
import type { PosError } from '../../src/core/contracts/errors';
import { itemSlots, REQUEST_SLOTS, starterForm } from '../../src/core/forms';
import { fromTemplate } from '../../src/core/surveys';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fillWorkbookFile, pageResponse } from '../helpers/reponse-recue';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

async function rejected(p: Promise<unknown>, code: string): Promise<PosError> {
  const e = await p.then(() => null, (x: unknown) => x as PosError);
  expect(e?.code, e?.message ?? 'refus attendu').toBe(code);
  return e!;
}

async function space() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'e'), name: 'Espace' });
  const project = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const dir = join(env.root, 'echange');
  mkdirSync(dir, { recursive: true });
  return { app, project, dir };
}

const request = starterForm({ kind: 'request' }, REQUEST_SLOTS);
const REQUEST_TITLE = request.questionnaire.questions[0]!.field.key;

async function itemForm(app: BackendApp, projectId: string, typeKey = 'action') {
  const { method } = await app.call('projects.get', { id: projectId });
  const type = method.definition.objectTypes.find((t) => t.key === typeKey)!;
  const definition = starterForm({ kind: 'item', typeKey }, itemSlots(type));
  return { form: await app.call('form.save', { projectId, definition }), definition, title: definition.questionnaire.questions[0]!.field.key, type };
}
const sent = async (app: BackendApp, form: FormRecord, dir: string, kind: FormFileKind) => (await app.call('form.exportFile', { id: form.id, kind, targetPath: join(dir, `${form.id}-${kind}`) })).path;
const counts = (app: BackendApp) => {
  const db = app.requireSession().db;
  return ['items', 'portfolio_requests', 'form_receipts', 'events'].map((t) => db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${t}`)!.n);
};

describe('formulaire', () => {
  it('se modifie jusqu’à l’envoi, puis se fige ; il se supprime et se remet', async () => {
    const { app, project, dir } = await space();
    const { form, definition } = await itemForm(app, project.id);
    const renamed = { ...definition, questionnaire: { ...definition.questionnaire, title: 'Nouveau titre' } };
    const second = await app.call('form.save', { projectId: project.id, id: form.id, rev: form.rev, definition: renamed });
    expect(second).toMatchObject({ title: 'Nouveau titre', sentAt: null });
    await rejected(app.call('form.save', { projectId: project.id, id: form.id, rev: form.rev, definition }), 'CONFLICT');
    await rejected(app.call('form.save', { projectId: null, id: form.id, rev: second.rev, definition: request }), 'NOT_FOUND');
    await rejected(app.call('form.save', { projectId: null, definition }), 'VALIDATION');
    await rejected(app.call('form.exportFile', { id: form.id, kind: 'page', targetPath: join(env!.workspacesDir, 'e', 'x') }), 'VALIDATION');
    expect((await app.call('form.list', { projectId: project.id }))[0]!.sentAt).toBeNull();
    await sent(app, form, dir, 'page');
    const [frozen] = await app.call('form.list', { projectId: project.id });
    expect(frozen!.sentAt).not.toBeNull();
    await rejected(app.call('form.save', { projectId: project.id, id: form.id, rev: frozen!.rev, definition }), 'IMMUTABLE');
    await app.call('form.remove', { id: form.id, rev: frozen!.rev });
    expect(await app.call('form.list', { projectId: project.id })).toEqual([]);
    expect(await app.call('form.restore', { id: form.id })).toMatchObject({ title: 'Nouveau titre' });
    expect(await app.call('form.list', { projectId: null })).toEqual([]);
  });

  it('le fichier envoyé ne dit ni le projet, ni l’espace, ni qui l’a fait', async () => {
    const { app, project, dir } = await space();
    const { form } = await itemForm(app, project.id);
    const page = readFileSync(await sent(app, form, dir, 'page'), 'utf8');
    for (const secret of [form.id, project.id, 'Alpha', 'Espace', app.requireSession().actor.name]) expect(page).not.toContain(secret);
  });
});

describe('réponse reçue', () => {
  it('un élément naît d’une réponse relue, par la page ou le classeur ; rien avant l’accord', async () => {
    const { app, project, dir } = await space();
    const { form, title, type } = await itemForm(app, project.id);
    const text = itemSlots(type).text!;
    const page = readFileSync(await sent(app, form, dir, 'page'), 'utf8');
    const reply = join(dir, 'r.posreponse');
    writeFileSync(reply, pageResponse(page, 'Ana Durand', { [title]: 'Prévenir le fournisseur', [text]: 'Avant lundi' }));
    const before = counts(app);
    const preview = await app.call('form.readResponse', { projectId: project.id, filePath: reply });
    expect(preview).toMatchObject({ formId: form.id, respondentName: 'Ana Durand', title: 'Prévenir le fournisseur', setAside: [], alreadyAt: null });
    expect(preview.fields[text]).toMatch(/^Avant lundi\s+Transmis par Ana Durand$/);
    expect(counts(app)).toEqual(before);
    const accept = { formId: form.id, filePath: reply, digest: preview.digest, title: 'Titre corrigé', fields: preview.fields };
    const made = await app.call('form.acceptResponse', accept);
    expect(await app.call('items.get', { id: made.id })).toMatchObject({ title: 'Titre corrigé', typeKey: 'action', projectId: project.id });
    // Le même contenu une seconde fois : dit, puis refusé sauf demande expresse.
    expect((await app.call('form.readResponse', { projectId: project.id, filePath: reply })).alreadyAt).not.toBeNull();
    expect((await rejected(app.call('form.acceptResponse', accept), 'CONFLICT')).details).toMatchObject({ reason: 'already_filed' });
    expect((await app.call('form.acceptResponse', { ...accept, again: true })).id).not.toBe(made.id);
    expect((await app.call('form.list', { projectId: project.id }))[0]!.received).toBe(2);
    // Le même formulaire, rempli dans Excel.
    const book = fillWorkbookFile(await sent(app, form, dir, 'workbook'), join(dir, 'r.xlsx'), { '@nom': 'Bo', [title]: 'Autre' });
    expect(await app.call('form.readResponse', { projectId: project.id, filePath: book })).toMatchObject({ respondentName: 'Bo', title: 'Autre', alreadyAt: null });
    // Le Journal garde le titre du formulaire, jamais un nom ni une réponse.
    const events = JSON.stringify(app.requireSession().db.all("SELECT data, changes FROM events WHERE entity_kind = 'form'"));
    expect(events).not.toMatch(/Ana|Prévenir|Avant lundi/);
  });

  it('une demande naît de la réponse, la personne en est le demandeur', async () => {
    const { app, project, dir } = await space();
    const form = await app.call('form.save', { projectId: null, definition: request });
    const book = fillWorkbookFile(await sent(app, form, dir, 'workbook'), join(dir, 'd.xlsx'), { '@nom': 'Ana Durand', [REQUEST_TITLE]: 'Un nouvel accueil', need: 'Recevoir le public', desired_date: '15/03/2027' });
    await rejected(app.call('form.readResponse', { projectId: project.id, filePath: book }), 'VALIDATION');
    const p = await app.call('form.readResponse', { projectId: null, filePath: book });
    const made = await app.call('form.acceptResponse', { formId: form.id, filePath: book, digest: p.digest, title: p.title, fields: p.fields });
    const { requests } = await app.call('portfolio.requests');
    expect(requests).toEqual([expect.objectContaining({ id: made.id, title: 'Un nouvel accueil', requester: 'Ana Durand', need: 'Recevoir le public', desiredDate: '2027-03-15', status: 'new' })]);
    const issue = await rejected(app.call('form.acceptResponse', { formId: form.id, filePath: book, digest: p.digest, title: 'Deux\nlignes', fields: {}, again: true }), 'VALIDATION');
    expect(issue.details).toEqual([expect.objectContaining({ path: 'title' })]);
    const bad = { formId: form.id, filePath: book, digest: p.digest, title: 'x', again: true as const };
    await rejected(app.call('form.acceptResponse', { ...bad, fields: { status: 'accepted' } }), 'VALIDATION');
    await rejected(app.call('form.acceptResponse', { ...bad, fields: { need: 'a'.repeat(20_000) } }), 'VALIDATION');
    expect((await app.call('portfolio.requests')).requests).toHaveLength(1);
  });

  it('une réponse hors de sa question est mise de côté et dite ; une clé inconnue ne remplit rien', async () => {
    const { app, dir } = await space();
    const form = await app.call('form.save', { projectId: null, definition: request });
    const page = readFileSync(await sent(app, form, dir, 'page'), 'utf8');
    const reply = join(dir, 'r.posreponse');
    writeFileSync(reply, pageResponse(page, 'Ana', { [REQUEST_TITLE]: 'Titre', need: 'Besoin', urgency: 'SECRET', desired_date: 'SECRET', status: 'accepted', 'SECRET <b>': 'x' }));
    const p = await app.call('form.readResponse', { projectId: null, filePath: reply });
    expect(p.fields).toEqual({ need: 'Besoin' });
    expect(p.setAside).toHaveLength(2);
    expect(p.unknown).toBe(2);
    expect(JSON.stringify(p.setAside)).not.toContain('SECRET');
  });

  it('la forme envoyée fait foi, même si l’équipe change le formulaire au même moment', async () => {
    const { app, project, dir } = await space();
    const { form, definition, title, type } = await itemForm(app, project.id);
    const text = itemSlots(type).text!;
    const blank = await sent(app, form, dir, 'workbook');
    // Ce qu'un collègue pas encore à jour écrit : une question de moins.
    const { [text]: _gone, ...places } = definition.places;
    const theirs = { ...definition, places, questionnaire: { ...definition.questionnaire, questions: definition.questionnaire.questions.filter((q) => q.field.key !== text) } };
    app.requireSession().db.run('UPDATE form_defs SET definition = ? WHERE id = ?', JSON.stringify(theirs), form.id);
    const book = fillWorkbookFile(blank, join(dir, 'r.xlsx'), { '@nom': 'Ana', [title]: 'Un', [text]: 'RÉPONSE IMPORTANTE' });
    const p = await app.call('form.readResponse', { projectId: project.id, filePath: book });
    expect(p).toMatchObject({ unknown: 0, setAside: [], unplaced: [] });
    expect(p.fields[text]).toContain('RÉPONSE IMPORTANTE');
  });

  it('fichier changé après la relecture, autre projet, formulaire supprimé, projet clos : rien n’est créé', async () => {
    const { app, project, dir } = await space();
    const { form, title } = await itemForm(app, project.id);
    const page = readFileSync(await sent(app, form, dir, 'page'), 'utf8');
    const reply = join(dir, 'r.posreponse');
    writeFileSync(reply, pageResponse(page, 'Ana', { [title]: 'Un' }));
    const p = await app.call('form.readResponse', { projectId: project.id, filePath: reply });
    const accept = { formId: form.id, filePath: reply, digest: p.digest, title: 'Un', fields: {} };
    const other = await app.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
    const before = counts(app);
    await rejected(app.call('form.readResponse', { projectId: other.id, filePath: reply }), 'VALIDATION');
    writeFileSync(reply, pageResponse(page, 'Ana', { [title]: 'Deux' }));
    await rejected(app.call('form.acceptResponse', accept), 'CONFLICT');
    writeFileSync(reply, pageResponse(page, 'Ana', { [title]: 'Un' }));
    // Une valeur que la fiche n'accepte pas est refusée comme à la saisie, et rien ne reste à moitié écrit.
    await rejected(app.call('form.acceptResponse', { ...accept, fields: { inventee: 1 } }), 'VALIDATION');
    expect(counts(app)).toEqual(before);
    const { rev } = (await app.call('form.list', { projectId: project.id }))[0]!;
    await app.call('form.remove', { id: form.id, rev });
    await rejected(app.call('form.acceptResponse', accept), 'NOT_FOUND');
    expect((await rejected(app.call('form.readResponse', { projectId: project.id, filePath: reply }), 'VALIDATION')).details).toMatchObject({ reason: 'form_removed', formId: form.id });
    await app.call('form.restore', { id: form.id });
    app.requireSession().db.run("UPDATE projects SET status = 'archived' WHERE id = ?", project.id);
    await expect(app.call('form.acceptResponse', accept)).rejects.toThrow();
    expect(app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM form_receipts')!.n).toBe(0);
  });
});

describe('sondage rempli sans Project OS', () => {
  it('par la page ou le classeur ; le même classeur ne compte pas deux fois ; jamais pour un sondage anonyme', async () => {
    const { app, project, dir } = await space();
    const open = async (mode: 'named' | 'anonymous') => {
      const d = await app.call('survey.create', { projectId: project.id, mode, questionnaire: fromTemplate('satisfaction') });
      return app.call('survey.open', { id: d.id, rev: d.rev });
    };
    const s = await open('named');
    const page = await app.call('survey.exportForm', { id: s.id, kind: 'page', targetPath: join(dir, 's') });
    expect(page.path.endsWith('.html')).toBe(true);
    const reply = join(dir, 's.posreponse');
    writeFileSync(reply, pageResponse(readFileSync(page.path, 'utf8'), 'Ana', { note: 4 }));
    expect(await app.call('survey.importResponse', { surveyId: s.id, filePath: reply })).toMatchObject({ respondentName: 'Ana', answers: { note: 4 } });
    const blank = await app.call('survey.exportForm', { id: s.id, kind: 'workbook', targetPath: join(dir, 's') });
    const book = fillWorkbookFile(blank.path, join(dir, 'b.xlsx'), { '@nom': 'Bo', note: 5, commentaire: 'Bien' });
    expect(await app.call('survey.importResponse', { surveyId: s.id, filePath: book })).toMatchObject({ respondentName: 'Bo', answers: { note: 5, commentaire: 'Bien' } });
    expect((await rejected(app.call('survey.importResponse', { surveyId: s.id, filePath: book, onDuplicate: 'keep' }), 'CONFLICT')).details).toMatchObject({ reason: 'already_imported' });
    const bad = fillWorkbookFile(blank.path, join(dir, 'c.xlsx'), { '@nom': 'Cléo', note: 99 });
    await rejected(app.call('survey.importResponse', { surveyId: s.id, filePath: bad }), 'VALIDATION');
    const a = await open('anonymous');
    for (const kind of ['page', 'workbook'] as const) await rejected(app.call('survey.exportForm', { id: a.id, kind, targetPath: join(dir, `a-${kind}`) }), 'VALIDATION');
    await rejected(app.call('survey.importResponse', { surveyId: a.id, filePath: book }), 'VALIDATION');
  });
});
