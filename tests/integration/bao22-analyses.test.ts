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
import { analysesTabAvailable } from '../../src/core/analyses/config';
import { ANALYSES_PER_PROJECT_MAX, ANALYSIS_TEXT_MAX, SWOT_LINES_MAX } from '../../src/core/analyses/model';
import { PROJECT_CLOSED_PHRASE } from '../../src/core/domain/project-trash';
import { newId } from '../../src/core/domain/ids';
import { hybride_1_0_0 } from '../../src/core/methods/library/hybride-1.0.0';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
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

    // Enregistrer sans rien changer : aucun événement, mais la révision avance (relance 3 : toute écriture acceptée qui
    // porte `rev` rend `rev + 1`, sur chaque poste et au point, pour que les révisions restent égales partout).
    const same = await app.call('analysis.update', { projectId: alpha, id: created.id, rev: 2, title: 'Diagnostic', data: edited.data });
    expect(same.rev).toBe(3);
    expect(same.data).toEqual(edited.data);

    const archived = await app.call('analysis.archive', { projectId: alpha, id: created.id, rev: 3 });
    expect(archived).toMatchObject({ archived: true, archivedBy: 'Responsable', rev: 4 });
    expect(await app.call('analysis.list', { projectId: alpha })).toEqual([]);
    expect((await app.call('analysis.list', { projectId: alpha, includeArchived: true })).map((a) => a.id)).toEqual([created.id]);
    // Une analyse archivée ne se modifie pas.
    expect((await failure(app.call('analysis.update', { projectId: alpha, id: created.id, rev: 4, title: 'X', data: SWOT }))).code).toBe('IMMUTABLE');
    // Archiver de nouveau : sans `rev`, rien ne change ; avec une révision dépassée, refus `CONFLICT`.
    expect((await app.call('analysis.archive', { projectId: alpha, id: created.id })).rev).toBe(4);
    expect((await failure(app.call('analysis.archive', { projectId: alpha, id: created.id, rev: 3 }))).code).toBe('CONFLICT');

    const restored = await app.call('analysis.restore', { projectId: alpha, id: created.id, rev: 4 });
    expect(restored).toMatchObject({ archived: false, archivedAt: null, archivedBy: null, rev: 5 });

    const history = (await app.call('history.list', { projectId: alpha })) as unknown as { items?: { action: string; data: any; changes: any[] }[] } | { action: string; data: any; changes: any[] }[];
    const events = (Array.isArray(history) ? history : (history.items ?? [])).filter((e) => e.action.startsWith('analysis.'));
    expect(events.map((e) => e.action).sort()).toEqual(['analysis.archived', 'analysis.created', 'analysis.restored', 'analysis.updated']);
    const updated = events.find((e) => e.action === 'analysis.updated')!;
    expect(updated.data.summary).toBe('Analyse SWOT modifiée');
    expect(updated.changes.map((c: { field: string }) => c.field).sort()).toEqual(['data', 'title']);
  });

  it('jamais de suppression : aucune méthode, la ligne reste après archivage', async () => {
    const methods = Object.keys((await import('../../src/core/contracts/api')).API_MODULE_PARAMS.analysis!);
    // Étape 3 : `analysis.exportPdf` (lecture) s'ajoute ; toujours aucune suppression.
    expect(methods.sort()).toEqual(['analysis.archive', 'analysis.create', 'analysis.exportPdf', 'analysis.get', 'analysis.list', 'analysis.restore', 'analysis.update']);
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
    // Étape 3 : le dossier d'opportunité est livré, il se crée (contenu vide de sa sorte).
    expect((await app.call('analysis.create', { projectId: alpha, kind: 'opportunity', title: 'T' })).kind).toBe('opportunity');
    expect((await failure(app.call('analysis.create', { projectId: alpha, kind: 'decision' as never, title: 'T' }))).code).toBe('VALIDATION');
    expect((await app.call('analysis.list', { projectId: alpha, includeArchived: true })).map((r) => r.kind)).toEqual(['opportunity']);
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
      expect(e.code).toBe('FORBIDDEN');
      expect(e.message).toBe(PROJECT_CLOSED_PHRASE);
    }
    expect((await app.call('analysis.get', { projectId: alpha, id: a.id })).rev).toBe(1);
  });

  it('événement de modification : le contenu d’avant n’est pas gardé (taille bornée), l’après l’est (dossier de récupération)', async () => {
    const a = await app.call('analysis.create', { projectId: alpha, kind: 'swot', title: 'Taille', data: SWOT });
    const big = { ...SWOT, strengths: Array.from({ length: 40 }, (_, i) => `${i} `.padEnd(ANALYSIS_TEXT_MAX, 'x')) };
    await app.call('analysis.update', { projectId: alpha, id: a.id, rev: 1, title: 'Taille', data: big });
    const ev = app.requireSession().db.get<{ changes: string }>(`SELECT changes FROM events WHERE action = 'analysis.updated' AND entity_id = ?`, a.id)!;
    const changes = JSON.parse(ev.changes) as { field: string; before: unknown; after: unknown }[];
    expect(changes).toEqual([{ field: 'data', before: null, after: big }]);
    expect(ev.changes.length).toBeLessThan(JSON.stringify(big).length + 200);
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

/**
 * Relance 1 (point 1) : un poste A modifie hors ligne, le poste B clôt le projet. Au rejeu sur B, l'opération de A est
 * appliquée comme sur A (aucun contrôle d'écriture ni de borne au rejeu, comme `boards/service.ts`) : les postes ne
 * divergent pas. Rejeu par le module de synchronisation réel (`capture.replay`, même chemin que le point et les postes).
 */
describe('rejeu : projet clos sur ce poste, opération faite ailleurs avant la clôture', () => {
  let contexts: Map<string, ModuleContext>;
  async function openWithContexts(): Promise<void> {
    env = testEnv();
    contexts = new Map();
    const modules: BackendModule[] = BACKEND_MODULES.map((m) =>
      m.createHandlers ? { ...m, createHandlers: (ctx: ModuleContext) => (contexts.set(m.id, ctx), m.createHandlers!(ctx)) } : m,
    );
    app = env.makeApp({ settingsDir: join(env.root, 'settings'), defaultWorkspacesDir: join(env.root, 'ws'), defaultUserName: 'Responsable', secrets: new MemorySecretStore(), modules });
    await app.call('workspace.create', { directory: join(env.root, 'ws', 'espace'), name: 'WS' });
    alpha = (await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  }
  const replay = (method: string, params: unknown, account: { id: string; name: string }, createdIds: string[] = []) =>
    contexts.get('sync')!.capture.replay({ id: newId(), method, params, createdIds, accountId: account.id, accountName: account.name, source: 'received' });
  const close = async () => {
    const p = await app.call('projects.get', { id: alpha });
    await app.call('projects.close', { id: alpha, rev: p.project.rev, kind: 'approved', comment: 'Clôture sur B' });
  };

  it('modification, archivage, restauration et création rejoués sur un projet clos : appliqués, sans refus', async () => {
    await openWithContexts();
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const a = await app.call('analysis.create', { projectId: alpha, kind: 'swot', title: 'Avant clôture', data: SWOT });
    await close();
    // Hors rejeu, toujours refusé (contrôle d'origine).
    expect((await failure(app.call('analysis.update', { projectId: alpha, id: a.id, rev: 1, title: 'X', data: SWOT }))).code).toBe('FORBIDDEN');

    const upd = await replay('analysis.update', { projectId: alpha, id: a.id, rev: 1, title: 'Modifiée sur A', data: { ...SWOT, threats: ['Nouvelle menace'] } }, owner);
    expect(upd).toMatchObject({ ok: true });
    const after = await app.call('analysis.get', { projectId: alpha, id: a.id });
    expect(after).toMatchObject({ title: 'Modifiée sur A', rev: 2, data: { ...SWOT, threats: ['Nouvelle menace'] } });

    expect(await replay('analysis.archive', { projectId: alpha, id: a.id, rev: 2 }, owner)).toMatchObject({ ok: true });
    expect(await replay('analysis.restore', { projectId: alpha, id: a.id, rev: 3 }, owner)).toMatchObject({ ok: true });
    expect((await app.call('analysis.get', { projectId: alpha, id: a.id })).rev).toBe(4);

    const created = newId();
    expect(await replay('analysis.create', { projectId: alpha, kind: 'swot', title: 'Créée sur A' }, owner, [created])).toMatchObject({ ok: true });
    expect((await app.call('analysis.get', { projectId: alpha, id: created })).title).toBe('Créée sur A');
  });

  it(`création rejouée au-delà de ${ANALYSES_PER_PROJECT_MAX} analyses : appliquée (la borne ne vaut qu’à l’origine)`, async () => {
    await openWithContexts();
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const db = app.requireSession().db;
    const now = new Date().toISOString();
    for (let i = 0; i < ANALYSES_PER_PROJECT_MAX; i++) {
      db.run(`INSERT INTO analyses (id, project_id, kind, title, data, rev, created_at, created_by, updated_at, updated_by) VALUES (?, ?, 'swot', ?, ?, 1, ?, 'X', ?, 'X')`,
        newId(), alpha, `A${i}`, JSON.stringify({ strengths: [], weaknesses: [], opportunities: [], threats: [] }), now, now);
    }
    expect((await failure(app.call('analysis.create', { projectId: alpha, kind: 'swot', title: 'Une de trop' }))).code).toBe('VALIDATION');
    const created = newId();
    expect(await replay('analysis.create', { projectId: alpha, kind: 'swot', title: 'Faite sur A' }, owner, [created])).toMatchObject({ ok: true });
    expect((await app.call('analysis.get', { projectId: alpha, id: created })).title).toBe('Faite sur A');
  });
});

describe('relance D-264, étape R-1 : onglet selon la méthode (données du projet, contrôle du bloc)', () => {
  beforeEach(open);

  it('`projects.get` rend `moduleData.analyses` faux avant une analyse, vrai après (même archivée)', async () => {
    expect((await app.call('projects.get', { id: alpha })).moduleData.analyses).toBe(false);
    const a = await app.call('analysis.create', { projectId: alpha, kind: 'swot', title: 'Diagnostic' });
    expect((await app.call('projects.get', { id: alpha })).moduleData.analyses).toBe(true);
    expect((await app.call('projects.get', { id: beta })).moduleData.analyses).toBe(false);
    await app.call('analysis.archive', { projectId: alpha, id: a.id, rev: a.rev });
    expect((await app.call('projects.get', { id: alpha })).moduleData.analyses).toBe(true);
  });

  it('bloc `modules.analyses: {}` publié ; `{ x: 1 }` refusé à la publication et à l’import, avec une phrase', async () => {
    const draftWith = async (key: string, block: unknown) => {
      const d = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key, name: `Méthode ${key}` });
      const definition = { ...d.definition, modules: { ...(d.definition.modules ?? {}), analyses: block } };
      await app.call('methods.updateDraft', { key: d.key, version: d.version, definition });
      return { key: d.key, version: d.version, definition };
    };
    const ok = await draftWith('test.analyses', {});
    expect(await app.call('methods.validate', { definition: ok.definition })).toEqual({ issues: [] });
    await app.call('methods.publish', { key: ok.key, version: ok.version });
    expect((await app.call('projects.create', { name: 'Gamma', methodKey: ok.key })).id).toBeTruthy();

    const bad = await draftWith('test.analyses_faux', { x: 1 });
    const phrase = 'Le bloc « modules.analyses » ne porte aucun réglage : la clé « x » n’est pas permise.';
    expect((await app.call('methods.validate', { definition: bad.definition })).issues).toEqual([{ path: 'modules.analyses.x', message: phrase }]);
    await expect(app.call('methods.publish', { key: bad.key, version: bad.version })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await app.call('methods.get', { key: bad.key, version: bad.version })).status).toBe('draft');
    await expect(app.call('methods.importDefinition', { definition: { ...bad.definition, key: 'test.importee' } })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('copie (`methods.createDraft`) d’une méthode de la bibliothèque : le brouillon porte `modules.analyses: {}` ; une méthode fournie est copiée telle quelle', async () => {
    await app.call('methods.importDefinition', { definition: hybride_1_0_0 });
    const copie = await app.call('methods.createDraft', { from: { key: hybride_1_0_0.key, version: hybride_1_0_0.version }, key: 'user.hybride_copie', name: 'Hybride copiée' });
    expect(copie.definition.modules?.analyses).toEqual({});
    for (const [k, v] of Object.entries(hybride_1_0_0.modules ?? {})) expect(copie.definition.modules?.[k]).toEqual(v);
    expect((await app.call('methods.get', { key: copie.key, version: copie.version })).definition.modules?.analyses).toEqual({});
    expect(analysesTabAvailable({ methodKey: copie.key, modules: copie.definition.modules, hasData: false })).toBe(true);
    // La copie se publie et sert un projet (bloc accepté par le contrôle du module).
    await app.call('methods.publish', { key: copie.key, version: copie.version });
    expect((await app.call('projects.create', { name: 'Hybride', methodKey: copie.key })).id).toBeTruthy();

    const simple = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'user.simple_copie', name: 'Simple copiée' });
    expect(simple.definition.modules?.analyses).toBeUndefined();
    expect(analysesTabAvailable({ methodKey: simple.key, modules: simple.definition.modules, hasData: false })).toBe(false);
    // Une nouvelle version d'une méthode de l'espace reprend sa définition telle quelle (pas de bloc ajouté par la clé `user.*`).
    await app.call('methods.publish', { key: simple.key, version: simple.version });
    const v2 = await app.call('methods.createDraft', { from: { key: simple.key, version: simple.version } });
    expect(v2.definition.modules?.analyses).toBeUndefined();
  });
});
