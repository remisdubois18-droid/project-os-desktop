/**
 * BAO-21, étape 3 (UC-27, UC-37) : circuit de visa d'un document sur l'API réelle, poste seul (R2-4). Méthode d'essai
 * `test.documents` : type `note` (trait `document`, workflow Brouillon → À valider → Validée) et type `action` (sans le trait).
 *
 * Preuves : aucun relecteur « avec compte » ; tout visa est un visa reçu inscrit sous le profil du poste, avec sa source ;
 * chaque geste est une ligne d'historique `document_review` ; **aucune transition** (balayage du module : un seul point écrit
 * un visa). (Les essais à plusieurs comptes — garde par compte, changement de visa, règle des fuites — ont été retirés avec
 * le mode équipe, D-313.)
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const q = <T>(x: BackendApp, sql: string, ...args: unknown[]) => x.requireSession().db.all<T>(sql, ...args);
const reviewEvents = (x: BackendApp) =>
  q<{ entity_id: string; action: string; actor_id: string; actor_name: string; data: string; project_id: string }>(
    x,
    `SELECT entity_id, action, actor_id, actor_name, data, project_id FROM events WHERE entity_kind = 'document_review' ORDER BY seq`,
  ).map((e) => ({ ...e, data: JSON.parse(e.data) as Record<string, unknown> }));
const failure = async (p: Promise<unknown>): Promise<{ code: string; message: string }> => {
  try {
    await p;
  } catch (e) {
    return e as { code: string; message: string };
  }
  throw new Error('L’appel aurait dû être refusé.');
};

async function base() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  const project = await app.call('projects.create', { name: 'Alpha', code: 'ALP', methodKey: NOTE_METHOD_KEY });
  const doc = await app.call('documents.importFile', { projectId: project.id, typeKey: 'note', sourcePath: writeDocx(join(env.root, 'Cahier.docx')), title: 'Cahier des charges' });
  const other = await app.call('documents.importFile', { projectId: project.id, typeKey: 'note', sourcePath: writeDocx(join(env.root, 'Annexe.docx')), title: 'Annexe technique' });
  const action = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Relire le cahier' });
  const v1 = doc.versions[0]!;
  return { app, project, doc, other, action, v1 };
}

describe('aucune validation à la place d’une personne', () => {
  it('balayage du module : aucun appel d’écriture d’élément, de transition ni d’un autre service ; un seul point écrit un visa', () => {
    const dir = join(__dirname, '../../src/backend/modules/docreviews');
    const files = readdirSync(dir).filter((f) => f.endsWith('.ts'));
    expect(files.sort()).toEqual(['access.ts', 'index.ts', 'migrations.ts', 'service.ts']);
    const code = files.map((f) => readFileSync(join(dir, f), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')).join('\n');
    // Aucune transition, aucune écriture d'élément, aucun appel d'API d'écriture d'un autre module.
    for (const forbidden of ['transition', 'items.update', 'items.create', '.items.update', 'setState', 'UPDATE items', 'INSERT INTO items', 'document_details', 'document_versions']) expect(code).not.toContain(forbidden);
    const calls = [...code.matchAll(/app\.call\(\s*'([^']+)'/g)].map((m) => m[1]);
    expect(calls).toEqual(['documents.get']);
    // Les seules tables écrites sont celles du circuit.
    const written = [...code.matchAll(/\b(?:INSERT INTO|UPDATE|DELETE FROM)\s+([a-z_]+)/g)].map((m) => m[1]);
    expect(new Set(written)).toEqual(new Set(['doc_review_circuits', 'doc_review_reviewers']));
    // Un visa (`verdict = ?`) n'est écrit qu'à un seul endroit, appelé par les trois gestes d'une personne et par eux seuls.
    expect(code.match(/SET verdict = \?/g)).toHaveLength(1);
    expect([...code.matchAll(/this\.write\(/g)]).toHaveLength(3);
    const noyau = readFileSync(join(__dirname, '../../src/core/doc-reviews/index.ts'), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    expect(noyau).not.toMatch(/^import .*(backend|renderer)/m);
  });
});

describe('poste seul (R2-4)', () => {
  it('aucun compte : tout relecteur est sans compte, tout visa est un visa reçu inscrit sous le profil du poste, avec sa source', async () => {
    const w = await base();
    const profile = await w.app.call('profile.get');
    const reviewers = [{ accountId: null, name: 'Lucie' }, { accountId: null, name: profile.name }];
    // Un relecteur « avec compte » n'existe pas hors équipe.
    expect(await failure(w.app.call('docReview.open', { documentId: w.doc.item.id, versionId: w.v1.id, version: 1, reviewers: [{ accountId: profile.id, name: profile.name }] }))).toMatchObject({ code: 'VALIDATION' });
    const list = await w.app.call('docReview.open', { documentId: w.doc.item.id, versionId: w.v1.id, version: 1, reviewers });
    expect(list.team).toBe(false);
    const circuit = list.circuits[0]!;
    expect(circuit.openedByName).toBe(profile.name);
    expect(circuit.reviewers.map((r) => [r.name, r.accountId, r.canGive, r.canInscribe])).toEqual([['Lucie', null, false, true], [profile.name, null, false, true]]);
    // Même le relecteur qui porte le nom du profil ne « pose » pas : le logiciel ne peut pas prouver qui est devant le poste.
    for (const r of circuit.reviewers) expect(await failure(w.app.call('docReview.giveVisa', { reviewerId: r.id, verdict: 'favorable' }))).toMatchObject({ code: 'FORBIDDEN' });
    expect(await failure(w.app.call('docReview.inscribeVisa', { reviewerId: circuit.reviewers[0]!.id, verdict: 'favorable' } as never))).toMatchObject({ code: 'VALIDATION' });
    const done = await w.app.call('docReview.inscribeVisa', { reviewerId: circuit.reviewers[0]!.id, verdict: 'favorable_with_reserves', reason: 'Dater l’annexe', source: 'papier signé le 2 mars' });
    expect(done.circuits[0]!.reviewers[0]).toMatchObject({ verdict: 'favorable_with_reserves', inscribed: true, source: 'papier signé le 2 mars', givenByName: profile.name, canChange: true });
    const events = reviewEvents(w.app);
    expect(events.map((e) => [e.action, e.actor_id])).toEqual([['docReview.opened', profile.id], ['docReview.visaInscribed', profile.id]]);
    expect(events[1]!.data).toMatchObject({ inscribed: true, source: 'papier signé le 2 mars', reviewer: { accountId: null, name: 'Lucie' } });
    expect((await w.app.call('items.get', { id: w.doc.item.id })).state).toBe('brouillon');
  });
});
