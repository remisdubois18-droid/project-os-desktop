/**
 * SONDAGES, tranche 4 — réponse par fichier (résultats attendus 17 et 18 de la fiche) : questionnaire exporté par l'organisateur,
 * réponse écrite par la personne **dans son propre espace**, import avec refus du second import du même fichier ; sondage
 * anonyme : export du questionnaire et import d'une réponse refusés.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { PosError } from '../../src/core/contracts/errors';
import { fromTemplate } from '../../src/core/surveys';
import { testEnv, type TestEnv } from '../helpers/backend';
import { sync, world, type World } from '../fixtures/sondages/monde';

let env: TestEnv | undefined;
let w: World | undefined;
afterEach(async () => {
  env?.cleanup();
  env = undefined;
  await w?.close();
  w = undefined;
});

const Q = fromTemplate('satisfaction');
const ANSWERS = { note: 4, duree: true, commentaire: 'Bien menée' };

async function rejected(p: Promise<unknown>, code: string): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    expect((e as PosError).code, (e as Error).message).toBe(code);
    return e as PosError;
  }
  throw new Error(`Refus ${code} attendu`);
}

/** Deux espaces individuels sur deux « postes » : l'organisateur, et la personne qui répond. */
async function twoSpaces() {
  env = testEnv();
  const organizer = env.makeApp({ settingsDir: join(env.root, 'reglages-org'), defaultUserName: 'Organisatrice', secrets: new MemorySecretStore() });
  await organizer.call('workspace.create', { directory: join(env.workspacesDir, 'org'), name: 'Espace de l’organisatrice' });
  const project = await organizer.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const respondent = env.makeApp({ settingsDir: join(env.root, 'reglages-rep'), defaultUserName: 'Répondant', secrets: new MemorySecretStore() });
  await respondent.call('workspace.create', { directory: join(env.workspacesDir, 'rep'), name: 'Espace du répondant' });
  const dir = join(env.root, 'echange');
  mkdirSync(dir, { recursive: true });
  return { organizer, respondent, project, dir };
}

async function opened(app: BackendApp, projectId: string, mode: 'named' | 'anonymous') {
  const d = await app.call('survey.create', { projectId, mode, questionnaire: Q });
  return app.call('survey.open', { id: d.id, rev: d.rev, station: d.station });
}

