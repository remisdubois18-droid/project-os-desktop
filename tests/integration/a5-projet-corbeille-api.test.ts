/**
 * A5 — supprimer un projet et le restaurer (UC-37, UC-42), sur l'API réelle : `projects.delete` / `projects.restore`,
 * paramètre `deleted` de `projects.list`, écritures refusées pendant la suppression, droits (Q4 A), Journal à texte fixe.
 * Supprimer n'efface rien : ce que l'on supprime puis restaure se retrouve à l'identique (empreinte de toutes les tables).
 */
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
const TRASHED = 'Ce projet est supprimé : restaurez-le avant de le modifier.';
const WS = { kind: 'workspace' } as const;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

/** Empreinte de toutes les tables (lignes triées), hors colonnes ôtées par `drop`. */
function fingerprint(a: BackendApp, opts: { skipTables?: string[]; drop?: (table: string, key: string) => boolean } = {}): Record<string, string> {
  const db = a.requireSession().db;
  const out: Record<string, string> = {};
  for (const t of db.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`)) {
    if (opts.skipTables?.includes(t.name)) continue;
    const rows = db.all<Record<string, unknown>>(`SELECT * FROM "${t.name}"`).map((r) =>
      JSON.stringify(Object.fromEntries(Object.entries(r).filter(([k]) => !opts.drop?.(t.name, k)).sort(([x], [y]) => x.localeCompare(y)))),
    );
    out[t.name] = rows.sort().join('\n');
  }
  return out;
}

async function seed(name = 'Alpha', code = 'AL') {
  const p = await app.call('projects.create', { name, code, methodKey: 'builtin.simple' });
  const a = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Première' });
  const b = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Seconde' });
  return { p, a, b };
}
const rev = async (id: string) => (await app.call('projects.get', { id })).project.rev;
const events = (id: string) => app.requireSession().db.all<{ action: string; data: string; actor: string }>(`SELECT action, data, actor_name AS actor FROM events WHERE entity_kind = 'project' AND entity_id = ? ORDER BY seq`, id);

describe('suppression et restauration (a)', () => {
  it('delete pose deletedAt, garde le statut, sort des listes ; restore revient ; idempotent ; ancienne rév. : CONFLICT', async () => {
    const { p } = await seed();
    const closed = await app.call('projects.create', { name: 'Bêta', methodKey: 'builtin.simple' });
    await app.call('projects.close', { id: closed.id, rev: closed.rev, kind: 'approved', comment: 'Fini' });
    const del = await app.call('projects.delete', { id: p.id, rev: p.rev });
    expect(del.deletedAt).toEqual(expect.any(String));
    expect(del).toMatchObject({ status: 'active', rev: p.rev + 1, updatedBy: 'Testeur' });
    const ids = async (params?: Parameters<typeof app.call<'projects.list'>>[1]) => (await app.call('projects.list', params)).map((x) => x.id).sort();
    expect(await ids()).toEqual([closed.id]);
    expect(await ids({})).toEqual([closed.id]);
    expect(await ids({ status: ['active'] })).toEqual([]);
    expect(await ids({ deleted: 'only' })).toEqual([p.id]);
    expect(await ids({ deleted: 'include' })).toEqual([p.id, closed.id].sort());
    expect((await app.call('projects.list', { deleted: 'only' }))[0]!.deletedAt).toBe(del.deletedAt);
    expect((await app.call('projects.get', { id: p.id })).project.deletedAt).toBe(del.deletedAt);
    expect((await app.call('items.list', { projectId: p.id })).length).toBe(2);

    // second envoi avec la rév. rendue : état courant, un seul événement
    const again = await app.call('projects.delete', { id: p.id, rev: del.rev });
    expect(again.rev).toBe(del.rev);
    expect(events(p.id).filter((e) => e.action === 'deleted')).toHaveLength(1);
    await expect(app.call('projects.delete', { id: p.id, rev: p.rev })).rejects.toMatchObject({ code: 'CONFLICT' });

    const back = await app.call('projects.restore', { id: p.id, rev: del.rev });
    expect(back.deletedAt).toBeUndefined();
    expect('deletedAt' in back).toBe(false);
    expect(back.rev).toBe(del.rev + 1);
    expect(await ids()).toEqual([p.id, closed.id].sort());
    expect((await app.call('projects.restore', { id: p.id, rev: back.rev })).rev).toBe(back.rev); // non supprimé : no-op
    expect(events(p.id).filter((e) => e.action === 'restored')).toHaveLength(1);
  });

  it('permis dans tout statut : un projet clôturé ou archivé garde son statut', async () => {
    const c = await app.call('projects.create', { name: 'Clos', methodKey: 'builtin.simple' });
    const closed = await app.call('projects.close', { id: c.id, rev: c.rev, kind: 'approved', comment: 'Fini' });
    const arch = await app.call('projects.create', { name: 'Archivé', methodKey: 'builtin.simple' });
    const ac = await app.call('projects.close', { id: arch.id, rev: arch.rev, kind: 'approved', comment: 'Fini' });
    const archived = await app.call('projects.archive', { id: arch.id, rev: ac.rev });
    for (const [x, status] of [[closed, 'closed'], [archived, 'archived']] as const) {
      const d = await app.call('projects.delete', { id: x.id, rev: x.rev });
      expect(d.status).toBe(status);
      expect((await app.call('projects.restore', { id: x.id, rev: d.rev })).status).toBe(status);
    }
  });

  it('refus propres : projet inconnu, paramètres en trop, copie partielle', async () => {
    await expect(app.call('projects.delete', { id: 'inconnu', rev: 1 })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(app.call('projects.restore', { id: 'inconnu', rev: 1 })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    const { p } = await seed();
    await expect(app.call('projects.delete', { id: p.id, rev: p.rev, deletedAt: '2020-01-01T00:00:00.000Z' } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('projects.restore', { id: p.id, rev: p.rev, at: '2020-01-01' } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('projects.list', { deleted: 'tout' } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});

describe('rien n’est perdu (b)', () => {
  it('empreinte de toutes les tables avant la suppression et après la restauration : égales', async () => {
    const { p, a, b } = await seed();
    await app.call('links.create', { projectId: p.id, fromId: a.id, toId: b.id, kind: 'depends_on' });
    await app.call('checklist.add', { itemId: a.id, text: 'Case' });
    await app.call('comment.add', { itemId: a.id, text: 'Un commentaire' });
    await app.call('label.create', { projectId: p.id, name: 'Urgent', color: 'red' } as never).catch(() => undefined);
    await app.call('board.createColumn', { projectId: p.id, viewKey: 'kanban', label: 'Colonne', rank: 'M' }).catch(() => undefined);
    await app.call('communications.create', { projectId: p.id, title: 'Info', subject: 'Sujet', body: 'Texte' });
    await app.call('proposals.create', { projectId: p.id, sourceKind: 'manual', targetTypeKey: 'action', payload: { title: 'Idée' } } as never).catch(() => undefined);
    await app.call('baselines.capture', { projectId: p.id, label: 'Départ' });
    const other = await app.call('projects.create', { name: 'Autre', methodKey: 'builtin.simple' });
    const o = await app.call('items.create', { projectId: other.id, typeKey: 'action', title: 'Ailleurs' });
    await app.call('links.create', { projectId: other.id, fromId: o.id, toId: a.id, kind: 'depends_on' }).catch(() => undefined);
    const gone = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Déjà supprimée' });
    await app.call('items.delete', { id: gone.id, rev: gone.rev });

    const drop = (t: string, k: string) => k.endsWith('_at') || (t === 'projects' && (k === 'rev' || k === 'updated_by'));
    const before = fingerprint(app, { skipTables: ['events'], drop });
    const cur = await app.call('projects.get', { id: p.id });
    const del = await app.call('projects.delete', { id: p.id, rev: cur.project.rev });
    await app.call('projects.restore', { id: p.id, rev: del.rev });
    expect(fingerprint(app, { skipTables: ['events'], drop })).toEqual(before);
    const hist = (await app.call('history.list', { entityId: p.id })).map((h) => h.action);
    expect(hist.slice(0, 2)).toEqual(expect.arrayContaining(['deleted', 'restored']));
  });
});

describe('écritures refusées pendant la suppression (c)', () => {
  it('une famille à la fois : message « supprimé », aucune table écrite ; les lectures par identifiant restent permises', async () => {
    const { p, a, b } = await seed();
    const li = await app.call('links.create', { projectId: p.id, fromId: a.id, toId: b.id, kind: 'depends_on' });
    const cl = await app.call('checklist.add', { itemId: a.id, text: 'Case' });
    const cm = await app.call('comment.add', { itemId: a.id, text: 'Mot' });
    const del = await app.call('projects.delete', { id: p.id, rev: p.rev });
    const ra = await app.call('items.get', { id: a.id });
    const before = fingerprint(app);
    const cases: Array<[string, () => Promise<unknown>]> = [
      ['items.create', () => app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Neuve' })],
      ['items.update', () => app.call('items.update', { id: a.id, rev: ra.rev, title: 'Autre titre' })],
      ['items.transition', () => app.call('items.transition', { id: a.id, rev: ra.rev, to: 'en_cours' })],
      ['items.reorder', () => app.call('items.reorder', { id: a.id, rank: 'zzzzzzzz' })],
      ['items.delete', () => app.call('items.delete', { id: a.id, rev: ra.rev })],
      ['links.create', () => app.call('links.create', { projectId: p.id, fromId: b.id, toId: a.id, kind: 'depends_on' })],
      ['links.delete', () => app.call('links.delete', { id: li.id })],
      ['proposals.create', () => app.call('proposals.create', { projectId: p.id, sourceKind: 'manual', targetTypeKey: 'action', payload: { title: 'Idée' } } as never)],
      ['baselines.capture', () => app.call('baselines.capture', { projectId: p.id, label: 'Ref' })],
      ['projects.update', () => app.call('projects.update', { id: p.id, rev: del.rev, name: 'Nouveau nom' })],
      ['projects.close', () => app.call('projects.close', { id: p.id, rev: del.rev, kind: 'approved', comment: 'Fini' })],
      ['projects.reopen', () => app.call('projects.reopen', { id: p.id, rev: del.rev, reason: 'Besoin' })],
      ['projects.archive', () => app.call('projects.archive', { id: p.id, rev: del.rev })],
      ['projects.unarchive', () => app.call('projects.unarchive', { id: p.id, rev: del.rev })],
      ['projects.migrate', () => app.call('projects.migrate', { id: p.id, rev: del.rev, toVersion: '9.9.9' })],
      ['checklist.add', () => app.call('checklist.add', { itemId: a.id, text: 'Autre' })],
      ['checklist.toggle', () => app.call('checklist.toggle', { id: cl.entries[0]!.id, done: true })],
      ['checklist.addList', () => app.call('checklist.addList', { itemId: a.id, title: 'Autre liste' })],
      ['checklist.renameList', () => app.call('checklist.renameList', { id: cl.lists[0]!.id, title: 'Renommée' })],
      ['checklist.removeList', () => app.call('checklist.removeList', { id: cl.lists[0]!.id })],
      ['checklist.moveList', () => app.call('checklist.moveList', { id: cl.lists[0]!.id, direction: 'down' })],
      ['comment.add', () => app.call('comment.add', { itemId: a.id, text: 'Autre' })],
      ['comment.edit', () => app.call('comment.edit', { id: cm.comments[0]!.id, text: 'Changé' })],
      ['board.createColumn', () => app.call('board.createColumn', { projectId: p.id, viewKey: 'kanban', label: 'Col', rank: 'M' })],
      ['label.create', () => app.call('label.create', { projectId: p.id, name: 'Étiquette', color: 'red' } as never)],
      ['finance.setCapacity', () => app.call('finance.setCapacity', { projectId: p.id, resource: 'Alex', capacity: 3 } as never)],
      ['communications.create', () => app.call('communications.create', { projectId: p.id, title: 'T', subject: 'S', body: 'B' })],
      ['meetings.schedule', () => app.call('meetings.schedule', { projectId: p.id, typeKey: 'reunion', title: 'Point', fields: {} } as never)],
    ];
    for (const [name, run] of cases) {
      const err = await run().then(
        () => null,
        (e: unknown) => e as { code?: string; message?: string },
      );
      expect(err, `${name} doit être refusée`).not.toBeNull();
      expect(err!.message, name).toContain(TRASHED);
    }
    expect(fingerprint(app)).toEqual(before);
    // lectures par identifiant
    expect((await app.call('projects.get', { id: p.id })).project.id).toBe(p.id);
    expect((await app.call('items.list', { projectId: p.id })).length).toBe(2);
    expect((await app.call('history.list', { entityId: p.id })).length).toBeGreaterThan(0);
    expect((await app.call('links.list', { projectId: p.id })).length).toBe(1);
    await app.call('phases.overview', { projectId: p.id });
  });
});

describe('réunions et phases (c)', () => {
  it('écritures de réunion et de phase refusées avec la phrase « supprimé », aucune table écrite', async () => {
    const { p } = await seed();
    const meeting = (await app.call('meetings.schedule', { projectId: p.id, title: 'Point', date: '2026-10-10' })).meeting;
    const ph = await app.call('projects.create', { name: 'Phasé', methodKey: 'builtin.phases' });
    const overview = await app.call('phases.overview', { projectId: ph.id });
    const phaseKey = overview.phases[0]!.key;
    const delM = await app.call('projects.delete', { id: p.id, rev: p.rev });
    const delP = await app.call('projects.delete', { id: ph.id, rev: ph.rev });
    const before = fingerprint(app);
    const cases: Array<[string, () => Promise<unknown>]> = [
      ['meetings.updateNotes', () => app.call('meetings.updateNotes', { meetingId: meeting.id, generalNotes: 'x' })],
      ['meetings.addAgendaPoint', () => app.call('meetings.addAgendaPoint', { meetingId: meeting.id, title: 'Point' })],
      ['meetings.addParticipant', () => app.call('meetings.addParticipant', { meetingId: meeting.id, name: 'Alex' })],
      ['meetings.setMeetingType', () => app.call('meetings.setMeetingType', { meetingId: meeting.id, meetingType: 'copil' })],
      ['meetings.publishMinutes', () => app.call('meetings.publishMinutes', { meetingId: meeting.id })],
      ['phases.plan', () => app.call('phases.plan', { projectId: ph.id, phaseKey, plannedEnd: '2026-12-01' })],
      ['phases.assignRole', () => app.call('phases.assignRole', { projectId: ph.id, roleKey: 'sponsor', person: 'Alex' })],
      ['phases.decide', () => app.call('phases.decide', { projectId: ph.id, rev: delP.rev, phaseKey, kind: 'approved', comment: 'ok' } as never)],
      ['projects.close (étapes)', () => app.call('projects.close', { id: ph.id, rev: delP.rev, kind: 'approved', comment: 'Fini' })],
    ];
    void delM;
    for (const [name, run] of cases) {
      const err = await run().then(
        () => null,
        (e: unknown) => e as { code?: string; message?: string },
      );
      expect(err, `${name} doit être refusée`).not.toBeNull();
      expect(err!.message, name).toContain(TRASHED);
    }
    expect(fingerprint(app)).toEqual(before);
  });
});

describe('documents (c)', () => {
  it('importer un document ou une version, archiver : refusés pendant la suppression, aucune table écrite', async () => {
    const { p } = await seed();
    const file = join(env.root, 'note.txt');
    writeFileSync(file, 'premier texte');
    const doc = await app.call('documents.importFile', { projectId: p.id, typeKey: 'document', sourcePath: file, title: 'Note' });
    const documentId = doc.item.id;
    const next = join(env.root, 'note2.txt');
    writeFileSync(next, 'deuxième texte');
    await app.call('projects.delete', { id: p.id, rev: p.rev });
    const before = fingerprint(app);
    const cases: Array<[string, () => Promise<unknown>]> = [
      ['documents.importFile', () => app.call('documents.importFile', { projectId: p.id, typeKey: 'document', sourcePath: next, title: 'Autre' })],
      ['documents.importVersion', () => app.call('documents.importVersion', { documentId, sourcePath: next })],
      ['documents.setArchived', () => app.call('documents.setArchived', { documentId, archived: true } as never)],
    ];
    for (const [name, run] of cases) {
      const err = await run().then(
        () => null,
        (e: unknown) => e as { code?: string; message?: string },
      );
      expect(err, `${name} doit être refusée`).not.toBeNull();
      expect(err!.message, name).toContain(TRASHED);
    }
    expect(fingerprint(app)).toEqual(before);
  });
});

describe('restaurer un élément (Demande 7)', () => {
  it('items.restore refusé proprement dans un projet supprimé ou clôturé, et pour une carte d’un projet où l’auteur n’écrit pas ; rien d’écrit', async () => {
    const { p, a } = await seed();
    const delItem = await app.call('items.delete', { id: a.id, rev: a.rev });
    const del = await app.call('projects.delete', { id: p.id, rev: p.rev });
    const before = fingerprint(app);
    await expect(app.call('items.restore', { id: a.id, rev: delItem.rev })).rejects.toMatchObject({ message: expect.stringContaining(TRASHED) });
    expect(fingerprint(app)).toEqual(before);
    await app.call('projects.restore', { id: p.id, rev: del.rev });
    const cur = await app.call('projects.get', { id: p.id });
    await app.call('projects.close', { id: p.id, rev: cur.project.rev, kind: 'approved', comment: 'Fini' });
    const closedBefore = fingerprint(app);
    await expect(app.call('items.restore', { id: a.id, rev: delItem.rev })).rejects.toMatchObject({ code: 'FORBIDDEN', message: expect.stringContaining('clôturé ou archivé') });
    expect(fingerprint(app)).toEqual(closedBefore);
  });

  it('en équipe : un compte qui n’écrit pas dans le projet de la carte ne la restaure pas', async () => {
    const { p, a } = await seed();
    const delItem = await app.call('items.delete', { id: a.id, rev: a.rev });
    await app.call('access.enableTeam', { confirm: true });
    const acc = await app.call('access.createAccount', { name: 'Lou' });
    const other = await app.call('projects.create', { name: 'Autre', methodKey: 'builtin.simple' });
    const role = await app.call('access.createRole', { name: 'Écrit ailleurs', fromPreset: 'contributeur' });
    await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: { kind: 'project', projectId: other.id } });
    await app.call('access.selectAccount', { accountId: acc.id });
    const before = fingerprint(app);
    await expect(app.call('items.restore', { id: a.id, rev: delItem.rev })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const now = fingerprint(app);
    for (const t of Object.keys(before)) if (!/^(access_|audit|denials|events)/.test(t)) expect(now[t], t).toEqual(before[t]);
    void p;
  });
});

describe('relevé des documents modifiés hors de l’application (c)', () => {
  // Écriture sans garde « supprimé » dans un fichier non attribué (`documents/service.ts:2651`, `syncOne` : statut seul) :
  // constatée **rouge** (version 2 créée dans le projet supprimé), rangée en `it.fails` — « Demandes » 15. Elle redevient rouge
  // (le test échoue) dès que la garde arrive : retirer alors `.fails`.
  it('Demandes 15 : syncExternal ne crée aucune version dans un projet supprimé', async () => {
    const { p } = await seed();
    const file = join(env.root, 'note.txt');
    writeFileSync(file, 'premier texte');
    const doc = await app.call('documents.importFile', { projectId: p.id, typeKey: 'document', sourcePath: file, title: 'Note' });
    const documentId = doc.item.id;
    const working = (await app.call('documents.pathToOpen', { documentId })).path;
    await app.call('projects.delete', { id: p.id, rev: p.rev });
    writeFileSync(working, 'texte modifié hors de l’application, assez long pour changer la taille et l’empreinte');
    const before = fingerprint(app);
    const changed = await app.call('documents.syncExternal', { documentId }).catch((e: unknown) => e);
    expect(Array.isArray(changed) ? changed : [], 'aucun relevé').toEqual([]);
    expect(fingerprint(app)).toEqual(before);
  });
});

describe('code de projet (d)', () => {
  it('le code d’un projet supprimé reste pris, et la phrase le dit', async () => {
    const { p } = await seed('Alpha', 'AL');
    await app.call('projects.delete', { id: p.id, rev: p.rev });
    await expect(app.call('projects.create', { name: 'Autre', code: 'AL', methodKey: 'builtin.simple' })).rejects.toMatchObject({
      code: 'CONFLICT',
      message: expect.stringContaining('supprimé'),
    });
    const o = await app.call('projects.create', { name: 'Autre', code: 'AM', methodKey: 'builtin.simple' });
    await expect(app.call('projects.update', { id: o.id, rev: o.rev, code: 'AL' })).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('supprimé') });
  });
});

describe('Journal (g)', () => {
  it('événements deleted / restored de genre project, texte fixe, libellés français, auteur nommé', async () => {
    const { p } = await seed('Alpha « secret »', 'AL');
    const del = await app.call('projects.delete', { id: p.id, rev: p.rev });
    await app.call('projects.restore', { id: p.id, rev: del.rev });
    const ev = events(p.id).filter((e) => e.action === 'deleted' || e.action === 'restored');
    expect(ev.map((e) => e.action)).toEqual(['deleted', 'restored']);
    expect(ev.map((e) => JSON.parse(e.data).summary)).toEqual(['Projet supprimé', 'Projet restauré']);
    expect(ev.every((e) => e.actor === 'Testeur')).toBe(true);
    expect(JSON.stringify(ev)).not.toContain('secret');
    const hist = await app.call('history.list', { projectId: p.id, limit: 50 });
    const texts = JSON.stringify(hist);
    expect(texts).toContain('Projet supprimé');
    const src = readFileSync('src/backend/modules/core/projects.ts', 'utf8');
    expect(src).not.toMatch(/\b(unlink|rmSync|rm\(|DELETE FROM)/);
  });
});

describe('droits en équipe (f)', () => {
  async function team() {
    const { p, a } = await seed();
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const accounts: Record<string, string> = {};
    for (const preset of await app.call('access.presets')) {
      const acc = await app.call('access.createAccount', { name: `Compte ${preset.name}` });
      const role = await app.call('access.createRole', { name: `Rôle ${preset.name}`, fromPreset: preset.key });
      const scope = preset.key === 'administrateur' ? WS : { kind: 'project' as const, projectId: p.id };
      await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope });
      accounts[preset.key] = acc.id;
    }
    const as = (key: string) => app.call('access.selectAccount', { accountId: accounts[key]! });
    return { p, a, owner, accounts, as };
  }
  const can = async (projectId: string, method: string) => {
    const mine = await app.call('access.myPermissions', { projectId });
    return /always|granted/.test(mine.capabilities.find((c) => c.method === method)?.decision ?? 'none');
  };

  it('administrateur et Responsable de projet suppriment et restaurent ; Contributeur, Valideur, Observateur : refus sans rien écrire', async () => {
    const { p, as } = await team();
    for (const key of ['administrateur', 'responsable-projet']) {
      await as(key);
      expect(await can(p.id, 'projects.delete')).toBe(true);
      const cur = (await app.call('projects.get', { id: p.id })).project;
      const d = await app.call('projects.delete', { id: p.id, rev: cur.rev });
      expect((await app.call('projects.list', { deleted: 'only' })).map((x) => x.id)).toEqual([p.id]);
      expect(await can(p.id, 'projects.restore')).toBe(true);
      await app.call('projects.restore', { id: p.id, rev: d.rev });
    }
    const before = fingerprint(app);
    for (const key of ['contributeur', 'valideur', 'observateur']) {
      await as(key);
      expect(await can(p.id, 'projects.delete'), key).toBe(false);
      const cur = (await app.call('projects.get', { id: p.id })).project;
      await expect(app.call('projects.delete', { id: p.id, rev: cur.rev })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    }
    // le refus n'a rien écrit hors la trace de refus du journal d'accès
    const after = fingerprint(app);
    for (const t of Object.keys(before)) if (!/^(access_|audit|denials|events)/.test(t)) expect(after[t], t).toEqual(before[t]);
  });

  it('un compte sans le droit de restaurer ne voit pas la liste « supprimés » ; la lecture limitée ne reçoit ni nom ni résumé', async () => {
    const { p, a, as, owner } = await team();
    const cur = (await app.call('projects.get', { id: p.id })).project;
    const d = await app.call('projects.delete', { id: p.id, rev: cur.rev });
    const acc = await app.call('access.createAccount', { name: 'Lecteur partiel' });
    const perms: AccessPermission[] = [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId: a.id } }];
    const role = await app.call('access.createRole', { name: 'Objet', permissions: perms });
    await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
    await app.call('access.selectAccount', { accountId: acc.id });
    expect(JSON.stringify(await app.call('projects.list'))).not.toContain(p.id);
    expect(await app.call('projects.list', { deleted: 'only' })).toEqual([]);
    await as('observateur');
    expect(await app.call('projects.list', { deleted: 'only' })).toEqual([]);
    await as('responsable-projet');
    const only = await app.call('projects.list', { deleted: 'only' });
    expect(only).toHaveLength(1);
    expect(only[0]).toMatchObject({ id: p.id, name: 'Alpha', deletedAt: d.deletedAt });
    await app.call('access.selectAccount', { accountId: owner.id });
  });

  it('lecture limitée (type, objet, règle « @moi ») : projects.delete et projects.restore refusés, rien d’écrit', async () => {
    const { p, a } = await team();
    const before = fingerprint(app);
    const scoped = async (name: string, permissions: AccessPermission[]) => {
      const acc = await app.call('access.createAccount', { name });
      const role = await app.call('access.createRole', { name: `Rôle ${name}`, permissions });
      await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
      return acc.id;
    };
    const ids = [
      await scoped('Par type', [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'action' } }]),
      await scoped('Par objet', [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId: a.id } }]),
      await scoped('Par règle', [{ grant: { kind: 'nature', nature: 'read' }, scope: WS, rule: { op: 'eq', field: 'responsable', value: '@moi' } }]),
    ];
    const afterAccounts = fingerprint(app);
    for (const id of ids) {
      await app.call('access.selectAccount', { accountId: id });
      await expect(app.call('projects.delete', { id: p.id, rev: 1 })).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await expect(app.call('projects.restore', { id: p.id, rev: 1 })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    }
    const drop = (t: string) => /^(access_|audit|denials|events)/.test(t);
    const now = fingerprint(app);
    for (const t of Object.keys(afterAccounts)) if (!drop(t)) expect(now[t], t).toEqual(afterAccounts[t]);
    void before;
  });

  it('supprimer le projet est un geste sur le projet entier (S3a-1b) : « Lecture », « Modification », même avec « Suppression » : non ; le propriétaire : oui', async () => {
    const { p, owner } = await team();
    const w = await app.call('access.createAccount', { name: 'Éditeur' });
    const r = await app.call('access.createAccount', { name: 'Lecteur' });
    const s = await app.call('access.createAccount', { name: 'Supprime' });
    await app.call('access.shareProject', { projectId: p.id, accountId: w.id, level: 'write' });
    await app.call('access.shareProject', { projectId: p.id, accountId: r.id, level: 'read' });
    await app.call('access.shareProject', { projectId: p.id, accountId: s.id, level: 'write' });
    await app.call('access.assign', { accountId: s.id, roleId: 'systeme-suppression', scope: { kind: 'project', projectId: p.id } });
    const before = (await app.call('projects.get', { id: p.id })).project;
    // S3a-1b (perte décidée par la bascule) : ni la Modification ni la Suppression ne suppriment le projet entier. Refusés, rien d'écrit.
    for (const account of [r, w, s]) {
      await app.call('access.selectAccount', { accountId: account.id });
      await expect(app.call('projects.delete', { id: p.id, rev: before.rev }), account.name).rejects.toMatchObject({ code: 'FORBIDDEN' });
      expect((await app.call('projects.get', { id: p.id })).project, account.name).toEqual(before);
    }
    // Le propriétaire du projet (« Partage : Propriétaire », sans autre rôle) le supprime et le restaure.
    await app.call('access.selectAccount', { accountId: owner.id });
    const o = await app.call('access.createAccount', { name: 'Propriétaire' });
    await app.call('access.transferProjectOwner', { projectId: p.id, newOwnerId: o.id, formerAccess: 'none', motif: 'Montage de l’essai' });
    await app.call('access.selectAccount', { accountId: o.id });
    const d = await app.call('projects.delete', { id: p.id, rev: before.rev });
    expect((await app.call('projects.get', { id: p.id })).project.deletedAt).toEqual(expect.any(String));
    await app.call('projects.restore', { id: p.id, rev: d.rev });
    expect((await app.call('projects.get', { id: p.id })).project.deletedAt ?? null).toBeNull();
    await app.call('access.selectAccount', { accountId: owner.id });
  });
});

describe('aucune opération de service ne les appelle (i)', () => {
  it('seul handlers.ts appelle trash/untrash ; le courtier d’extensions les refuse sans que permissions.ts soit touché', () => {
    const src = readFileSync('src/backend/modules/core/handlers.ts', 'utf8');
    expect(src).toMatch(/'projects\.delete'/);
    expect(src).toMatch(/'projects\.restore'/);
    const perms = readFileSync('src/core/extensions/permissions.ts', 'utf8');
    expect(perms).not.toContain('projects.delete');
    expect(perms).not.toContain('projects.restore');
  });
});

describe('aucune suppression, réouverture, sauvegarde (j) (k)', () => {
  it('le dossier partagé est identique avant et après suppression puis restauration', async () => {
    const shared = join(env.root, 'partage');
    mkdirSync(shared, { recursive: true });
    await app.call('documents.setFolder', { folderPath: shared });
    mkdirSync(join(shared, 'sous'), { recursive: true });
    writeFileSync(join(shared, 'note.txt'), 'contenu');
    writeFileSync(join(shared, 'sous', 'autre.txt'), 'autre');
    const tree = (dir: string): string[] =>
      readdirSync(dir).flatMap((n) => {
        const f = join(dir, n);
        return statSync(f).isDirectory() ? tree(f) : [`${f}:${statSync(f).size}:${statSync(f).mtimeMs}`];
      });
    const before = tree(shared).sort();
    const { p } = await seed();
    const d = await app.call('projects.delete', { id: p.id, rev: p.rev });
    await app.call('projects.restore', { id: p.id, rev: d.rev });
    expect(tree(shared).sort()).toEqual(before);
    await app.call('documents.setFolder', { folderPath: null });
  });

  it('l’espace se rouvre avec un projet supprimé ; la sauvegarde restaurée comme copie le garde supprimé', async () => {
    const { p } = await seed();
    const d = await app.call('projects.delete', { id: p.id, rev: p.rev });
    const dir = join(env.workspacesDir, 'ws');
    const archive = join(env.root, 'sauvegarde.posbackup');
    await app.call('backup.create', { destination: archive, password: 'Mot-de-passe-solide-1' });
    const copy = await app.call('backup.restore', { path: archive, directory: join(env.root, 'copie'), copy: {}, password: 'Mot-de-passe-solide-1' });
    await app.call('workspace.open', { directory: copy.directory });
    expect((await app.call('projects.list', { deleted: 'only' })).map((x) => x.id)).toEqual([p.id]);
    expect(await app.call('projects.list')).toEqual([]);
    expect((await app.call('items.list', { projectId: p.id })).length).toBe(2);
    await app.call('workspace.open', { directory: dir });
    expect((await app.call('projects.get', { id: p.id })).project.deletedAt).toBe(d.deletedAt);
  });
});
