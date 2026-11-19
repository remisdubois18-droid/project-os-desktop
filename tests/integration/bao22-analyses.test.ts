/**
 * BAO-22 (D-259), étape 1a — module « analyses » par l'API réelle (SQLite temporaire) : création d'une SWOT, lecture, mise à
 * jour avec contrôle de révision, archivage et restauration (jamais de suppression, D-64), refus expliqués (titre, lignes,
 * sorte pas encore livrée), projet clos et copie rendue refusés (`assertWritable`), persistance après réouverture, droits en
 * équipe (lecture ≠ écriture), l'analyse voyage avec le projet prêté, export anonymisé.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { ANALYSIS_TEXT_MAX, SWOT_LINES_MAX } from '../../src/core/analyses/model';
import { testEnv, type TestEnv } from '../helpers/backend';
import { call, relayKit, type RelayKit } from './f3-montage';
import { pathIn, setDay, sql, takeAt } from './f3-retour-montage';

let env: TestEnv | undefined;
let kit: RelayKit | undefined;
let app: BackendApp;
let wsDir: string;
let alpha: string;
let beta: string;

const SWOT = { strengths: ['Équipe motivée'], weaknesses: ['Budget serré'], opportunities: ['Subvention régionale'], threats: ['Retard du fournisseur'] };

async function open(): Promise<void> {
  env = testEnv();
  app = env.makeApp({ settingsDir: join(env.root, 'settings'), defaultWorkspacesDir: join(env.root, 'ws'), defaultUserName: 'Responsable', secrets: new MemorySecretStore() });
  wsDir = join(env.root, 'ws', 'espace');
  await app.call('workspace.create', { directory: wsDir, name: 'WS' });
  alpha = (await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  beta = (await app.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' })).id;
}

afterEach(() => {
  env?.cleanup();
  kit?.env.cleanup();
  env = undefined;
  kit = undefined;
});

const verdict = (p: Promise<unknown>) =>
  p.then(
    () => 'permis',
    (e: { code?: string }) => (e.code === 'FORBIDDEN' ? 'refusé' : `autre : ${e.code ?? ''}`),
  );
const failure = async (p: Promise<unknown>): Promise<{ code: string; message: string; details?: any }> => {
  try {
    await p;
  } catch (e) {
    return e as { code: string; message: string };
  }
  throw new Error('un refus était attendu');
};

describe('cycle de vie d’une SWOT', () => {
  beforeEach(open);

  it('crée, lit, modifie avec la révision lue, archive et restaure ; l’historique du projet en garde la trace', async () => {
    const created = await app.call('analysis.create', { projectId: alpha, kind: 'swot', title: '  Diagnostic de départ  ' });
    expect(created).toMatchObject({ projectId: alpha, kind: 'swot', title: 'Diagnostic de départ', archived: false, rev: 1, createdBy: 'Responsable' });
    expect(created.data).toEqual({ strengths: [], weaknesses: [], opportunities: [], threats: [] });
    expect(await app.call('analysis.get', { projectId: alpha, id: created.id })).toEqual(created);

    const edited = await app.call('analysis.update', { projectId: alpha, id: created.id, rev: 1, title: 'Diagnostic', data: { ...SWOT, strengths: ['  Équipe motivée  ', 'Sponsor présent'] } });
    expect(edited.rev).toBe(2);
    expect(edited.data).toEqual({ ...SWOT, strengths: ['Équipe motivée', 'Sponsor présent'] });

    // Enregistrer sans rien changer : ni révision ni événement.
    const same = await app.call('analysis.update', { projectId: alpha, id: created.id, rev: 2, title: 'Diagnostic', data: edited.data });
    expect(same.rev).toBe(2);

    const archived = await app.call('analysis.archive', { projectId: alpha, id: created.id, rev: 2 });
    expect(archived).toMatchObject({ archived: true, archivedBy: 'Responsable', rev: 3 });
    expect(await app.call('analysis.list', { projectId: alpha })).toEqual([]);
    expect((await app.call('analysis.list', { projectId: alpha, includeArchived: true })).map((a) => a.id)).toEqual([created.id]);
    // Une analyse archivée ne se modifie pas.
    expect((await failure(app.call('analysis.update', { projectId: alpha, id: created.id, rev: 3, title: 'X', data: SWOT }))).code).toBe('IMMUTABLE');

    const restored = await app.call('analysis.restore', { projectId: alpha, id: created.id, rev: 3 });
    expect(restored).toMatchObject({ archived: false, archivedAt: null, archivedBy: null, rev: 4 });

    const history = (await app.call('history.list', { projectId: alpha })) as unknown as { items?: { action: string; data: any; changes: any[] }[] } | { action: string; data: any; changes: any[] }[];
    const events = (Array.isArray(history) ? history : (history.items ?? [])).filter((e) => e.action.startsWith('analysis.'));
    expect(events.map((e) => e.action).sort()).toEqual(['analysis.archived', 'analysis.created', 'analysis.restored', 'analysis.updated']);
    const updated = events.find((e) => e.action === 'analysis.updated')!;
    expect(updated.data.summary).toBe('Analyse SWOT modifiée');
    expect(updated.changes.map((c: { field: string }) => c.field).sort()).toEqual(['data', 'title']);
  });

  it('jamais de suppression : aucune méthode, la ligne reste après archivage', async () => {
    const methods = Object.keys((await import('../../src/core/contracts/api')).API_MODULE_PARAMS.analysis!);
    expect(methods.sort()).toEqual(['analysis.archive', 'analysis.create', 'analysis.get', 'analysis.list', 'analysis.restore', 'analysis.update']);
    const a = await app.call('analysis.create', { projectId: alpha, kind: 'swot', title: 'Gardée' });
    await app.call('analysis.archive', { projectId: alpha, id: a.id });
    const db = app.requireSession().db;
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM analyses WHERE id = ?', a.id)?.n).toBe(1);
  });

  it('refuse une révision dépassée, sans rien écrire', async () => {
    const a = await app.call('analysis.create', { projectId: alpha, kind: 'swot', title: 'A', data: SWOT });
    await app.call('analysis.update', { projectId: alpha, id: a.id, rev: 1, title: 'A2', data: SWOT });
    const e = await failure(app.call('analysis.update', { projectId: alpha, id: a.id, rev: 1, title: 'A3', data: SWOT }));
    expect(e.code).toBe('CONFLICT');
    expect(e.message).toBe('Cette analyse a été modifiée entre-temps : rechargez-la avant de l’enregistrer.');
    expect((await app.call('analysis.get', { projectId: alpha, id: a.id })).title).toBe('A2');
    // Le rev est obligatoire pour modifier.
    expect((await failure(app.call('analysis.update', { projectId: alpha, id: a.id, title: 'A4', data: SWOT } as never))).code).toBe('VALIDATION');
  });

  it('refus expliqués : titre vide, ligne vide ou trop longue, trop de lignes, case inconnue, sorte pas encore livrée', async () => {
    const msg = async (p: Promise<unknown>) => {
      const e = await failure(p);
      expect(e.code).toBe('VALIDATION');
      return e.message;
    };
    expect(await msg(app.call('analysis.create', { projectId: alpha, kind: 'swot', title: '   ' }))).toBe('Le titre de l’analyse est obligatoire.');
    expect(await msg(app.call('analysis.create', { projectId: alpha, kind: 'swot', title: 'x'.repeat(201) }))).toBe('Le titre de l’analyse compte 200 signes au plus.');
    expect(await msg(app.call('analysis.create', { projectId: alpha, kind: 'swot', title: 'T', data: { ...SWOT, threats: ['  '] } }))).toBe(
      'Menaces : une ligne vide n’est pas gardée ; écrivez un texte ou retirez la ligne.',
    );
    expect(await msg(app.call('analysis.create', { projectId: alpha, kind: 'swot', title: 'T', data: { ...SWOT, strengths: ['x'.repeat(ANALYSIS_TEXT_MAX + 1)] } }))).toBe(
      'Forces : une ligne compte 500 signes au plus.',
    );
    expect(await msg(app.call('analysis.create', { projectId: alpha, kind: 'swot', title: 'T', data: { ...SWOT, weaknesses: Array.from({ length: SWOT_LINES_MAX + 1 }, (_, i) => `L${i}`) } }))).toBe(
      'Faiblesses : 50 lignes au plus.',
    );
    expect(await msg(app.call('analysis.create', { projectId: alpha, kind: 'swot', title: 'T', data: { ...SWOT, autre: [] } }))).toBe(
      'SWOT : case inconnue (autre) ; quatre cases seulement (forces, faiblesses, opportunités, menaces).',
    );
    expect(await msg(app.call('analysis.create', { projectId: alpha, kind: 'decision_matrix', title: 'T' }))).toBe('L’analyse « Matrice de décision » n’est pas encore disponible dans cette version.');
    expect(await msg(app.call('analysis.create', { projectId: alpha, kind: 'opportunity', title: 'T' }))).toBe('L’analyse « Dossier d’opportunité » n’est pas encore disponible dans cette version.');
    expect((await failure(app.call('analysis.create', { projectId: alpha, kind: 'decision' as never, title: 'T' }))).code).toBe('VALIDATION');
    expect(await app.call('analysis.list', { projectId: alpha, includeArchived: true })).toEqual([]);
  });

  it('une analyse d’un autre projet n’est ni lue ni modifiée par ce chemin', async () => {
    const a = await app.call('analysis.create', { projectId: alpha, kind: 'swot', title: 'A' });
    for (const p of [
      app.call('analysis.get', { projectId: beta, id: a.id }),
      app.call('analysis.update', { projectId: beta, id: a.id, rev: 1, title: 'X', data: SWOT }),
      app.call('analysis.archive', { projectId: beta, id: a.id }),
    ]) {
      const e = await failure(p);
      expect(e.code).toBe('NOT_FOUND');
      expect(e.message).toBe('Cette analyse n’existe pas dans ce projet.');
    }
    expect(await app.call('analysis.list', { projectId: beta })).toEqual([]);
  });

  it('projet clos : lecture permise, toute écriture refusée', async () => {
    const a = await app.call('analysis.create', { projectId: alpha, kind: 'swot', title: 'Avant clôture', data: SWOT });
    const p = await app.call('projects.get', { id: alpha });
    await app.call('projects.close', { id: alpha, rev: p.project.rev, kind: 'approved', comment: 'Fin de l’essai' });
    expect((await app.call('analysis.list', { projectId: alpha })).map((x) => x.title)).toEqual(['Avant clôture']);
    for (const w of [
      app.call('analysis.create', { projectId: alpha, kind: 'swot', title: 'Après' }),
      app.call('analysis.update', { projectId: alpha, id: a.id, rev: 1, title: 'Après', data: SWOT }),
      app.call('analysis.archive', { projectId: alpha, id: a.id }),
    ]) {
      const e = await failure(w);
      expect(['IMMUTABLE', 'FORBIDDEN', 'VALIDATION']).toContain(e.code);
    }
    expect((await app.call('analysis.get', { projectId: alpha, id: a.id })).rev).toBe(1);
  });

  it('persiste après fermeture et réouverture de l’espace', async () => {
    const a = await app.call('analysis.create', { projectId: alpha, kind: 'swot', title: 'Durable', data: SWOT });
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: wsDir });
    expect(await app.call('analysis.list', { projectId: alpha })).toEqual([a]);
  });
});

describe('droits (mode équipe) : lecture et modification du projet', () => {
  beforeEach(open);

  it('lire ≠ modifier ; chaque projet son droit', async () => {
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const seeded = await app.call('analysis.create', { projectId: alpha, kind: 'swot', title: 'Existante' });
    const account = async (name: string, nature: 'read' | 'write') => {
      await app.call('access.selectAccount', { accountId: owner.id });
      const acc = await app.call('access.createAccount', { name });
      const permissions: AccessPermission[] = [{ grant: { kind: 'nature', nature }, scope: { kind: 'workspace' } }];
      const role = await app.call('access.createRole', { name: `Rôle ${name}`, permissions });
      await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: { kind: 'project', projectId: alpha } });
      return acc;
    };
    const reader = await account('Lecteur', 'read');
    const writer = await account('Rédacteur', 'write');

    await app.call('access.selectAccount', { accountId: reader.id });
    expect(await verdict(app.call('analysis.list', { projectId: alpha }))).toBe('permis');
    expect(await verdict(app.call('analysis.get', { projectId: alpha, id: seeded.id }))).toBe('permis');
    expect(await verdict(app.call('analysis.list', { projectId: beta }))).toBe('refusé');
    expect(await verdict(app.call('analysis.create', { projectId: alpha, kind: 'swot', title: 'T' }))).toBe('refusé');
    expect(await verdict(app.call('analysis.update', { projectId: alpha, id: seeded.id, rev: 1, title: 'T', data: SWOT }))).toBe('refusé');
    expect(await verdict(app.call('analysis.archive', { projectId: alpha, id: seeded.id }))).toBe('refusé');
    expect(await verdict(app.call('analysis.restore', { projectId: alpha, id: seeded.id }))).toBe('refusé');

    await app.call('access.selectAccount', { accountId: writer.id });
    expect(await verdict(app.call('analysis.create', { projectId: alpha, kind: 'swot', title: 'T' }))).toBe('permis');
    expect(await verdict(app.call('analysis.update', { projectId: alpha, id: seeded.id, rev: 1, title: 'T', data: SWOT }))).toBe('permis');
    expect(await verdict(app.call('analysis.archive', { projectId: alpha, id: seeded.id }))).toBe('permis');
    expect(await verdict(app.call('analysis.create', { projectId: beta, kind: 'swot', title: 'T' }))).toBe('refusé');
  });

  it('export anonymisé : un autre compte cité dans une analyse et ses colonnes de nom reçoivent un pseudonyme', async () => {
    const status = await app.call('access.enableTeam', { confirm: true });
    const bernard = await app.call('access.createAccount', { name: 'Bernadette' });
    const admin = (await app.call('access.roles')).find((r) => r.fromPreset === 'administrateur')!;
    await app.call('access.assign', { accountId: bernard.id, roleId: admin.id, scope: { kind: 'workspace' } });
    await app.call('access.selectAccount', { accountId: bernard.id });
    const a = await app.call('analysis.create', { projectId: alpha, kind: 'swot', title: 'Analyse de Bernadette', data: { ...SWOT, strengths: ['Bernadette connaît le dossier'] } });
    await app.call('analysis.archive', { projectId: alpha, id: a.id });
    await app.call('access.selectAccount', { accountId: status.currentAccount!.id });
    const dest = join(env!.root, 'anonyme.json');
    await app.call('backup.exportData', { destination: dest, plain: true, privacy: { anonymizeOthers: true } });
    const raw = readFileSync(dest, 'utf8');
    const doc = JSON.parse(raw);
    const table = (doc.tables as { name: string; rows: Record<string, string>[] }[]).find((t) => t.name === 'analyses')!;
    expect(table.rows).toHaveLength(1);
    const row = table.rows[0]!;
    for (const col of ['created_by', 'updated_by', 'archived_by']) expect(row[col]).toMatch(/^Personne \d+$/);
    expect(row.title).not.toContain('Bernadette');
    expect(String(row.data)).not.toContain('Bernadette');
    expect(raw).not.toContain('Bernadette');
  });
});

describe('l’analyse voyage avec le projet prêté ; la copie rendue ne se modifie plus', () => {
  it('Paul crée, prête ; Marie lit et modifie pendant le prêt, rend ; puis toute écriture de Marie est refusée', async () => {
    kit = await relayKit();
    const P = kit.seed.projectId;
    const a = await call(kit.paul.app, 'analysis.create', { projectId: P, kind: 'swot', title: 'SWOT du déménagement', data: SWOT });
    const gift = await call(kit.paul.app, 'projectfile.give', { projectId: P, plain: true, to: 'Marie', until: '2026-11-14' });
    setDay(kit, '2026-11-02');
    await takeAt(pathIn(kit, gift), kit.marie);
    const atMarie = await call(kit.marie.app, 'analysis.get', { projectId: P, id: a.id });
    expect(atMarie).toMatchObject({ title: 'SWOT du déménagement', data: SWOT });
    const edited = await call(kit.marie.app, 'analysis.update', { projectId: P, id: a.id, rev: atMarie.rev, title: 'SWOT (Marie)', data: SWOT });
    setDay(kit, '2026-11-04');
    await call(kit.marie.app, 'projectfile.handBack', { projectId: P, plain: true });
    const before = sql(kit.marie, 'SELECT COUNT(*) AS n FROM events')[0].n;
    for (const w of [
      call(kit.marie.app, 'analysis.create', { projectId: P, kind: 'swot', title: 'Après le rendu' }),
      call(kit.marie.app, 'analysis.update', { projectId: P, id: a.id, rev: edited.rev, title: 'Après le rendu', data: SWOT }),
      call(kit.marie.app, 'analysis.archive', { projectId: P, id: a.id }),
    ]) {
      const e = await failure(w);
      expect(e.code).toBe('FORBIDDEN');
      expect(e.details).toMatchObject({ reason: 'handed_back_read_only' });
    }
    expect(sql(kit.marie, 'SELECT COUNT(*) AS n FROM events')[0].n).toBe(before);
    expect((await call(kit.marie.app, 'analysis.get', { projectId: P, id: a.id })).title).toBe('SWOT (Marie)');
  });
});
