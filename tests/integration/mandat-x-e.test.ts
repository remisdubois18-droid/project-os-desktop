/**
 * Mandat D-288, tranche x-e — par l'API réelle (base temporaire, horloge fixée) :
 * - x-e-run (EXT-E3) : « Créer ce livrable » du dossier d'exploitation sur Services 2.3.0, généré avec la réserve suivie et l'action qui
 *   la lève (responsable, échéance) ; l'accusé du support est inscrit comme visa reçu daté (D-301) sur la version remise ; une date
 *   dans le futur est refusée sans rien écrire ;
 * - x-e-rex (EXT-E4) : les enseignements (bilan, REX) des projets clos de la même méthode, lus par la règle de l'assistant
 *   (`readClosedLessons`) ; en espace d'équipe, un compte qui ne lit pas un projet clos ne le voit pas, sans refus inscrit.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { services_2_3_0 } from '../../src/core/methods/library/services-2.3.0';
import { createDeliverable } from '../../src/renderer/features/documents/create-deliverable-steps';
import type { StepCall } from '../../src/renderer/features/documents/example-model-steps';
import { readClosedLessons, type LessonReads } from '../../src/renderer/features/projects/closed-lessons';
import { p, writeDocx } from '../fixtures/documents/docx-builder';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
const clock = { at: Date.UTC(2026, 11, 15, 9) };
const stepCall = ((m: string, params: unknown) => app.call(m as never, params as never)) as StepCall;
const text = async (documentId: string) => (await app.call('documents.previewFile', { documentId })).paragraphs.join('\n');
type Refus = { code: string; message: string };
const refus = (x: Promise<unknown>): Promise<Refus> => x.then(() => { throw new Error('appel accepté'); }, (e: Refus) => e);

beforeEach(async () => {
  env = testEnv();
  clock.at = Date.UTC(2026, 11, 15, 9);
  app = env.makeApp({ clock: () => new Date(clock.at) });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace fictif' });
});
afterEach(() => env.cleanup());

describe('x-e-run — dossier d’exploitation remis au support, accusé inscrit comme visa reçu daté', () => {
  it('dossier généré (réserve, action avec responsable et échéance, « à rédiger ») ; accusé daté inscrit ; date future refusée', async () => {
    await app.call('methods.importDefinition', { definition: services_2_3_0 });
    const projectId = (await app.call('projects.create', { name: 'Messagerie fictive', code: 'SVC', methodKey: services_2_3_0.key, methodVersion: services_2_3_0.version, fields: { service: 'Messagerie des agents' } })).id;
    const rs = await app.call('items.create', { projectId, typeKey: 'reserve', title: 'Sauvegarde non vérifiée' });
    const a = await app.call('items.create', { projectId, typeKey: 'action', title: 'Lever la réserve : Sauvegarde non vérifiée', fields: { responsable: 'Marie Martin', echeance: '2026-12-18' } });
    await app.call('links.create', { projectId, fromId: a.id, toId: rs.id, kind: 'relates' });

    const r = await createDeliverable(stepCall, { libraryKey: 'generique.dossier_exploitation', def: services_2_3_0, docTypeKey: 'document', writeRefusal: null });
    expect(r).toMatchObject({ ok: true });
    if (!r.ok) return;
    const g = await app.call('documents.generate', { projectId, templateId: r.templateId, title: 'Dossier d’exploitation' });
    const v1 = await text(g.document.item.id);
    expect(v1).toContain('Dossier d’exploitation — Messagerie fictive');
    expect(v1).toContain('Messagerie des agents');
    expect(v1).toMatch(/RS-1[\s\S]*Sauvegarde non vérifiée[\s\S]*Ouverte/);
    // Relance 1 : sur la ligne de la réserve, l'action reliée, son responsable et son échéance.
    expect(v1).toMatch(/RS-1[\s\S]*Sauvegarde non vérifiée[\s\S]*Ouverte[\s\S]*Lever la réserve : Sauvegarde non vérifiée[\s\S]*Marie Martin[\s\S]*18\/12\/2026/);
    expect(v1).toContain('À rédiger — contacts');

    // Remise au support : circuit sur la version remise, puis l'accusé, reçu le 17/12 et inscrit le 19/12.
    const doc = await app.call('documents.get', { documentId: g.document.item.id });
    const version = doc.versions.at(-1)!;
    const list = await app.call('docReview.open', { documentId: doc.item.id, versionId: version.id, version: version.version, reviewers: [{ accountId: null, name: 'Support applicatif' }] });
    const reviewerId = list.circuits[0]!.reviewers[0]!.id;
    clock.at = Date.UTC(2026, 11, 19, 9);
    const rows = () => app.requireSession().db.all('SELECT verdict, received_on, source FROM doc_review_reviewers ORDER BY id');
    const before = rows();
    const futur = await refus(app.call('docReview.inscribeVisa', { reviewerId, verdict: 'favorable', source: 'courriel du support', receivedOn: '2026-12-20' }));
    expect(futur.message).toContain('dans le futur');
    expect(rows()).toEqual(before);
    await app.call('docReview.inscribeVisa', { reviewerId, verdict: 'favorable', source: 'courriel du support du 17/12', receivedOn: '2026-12-17' });
    const after = (await app.call('docReview.list', { documentId: doc.item.id })).circuits[0]!;
    expect(after.version).toBe(version.version);
    expect(after.reviewers[0]).toMatchObject({ name: 'Support applicatif', verdict: 'favorable', inscribed: true, source: 'courriel du support du 17/12', receivedOn: '2026-12-17' });
  });
});

describe('x-e, relance 1 — action reliée lue sous les droits du compte', () => {
  it('espace d’équipe : Lou lit les réserves, pas les actions : génération permise, cellules vides et dites, ni le titre ni le responsable de l’action ; aucun refus', async () => {
    await app.call('methods.importDefinition', { definition: services_2_3_0 });
    const projectId = (await app.call('projects.create', { name: 'Messagerie fictive', code: 'SVC', methodKey: services_2_3_0.key, methodVersion: services_2_3_0.version })).id;
    const rs = await app.call('items.create', { projectId, typeKey: 'reserve', title: 'Sauvegarde non vérifiée' });
    const a = await app.call('items.create', { projectId, typeKey: 'action', title: 'CACHE-XE levée secrète', fields: { responsable: 'Zoé Secret', echeance: '2026-12-18' } });
    await app.call('links.create', { projectId, fromId: rs.id, toId: a.id, kind: 'relates' });
    const r = await createDeliverable(stepCall, { libraryKey: 'generique.dossier_exploitation', def: services_2_3_0, docTypeKey: 'document', writeRefusal: null });
    if (!r.ok) throw new Error('dossier non préparé');
    await app.call('access.enableTeam', { confirm: true });
    const WS = { kind: 'workspace' } as const;
    const readType = (typeKey: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey } });
    const perms: AccessPermission[] = [{ grant: { kind: 'capability', method: 'projects.get' }, scope: WS }, readType('document'), readType('reserve'), { grant: { kind: 'nature', nature: 'write' }, scope: WS }];
    const acc = await app.call('access.createAccount', { name: 'Lou' });
    const role = await app.call('access.createRole', { name: 'Réserves sans actions', permissions: perms });
    await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
    await app.call('access.selectAccount', { accountId: acc.id });
    const denials = () => app.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE entity_kind = 'access_denial'")!.n;
    const before = denials();
    const g = await app.call('documents.generate', { projectId, templateId: r.templateId, title: 'Dossier de Lou' });
    const missing = g.report.missing.filter((m) => m.slot === 'reserves_suivies');
    expect(missing.map((m) => [m.rowKey, m.column, m.reason])).toEqual([
      ['RS-1', 'action', 'Élément « Action » relié non lu par votre compte'],
      ['RS-1', 'responsable', 'Élément « Action » relié non lu par votre compte'],
      ['RS-1', 'echeance', 'Élément « Action » relié non lu par votre compte'],
    ]);
    const v = await text(g.document.item.id);
    expect(v).toContain('Sauvegarde non vérifiée');
    for (const mot of ['CACHE-XE', 'Zoé Secret', '18/12/2026']) expect(v).not.toContain(mot);
    expect(JSON.stringify(g)).not.toContain('CACHE-XE');
    expect(denials()).toBe(before);
  });
});

describe('x-e-rex — enseignements des projets clos de la même méthode, filtrés par droits', () => {
  async function seed() {
    const mk = async (name: string, methodKey: string, docs: string[], close = true) => {
      const pr = await app.call('projects.create', { name, methodKey });
      for (const title of docs) await app.call('documents.importFile', { projectId: pr.id, typeKey: 'document', sourcePath: writeDocx(join(env.root, `${name}-${title}.docx`.replace(/[^\w.-]/g, '_')), p(title)), title });
      if (close) await app.call('projects.close', { id: pr.id, rev: (await app.call('projects.get', { id: pr.id })).project.rev, kind: 'approved', comment: 'Fin' });
      return pr.id;
    };
    const paie = await mk('Paie fictive', 'builtin.simple', ['Bilan de projet', 'Cahier des charges']);
    const archives = await mk('Archives fictives', 'builtin.simple', ['REX — bascule de nuit']);
    const actif = await mk('Projet en cours', 'builtin.simple', ['Bilan intermédiaire'], false);
    await app.call('methods.importDefinition', { definition: services_2_3_0 });
    const autre = (await app.call('projects.create', { name: 'Autre méthode', methodKey: services_2_3_0.key })).id;
    return { paie, archives, actif, autre };
  }
  const reads = (permission: (m: string, projectId: string) => Promise<boolean>): LessonReads => ({
    projects: () => app.call('projects.list', { status: ['closed', 'archived'] }),
    documents: async (projectId) => ((await permission('documents.list', projectId)) ? app.call('documents.list', { projectId }) : null),
  });

  it('poste seul : bilans et REX des seuls projets clos de la même méthode ; ni l’autre document, ni le projet actif, ni l’autre méthode', async () => {
    const { paie, archives } = await seed();
    const lessons = await readClosedLessons('builtin.simple', reads(async () => true));
    expect(lessons.map((l) => [l.projectId, l.projectName, l.title, l.version])).toEqual(
      expect.arrayContaining([
        [paie, 'Paie fictive', 'Bilan de projet', 1],
        [archives, 'Archives fictives', 'REX — bascule de nuit', 1],
      ]),
    );
    expect(lessons).toHaveLength(2);
    expect(await readClosedLessons(services_2_3_0.key, reads(async () => true))).toEqual([]);
  });

  it('espace d’équipe : Lou lit seulement « Paie fictive » ; « Archives fictives » n’apparaît pas ; aucun refus inscrit', async () => {
    const { paie, archives } = await seed();
    await app.call('access.enableTeam', { confirm: true });
    const readAll: AccessPermission = { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } };
    const acc = await app.call('access.createAccount', { name: 'Lou' });
    const role = await app.call('access.createRole', { name: 'Lecture d’un projet', permissions: [readAll] });
    await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: { kind: 'project', projectId: paie } });
    await app.call('access.selectAccount', { accountId: acc.id });
    // Refus comptés en base (relecture : `history.list` est refusé à Lou, un compte nul ne prouverait rien).
    const denials = async () => app.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE entity_kind = 'access_denial'")!.n;
    const before = await denials();
    const permission = async (m: string, projectId: string) => {
      const d = (await app.call('access.myPermissions', { projectId })).capabilities.find((c) => c.method === m)?.decision;
      return d === 'always' || d === 'granted';
    };
    const lessons = await readClosedLessons('builtin.simple', reads(permission));
    expect(lessons.map((l) => [l.projectId, l.title])).toEqual([[paie, 'Bilan de projet']]);
    expect(JSON.stringify(lessons)).not.toContain(archives);
    expect(JSON.stringify(lessons)).not.toContain('Archives fictives');
    expect(await denials()).toBe(before);
  });

  it('espace d’équipe : Noé voit les projets clos mais ne peut pas lister leurs documents : aucun enseignement, aucun refus inscrit', async () => {
    await seed();
    await app.call('access.enableTeam', { confirm: true });
    const WS = { kind: 'workspace' } as const;
    const readProject: AccessPermission = { grant: { kind: 'capability', method: 'projects.get' }, scope: WS };
    const acc = await app.call('access.createAccount', { name: 'Noé' });
    const role = await app.call('access.createRole', { name: 'Lecture des fiches', permissions: [readProject] });
    await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
    await app.call('access.selectAccount', { accountId: acc.id });
    const denials = () => app.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE entity_kind = 'access_denial'")!.n;
    const before = denials();
    const asked: string[] = [];
    const permission = async (m: string, projectId: string) => {
      asked.push(projectId);
      const d = (await app.call('access.myPermissions', { projectId })).capabilities.find((c) => c.method === m)?.decision;
      return d === 'always' || d === 'granted';
    };
    expect((await app.call('projects.list', { status: ['closed', 'archived'] })).map((x) => x.name).sort()).toEqual(['Archives fictives', 'Paie fictive']);
    expect(await readClosedLessons('builtin.simple', reads(permission))).toEqual([]);
    expect(asked).toHaveLength(2);
    expect(denials()).toBe(before);
  });
});
