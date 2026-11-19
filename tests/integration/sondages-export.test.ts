/**
 * SONDAGES, tranche 3 — export CSV et ODS (résultat attendu 11 de la fiche). Écrivains communs (`toCsv`, `odsTablePackage`),
 * destination par `export-target.ts`. Nominatif : réponses (une ligne par réponse) ou synthèse. Anonyme : synthèse et
 * commentaires seuls, jamais une ligne par personne ; refusé sous le seuil ou avant la clôture.
 */
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { ZipReader } from '../../src/backend/util/zip';
import { CSV_BOM } from '../../src/core/domain/csv';
import type { FieldValue } from '../../src/core/contracts/entities';
import { PosError } from '../../src/core/contracts/errors';
import { commentsTable, fromTemplate, responsesTable, summarize, summaryTable, answersByQuestion } from '../../src/core/surveys';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const Q = fromTemplate('satisfaction');
const out = () => {
  const dir = join(env.root, 'sorties');
  mkdirSync(dir, { recursive: true });
  return dir;
};

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  const project = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  return { app, project };
}
async function opened(app: BackendApp, projectId: string, mode: 'named' | 'anonymous') {
  const d = await app.call('survey.create', { projectId, mode, questionnaire: Q });
  return app.call('survey.open', { id: d.id, rev: d.rev, station: d.station });
}
async function rejected(p: Promise<unknown>, code: string): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    expect((e as PosError).code, (e as Error).message).toBe(code);
    return e as PosError;
  }
  throw new Error(`Refus ${code} attendu`);
}
const csvRows = (path: string): string[][] => {
  const text = readFileSync(path, 'utf8');
  expect(text.startsWith(CSV_BOM)).toBe(true);
  return text.slice(CSV_BOM.length).trimEnd().split('\r\n').map((l) => l.split(';'));
};

describe('SONDAGES — tables d’export (noyau)', () => {
  const questions = Q.questions;
  const responses: { respondentName: string; answers: Record<string, FieldValue> }[] = [
    { respondentName: 'Ana', answers: { note: 5, duree: true, commentaire: 'Clair' } },
    { respondentName: 'Bo', answers: { note: 3, duree: false } },
  ];
  const summary = summarize(questions, answersByQuestion(questions, responses.map((r) => r.answers)), 2);

  it('synthèse : une ligne par option ou par indicateur', () => {
    const t = summaryTable(summary);
    expect(t.header).toEqual(['Question', 'Indicateur', 'Valeur', 'Part']);
    expect(t.rows[0]).toEqual(['Ensemble du sondage', 'Réponses reçues', '2', '']);
    expect(t.rows).toContainEqual([questions[0]!.field.label, 'Moyenne', '4', '']);
    expect(t.rows).toContainEqual([questions[0]!.field.label, 'Valeur 5', '1', '50 %']);
    expect(t.rows).toContainEqual([questions[1]!.field.label, 'Oui', '1', '50 %']);
    // Les textes ne sont pas dans la synthèse : seulement leur nombre.
    expect(JSON.stringify(t)).not.toContain('Clair');
  });

  it('commentaires seuls, dans l’ordre de la source de mélange ; réponses : une ligne par réponse, pseudonymes au choix', () => {
    const many = summarize(questions, { commentaire: ['a', 'b', 'c'] }, 3);
    expect(commentsTable(many, (l) => [...l].reverse()).rows.map((r) => r[1])).toEqual(['c', 'b', 'a']);
    expect(responsesTable(questions, responses).rows).toEqual([['Ana', '5', 'Oui', 'Clair'], ['Bo', '3', 'Non', '']]);
    expect(responsesTable(questions, responses, { pseudonyms: true }).rows.map((r) => r[0])).toEqual(['Personne 1', 'Personne 2']);
  });

  it('synthèse sous le seuil : la seule phrase, aucun chiffre', () => {
    const t = summaryTable({ status: 'insufficient', responses: null, message: 'Pas assez.', questions: [] });
    expect(t.rows).toEqual([['Pas assez.', '', '', '']]);
  });
});