const fingerprint = (app: BackendApp) => {
  const db = app.requireSession().db;
  return JSON.stringify(db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").map((t) => [t.name, db.all(`SELECT * FROM "${t.name}" ORDER BY rowid`)]));
};

describe('SONDAGES — réponse par fichier (nominatif)', () => {
  it('questionnaire exporté, réponse écrite dans un autre espace, importée ; second import du même fichier refusé', async () => {
    const { organizer, respondent, project, dir } = await twoSpaces();
    const s = await opened(organizer, project.id, 'named');
    // 1. L'organisatrice exporte le questionnaire : aucun identifiant interne dans le fichier.
    const form = await organizer.call('survey.exportForm', { id: s.id, targetPath: join(dir, 'questionnaire') });
    expect(form.path.endsWith('questionnaire.possondage')).toBe(true);
    const formText = readFileSync(form.path, 'utf8');
    expect(formText).not.toContain(s.id);
    expect(formText).not.toContain(project.id);
    expect(formText).not.toContain('Organisatrice');
    // 2. La personne lit le questionnaire dans SON espace et écrit son fichier de réponse : rien n'est gardé chez elle.
    const before = fingerprint(respondent);
    const read = await respondent.call('survey.readForm', { filePath: form.path });
    expect(read.questionnaire.title).toBe(Q.title);
    await rejected(respondent.call('survey.writeResponseFile', { form: read, respondentName: 'Ana Dupont', answers: { duree: true }, targetPath: join(dir, 'vide') }), 'VALIDATION');
    expect(existsSync(join(dir, 'vide.posreponse'))).toBe(false);
    const written = await respondent.call('survey.writeResponseFile', { form: read, respondentName: 'Ana Dupont', answers: ANSWERS, targetPath: join(dir, 'reponse-ana') });
    expect(written.path.endsWith('reponse-ana.posreponse')).toBe(true);
    expect(fingerprint(respondent)).toBe(before);
    // Jamais dans le dossier de l'espace.
    await rejected(respondent.call('survey.writeResponseFile', { form: read, respondentName: 'Ana Dupont', answers: ANSWERS, targetPath: join(env!.workspacesDir, 'rep', 'reponse') }), 'VALIDATION');
    // 3. L'organisatrice importe la réponse.
    const imported = await organizer.call('survey.importResponse', { surveyId: s.id, filePath: written.path });
    expect(imported).toMatchObject({ respondentName: 'Ana Dupont', answers: ANSWERS });
    expect((await organizer.call('survey.get', { id: s.id })).responses).toBe(1);
    // 4. Le même fichier une seconde fois : refusé, rien n'est écrit.
    const again = await rejected(organizer.call('survey.importResponse', { surveyId: s.id, filePath: written.path }), 'CONFLICT');
    expect(again.details).toMatchObject({ reason: 'already_imported' });
    await rejected(organizer.call('survey.importResponse', { surveyId: s.id, filePath: written.path, onDuplicate: 'keep' }), 'CONFLICT');
    expect((await organizer.call('survey.get', { id: s.id })).responses).toBe(1);
    // 5. Un second fichier de la même personne : le doublon de nom est demandé à l'organisatrice, jamais tranché en silence.
    const second = await respondent.call('survey.writeResponseFile', { form: read, respondentName: 'Ana Dupont', answers: { note: 1 }, targetPath: join(dir, 'reponse-ana-2') });
    const dup = await rejected(organizer.call('survey.importResponse', { surveyId: s.id, filePath: second.path }), 'CONFLICT');
    expect(dup.details).toMatchObject({ reason: 'duplicate_respondent' });
    await organizer.call('survey.importResponse', { surveyId: s.id, filePath: second.path, onDuplicate: 'replace' });
    expect((await organizer.call('survey.responses', { surveyId: s.id })).map((r) => [r.respondentName, r.answers])).toEqual([['Ana Dupont', { note: 1 }]]);
  });

  it('fichier d’un autre sondage, fichier illisible, sondage clos : refusés, rien n’est écrit', async () => {
    const { organizer, respondent, project, dir } = await twoSpaces();
    const a = await opened(organizer, project.id, 'named');
    const b = await opened(organizer, project.id, 'named');
    const formA = await organizer.call('survey.exportForm', { id: a.id, targetPath: join(dir, 'a') });
    const reply = await respondent.call('survey.writeResponseFile', { form: await respondent.call('survey.readForm', { filePath: formA.path }), respondentName: 'Ana', answers: ANSWERS, targetPath: join(dir, 'ra') });
    const other = await rejected(organizer.call('survey.importResponse', { surveyId: b.id, filePath: reply.path }), 'VALIDATION');
    expect(other.message).toContain('autre sondage');
    const junk = join(dir, 'faux.posreponse');
    writeFileSync(junk, '{"format":"project-os/sondage-reponse","version":1,"secret":"VALEUR-LUE"}');
    const bad = await rejected(organizer.call('survey.importResponse', { surveyId: a.id, filePath: junk }), 'VALIDATION');
    expect(JSON.stringify(bad.message) + JSON.stringify(bad.details ?? null)).not.toContain('VALEUR-LUE');
    await rejected(organizer.call('survey.readForm', { filePath: junk }), 'VALIDATION');
    await rejected(organizer.call('survey.readForm', { filePath: join(dir, 'absent.possondage') }), 'NOT_FOUND');
    // Réponse falsifiée après coup (note hors bornes) : refusée par le contrôle des réponses du sondage.
    const forged = join(dir, 'forge.posreponse');
    writeFileSync(forged, readFileSync(reply.path, 'utf8').replace('"note": 4', '"note": 99'));
    await rejected(organizer.call('survey.importResponse', { surveyId: a.id, filePath: forged }), 'VALIDATION');
    const closed = await organizer.call('survey.close', { id: a.id, rev: a.rev });
    await rejected(organizer.call('survey.importResponse', { surveyId: a.id, filePath: reply.path }), 'VALIDATION');
    await rejected(organizer.call('survey.exportForm', { id: a.id, targetPath: join(dir, 'clos') }), 'VALIDATION');
    expect(closed.responses).toBe(0);
    expect(Number(organizer.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM survey_responses')!.n)).toBe(0);
  });

  it('la clé du formulaire ne change pas à la réouverture : un fichier de réponse reçu tard reste importable', async () => {
    const { organizer, respondent, project, dir } = await twoSpaces();
    const s = await opened(organizer, project.id, 'named');
    const form = await organizer.call('survey.exportForm', { id: s.id, targetPath: join(dir, 'q') });
    const reply = await respondent.call('survey.writeResponseFile', { form: await respondent.call('survey.readForm', { filePath: form.path }), respondentName: 'Bo', answers: ANSWERS, targetPath: join(dir, 'rb') });
    const closed = await organizer.call('survey.close', { id: s.id, rev: s.rev });
    await organizer.call('survey.open', { id: s.id, rev: closed.rev });
    expect((await organizer.call('survey.importResponse', { surveyId: s.id, filePath: reply.path })).respondentName).toBe('Bo');
  });
});

describe('SONDAGES — sondage anonyme : aucune réponse par fichier (résultat attendu 18)', () => {
  it('exporter le questionnaire et importer une réponse sont refusés', async () => {
    const { organizer, respondent, project, dir } = await twoSpaces();
    const named = await opened(organizer, project.id, 'named');
    const anonymous = await opened(organizer, project.id, 'anonymous');
    const e = await rejected(organizer.call('survey.exportForm', { id: anonymous.id, targetPath: join(dir, 'anonyme') }), 'VALIDATION');
    expect(e.message).toContain('anonyme');
    expect(existsSync(join(dir, 'anonyme.possondage'))).toBe(false);
    const form = await organizer.call('survey.exportForm', { id: named.id, targetPath: join(dir, 'q') });
    const reply = await respondent.call('survey.writeResponseFile', { form: await respondent.call('survey.readForm', { filePath: form.path }), respondentName: 'Ana', answers: ANSWERS, targetPath: join(dir, 'r') });
    const before = fingerprint(organizer);
    const i = await rejected(organizer.call('survey.importResponse', { surveyId: anonymous.id, filePath: reply.path }), 'VALIDATION');
    expect(i.message).toContain('anonyme');
    expect(fingerprint(organizer)).toBe(before);
    expect((await organizer.call('survey.get', { id: anonymous.id })).responses).toBe(0);
  });
});

describe('SONDAGES — réponse importée, en équipe', () => {
  it('l’import se journalise sous `survey.answer` : les autres postes reçoivent la réponse sans relire aucun fichier', async () => {
    w = await world();
    const project = await w.a.call('projects.create', { name: 'Projet partagé', methodKey: 'builtin.simple' });
    await w.a.call('access.shareProject', { projectId: project.id, accountId: w.nina.id, level: 'write' });
    const d = await w.a.call('survey.create', { projectId: project.id, mode: 'named', questionnaire: Q });
    const s = await w.a.call('survey.open', { id: d.id, rev: d.rev });
    const dir = join(w.env.root, 'echange');
    mkdirSync(dir, { recursive: true });
    const form = await w.a.call('survey.exportForm', { id: s.id, targetPath: join(dir, 'q') });
    const reply = await w.a.call('survey.writeResponseFile', { form: await w.a.call('survey.readForm', { filePath: form.path }), respondentName: 'Ana', answers: ANSWERS, targetPath: join(dir, 'r') });
    await w.a.call('survey.importResponse', { surveyId: s.id, filePath: reply.path });
    const ops = w.a.requireSession().db.all<{ method: string; params: string; state: string }>(`SELECT method, params, state FROM sync_ops WHERE method LIKE 'survey.%' ORDER BY rowid`);
    expect(ops.map((o) => o.method)).toEqual(['survey.create', 'survey.open', 'survey.answer']);
    // L'opération journalisée ne porte aucun chemin du poste.
    expect(ops[2]!.params).not.toContain(dir);
    expect(JSON.stringify(ops)).not.toContain('importResponse');
    await sync(w.a);
    await sync(w.n);
    const rows = (x: BackendApp) => JSON.stringify(x.requireSession().db.all(`SELECT * FROM survey_responses ORDER BY id`));
    expect(rows(w.n)).toBe(rows(w.a));
    expect(rows(w.p)).toBe(rows(w.a));
    // Sur l'autre poste aussi, le même fichier est refusé.
    await rejected(w.n.call('survey.importResponse', { surveyId: s.id, filePath: reply.path }), 'CONFLICT');
  });
});
