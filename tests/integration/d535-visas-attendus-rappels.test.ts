/** D-535, D-602 — « Rappels » : le chargeur de l'écran, sur trois vrais Espaces de travail d'une équipe, trouve le visa attendu de la personne. */
import { afterEach, expect, it, vi } from 'vitest';
import { sha256 } from '../../src/backend/util/hash';
import { equipe, idDe } from '../helpers/equipe-droits';
import { echanger, fermerPostes, type Poste } from '../helpers/postes';

const world = vi.hoisted(() => ({ call: (_method: string, _params?: unknown): Promise<unknown> => Promise.reject(new Error('non réglé')) }));
vi.mock('../../src/renderer/api/client', async () => ({ call: (method: string, params?: unknown) => world.call(method, params), onAppEvent: () => () => undefined, toApiError: (e: unknown) => e }));
// Chemin variable : ce module de l'écran se compile avec les types du navigateur, pas ici.
const loader = '../../src/renderer/features/reminders/data';
const { loadReminders } = (await import(loader)) as { loadReminders(): Promise<{ visas: unknown[]; skipped: object }> };

afterEach(fermerPostes);

it('chargeur : le visa attendu de la personne de cet ordinateur, et de personne d’autre, jusqu’à ce qu’il soit donné', async () => {
  const { a, b, c, liste, projet } = await equipe({ documents: 'edit' });
  const doc = await a.app.call('items.create', { projectId: projet, typeKey: 'document', title: 'Note de cadrage' });
  const versionId = idDe(a);
  a.s.tx(() => a.s.db.run("INSERT INTO document_versions (id, document_id, version, source, file_name, relative_path, size, sha256, created_at, created_by, project_id) VALUES (?, ?, 1, 'imported', 'v1-n.docx', 'files/documents/' || ? || '/versions/v1-n.docx', 1, ?, '2026-01-01T00:00:00.000Z', 'Ana', ?)", versionId, doc.id, doc.id, sha256('x'), projet));
  await a.app.call('projects.create', { name: 'Projet non partagé', methodKey: 'builtin.simple' });
  echanger(liste);
  await a.app.call('docReview.open', { documentId: doc.id, versionId, version: 1, reviewers: ['cleo', 'Bao'].map((name) => ({ accountId: null, name })), dueOn: '2099-05-10', inTurn: true });
  echanger(liste);
  const calls: string[] = [];
  const load = (p: Poste, broken = '') => {
    calls.length = 0;
    world.call = async (method, params) => {
      calls.push(method);
      if (method === broken) throw new Error('panne');
      return p.app.call(method as never, params as never);
    };
    return loadReminders();
  };
  const mine = { projectId: projet, projectName: 'Site public', projectCode: 'SITE', itemId: doc.id, ref: doc.ref, title: 'Note de cadrage', version: 1, dueOn: '2099-05-10' };
  // L'un après l'autre : Cleo d'abord. Ana, responsable, peut inscrire un visa reçu, mais aucun n'est attendu d'elle.
  expect((await load(c)).visas).toEqual([mine]);
  expect((await load(b)).visas).toEqual([]);
  expect((await load(a)).visas).toEqual([]);
  expect(calls.filter((m) => m === 'docReview.pending'), 'projet partagé seulement').toHaveLength(1);
  // Une lecture en échec est dite, et ne retire rien d'autre.
  expect(await load(c, 'docReview.pending')).toMatchObject({ visas: [], skipped: { failed: 0, visas: 1 } });
  const { circuits } = await c.app.call('docReview.list', { documentId: doc.id });
  await c.app.call('docReview.giveVisa', { reviewerId: circuits[0]!.reviewers[0]!.id, verdict: 'favorable' });
  echanger(liste);
  expect((await load(c)).visas).toEqual([]);
  expect((await load(b)).visas).toEqual([mine]);
}, 90_000);