describe('SONDAGES — export nominatif', () => {
  it('réponses en CSV (une ligne par réponse) et en ODS ; synthèse en CSV ; pseudonymes', async () => {
    const { app, project } = await setup();
    const s = await opened(app, project.id, 'named');
    await app.call('survey.answer', { surveyId: s.id, respondentName: 'Ana Dupont', answers: { note: 5, duree: true, commentaire: '=SOMME(A1)' } });
    await app.call('survey.answer', { surveyId: s.id, respondentName: 'Bo', answers: { note: 3 } });
    const dir = out();
    const r = await app.call('survey.exportResponses', { surveyId: s.id, format: 'csv', targetPath: join(dir, 'reponses.csv') });
    expect(r).toMatchObject({ format: 'csv', rows: 2, replaced: false });
    const rows = csvRows(r.path);
    expect(rows[0]).toEqual(['Répondant', ...Q.questions.map((q) => q.field.label)]);
    expect(rows.slice(1).map((x) => x[0])).toEqual(['Ana Dupont', 'Bo']);
    // Une cellule qui commence par « = » n'est jamais une formule (écrivain CSV commun).
    expect(rows[1]![3]).toBe("'=SOMME(A1)");
    const p = await app.call('survey.exportResponses', { surveyId: s.id, format: 'csv', pseudonyms: true, targetPath: join(dir, 'pseudonymes.csv') });
    expect(readFileSync(p.path, 'utf8')).not.toContain('Ana Dupont');
    expect(csvRows(p.path).slice(1).map((x) => x[0])).toEqual(['Personne 1', 'Personne 2']);
    // ODS : un classeur ODF lisible, `mimetype` en tête.
    const ods = await app.call('survey.exportResponses', { surveyId: s.id, format: 'ods', targetPath: join(dir, 'reponses') });
    expect(ods.path.endsWith('reponses.ods')).toBe(true);
    const zip = ZipReader.open(ods.path);
    try {
      const names = zip.entries.map((e) => e.name);
      expect(names[0]).toBe('mimetype');
      const part = (name: string) => zip.read(zip.entries.find((e) => e.name === name)!).toString('utf8');
      expect(part('mimetype')).toBe('application/vnd.oasis.opendocument.spreadsheet');
      expect(part('content.xml')).toContain('Ana Dupont');
    } finally {
      zip.close();
    }
    const sum = await app.call('survey.exportResults', { id: s.id, content: 'summary', format: 'csv', targetPath: join(dir, 'synthese.csv') });
    expect(csvRows(sum.path)[1]).toEqual(['Ensemble du sondage', 'Réponses reçues', '2', '']);
    expect(readFileSync(sum.path, 'utf8')).not.toContain('Ana Dupont');
  });

  it('jamais dans le dossier de l’espace ; un fichier existant n’est remplacé que si c’est confirmé', async () => {
    const { app, project } = await setup();
    const s = await opened(app, project.id, 'named');
    await app.call('survey.answer', { surveyId: s.id, respondentName: 'Ana', answers: { note: 5 } });
    await rejected(app.call('survey.exportResults', { id: s.id, content: 'summary', format: 'csv', targetPath: join(env.workspacesDir, 'ws', 'synthese.csv') }), 'VALIDATION');
    const path = join(out(), 'synthese.csv');
    await app.call('survey.exportResults', { id: s.id, content: 'summary', format: 'csv', targetPath: path });
    await rejected(app.call('survey.exportResults', { id: s.id, content: 'summary', format: 'csv', targetPath: path }), 'CONFLICT');
    expect((await app.call('survey.exportResults', { id: s.id, content: 'summary', format: 'csv', targetPath: path, overwrite: true })).replaced).toBe(true);
  });
});

describe('SONDAGES — export anonyme', () => {
  it('refusé avant la clôture et sous le seuil ; jamais une ligne par personne', async () => {
    const { app, project } = await setup();
    const s = await opened(app, project.id, 'anonymous');
    for (let i = 0; i < 4; i++) await app.call('survey.castBallot', { id: s.id, answers: { note: 4, commentaire: `Texte ${i}` } });
    const dir = out();
    const before = await rejected(app.call('survey.exportResults', { id: s.id, content: 'summary', format: 'csv', targetPath: join(dir, 'avant.csv') }), 'VALIDATION');
    expect(before.message).toContain('après sa clôture');
    await rejected(app.call('survey.exportResults', { id: s.id, content: 'comments', format: 'csv', targetPath: join(dir, 'avant-c.csv') }), 'VALIDATION');
    await rejected(app.call('survey.exportResponses', { surveyId: s.id, format: 'csv', targetPath: join(dir, 'lignes.csv') }), 'VALIDATION');
    await app.call('survey.close', { id: s.id, rev: s.rev });
    const under = await rejected(app.call('survey.exportResults', { id: s.id, content: 'summary', format: 'csv', targetPath: join(dir, 'sous.csv') }), 'VALIDATION');
    expect(under.message).toContain('pas assez de réponses');
    await rejected(app.call('survey.exportResults', { id: s.id, content: 'comments', format: 'ods', targetPath: join(dir, 'sous-c.ods') }), 'VALIDATION');
    await rejected(app.call('survey.exportResponses', { surveyId: s.id, format: 'csv', targetPath: join(dir, 'lignes.csv') }), 'VALIDATION');
    for (const f of ['avant.csv', 'avant-c.csv', 'lignes.csv', 'sous.csv', 'sous-c.ods']) expect(existsSync(join(dir, f)), f).toBe(false);
  });

  it('clos au-dessus du seuil : synthèse, et commentaires seuls (une ligne par texte, sans autre colonne que la question)', async () => {
    const { app, project } = await setup();
    const s = await opened(app, project.id, 'anonymous');
    const texts = ['alpha', 'bravo', 'charlie', 'delta', 'echo', 'foxtrot'];
    for (const [i, t] of texts.entries()) await app.call('survey.castBallot', { id: s.id, answers: { note: 1 + (i % 5), duree: true, commentaire: t } });
    await app.call('survey.close', { id: s.id, rev: s.rev });
    const dir = out();
    const sum = csvRows((await app.call('survey.exportResults', { id: s.id, content: 'summary', format: 'csv', targetPath: join(dir, 's.csv') })).path);
    expect(sum[1]).toEqual(['Ensemble du sondage', 'Réponses reçues', '6', '']);
    expect(JSON.stringify(sum)).not.toContain('alpha');
    const com = csvRows((await app.call('survey.exportResults', { id: s.id, content: 'comments', format: 'csv', targetPath: join(dir, 'c.csv') })).path);
    expect(com[0]).toEqual(['Question', 'Commentaire']);
    expect(com.slice(1).map((r) => r[1]).sort()).toEqual([...texts].sort());
    expect(com.slice(1).every((r) => r.length === 2)).toBe(true);
    // L'ordre des commentaires est tiré à chaque export : sur plusieurs exports, il n'est pas toujours le même.
    const orders = new Set<string>();
    for (let i = 0; i < 8; i++) {
      const r = await app.call('survey.exportResults', { id: s.id, content: 'comments', format: 'csv', targetPath: join(dir, 'c.csv'), overwrite: true });
      orders.add(csvRows(r.path).slice(1).map((x) => x[1]).join(','));
    }
    expect(orders.size).toBeGreaterThan(1);
  });
});
