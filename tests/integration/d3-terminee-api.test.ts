/**
 * D3-CARTE-TERMINEE, étape 2 — API réelle (UC-15, UC-37, UC-42) : `items.setDone` pose ou retire la marque « Terminé »
 * d'une carte sans étapes, en valeur absolue, sans toucher à `rev`, `updatedAt` ni `updatedBy` ; droits, Journal, comptes,
 * lecture partielle, export, relance, migration de méthode.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { decryptPayload } from '../../src/backend/modules/backup/crypto';
import { DESIGNATED_WRITES } from '../../src/core/access/partial-write';
import { findPreset } from '../../src/core/access/presets';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { journalActionText } from '../../src/core/journal/action-labels';
import { isCanonicalInstant } from '../../src/core/domain/item-done';
import { describeItemEvent } from '../../src/renderer/features/projects/history-text';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let board: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  board = (await app.call('projects.create', { name: 'Tableau', methodKey: 'builtin.board' })).id;
});
afterEach(() => env.cleanup());

const card = (title: string, pid = board) => app.call('items.create', { projectId: pid, typeKey: 'carte', title });
const events = (id: string) => app.call('history.list', { entityId: id });
const WS = { kind: 'workspace' } as const;

describe('items.setDone : cocher et décocher', () => {
  it('pose un instant canonique ; rev, updatedAt, updatedBy inchangés ; items.get et items.list le rendent', async () => {
    const c = await card('Une carte');
    const out = await app.call('items.setDone', { id: c.id, done: true });
    expect(isCanonicalInstant(out.doneAt)).toBe(true);
    expect(out).toMatchObject({ id: c.id, rev: c.rev, updatedAt: c.updatedAt, updatedBy: c.updatedBy, rank: c.rank });
    expect((await app.call('items.get', { id: c.id })).doneAt).toBe(out.doneAt);
    expect((await app.call('items.list', { projectId: board })).find((i) => i.id === c.id)!.doneAt).toBe(out.doneAt);
    const off = await app.call('items.setDone', { id: c.id, done: false });
    expect(off.doneAt).toBeUndefined();
    expect(off).toMatchObject({ rev: c.rev, updatedAt: c.updatedAt, updatedBy: c.updatedBy });
    expect((await app.call('items.list', { projectId: board })).find((i) => i.id === c.id)!.doneAt).toBeUndefined();
  });

  it('valeur identique : aucune écriture, aucun événement ; double envoi : un seul événement', async () => {
    const c = await card('Une carte');
    expect((await events(c.id)).map((e) => e.action)).toEqual(['created']);
    await app.call('items.setDone', { id: c.id, done: false });
    expect((await events(c.id)).map((e) => e.action)).toEqual(['created']);
    const first = await app.call('items.setDone', { id: c.id, done: true });
    const second = await app.call('items.setDone', { id: c.id, done: true });
    expect(second.doneAt).toBe(first.doneAt);
    expect((await events(c.id)).map((e) => e.action)).toEqual(['done_checked', 'created']);
    await app.call('items.setDone', { id: c.id, done: false });
    await app.call('items.setDone', { id: c.id, done: false });
    expect((await events(c.id)).map((e) => e.action)).toEqual(['done_unchecked', 'done_checked', 'created']);
  });
});

describe('items.setDone : refus en français, rien d’écrit', () => {
  it('type à étapes, carte supprimée, inconnue, projet clôturé puis archivé', async () => {
    const simple = (await app.call('projects.create', { name: 'Étapes', methodKey: 'builtin.simple' })).id;
    const a = await app.call('items.create', { projectId: simple, typeKey: 'action', title: 'Action' });
    const e = await app.call('items.setDone', { id: a.id, done: true }).catch((x) => x);
    expect(e).toMatchObject({ code: 'VALIDATION' });
    expect(e.message).toMatch(/étapes/);
    expect(e.message).not.toMatch(/workflow|done|transition/i);
    expect((await app.call('items.get', { id: a.id })).doneAt).toBeUndefined();
    expect((await events(a.id)).map((x) => x.action)).toEqual(['created']);

    const gone = await card('Supprimée');
    await app.call('items.delete', { id: gone.id, rev: gone.rev });
    await expect(app.call('items.setDone', { id: gone.id, done: true })).rejects.toMatchObject({ code: 'IMMUTABLE', message: 'Cet élément est supprimé.' });
    await expect(app.call('items.setDone', { id: 'inconnu', done: true })).rejects.toMatchObject({ code: 'NOT_FOUND' });

    const c = await card('Carte');
    const closed = await app.call('projects.close', { id: board, rev: (await app.call('projects.get', { id: board })).project.rev, kind: 'approved', comment: 'Essai' });
    const refused = async () => {
      const x = await app.call('items.setDone', { id: c.id, done: true }).catch((y) => y);
      expect(x).toMatchObject({ code: 'FORBIDDEN' });
      expect(x.message).toMatch(/clôturé ou archivé/);
    };
    await refused();
    await app.call('projects.archive', { id: board, rev: closed.rev });
    await refused();
    expect((await app.call('items.get', { id: c.id })).doneAt).toBeUndefined();
    expect((await events(c.id)).map((x) => x.action)).toEqual(['created']);
  });

  it('opération forgée : carte d’un autre projet sans droit, identifiants hostiles', async () => {
    const c = await card('Carte');
    for (const id of ['', 'x'.repeat(65)]) await expect(app.call('items.setDone', { id, done: true })).rejects.toMatchObject({ code: 'VALIDATION' });
    for (const id of ['../x', '..\\x', 'x'.repeat(64), 'a\0b']) await expect(app.call('items.setDone', { id, done: true }), JSON.stringify(id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(app.call('items.setDone', { id: c.id, done: 'oui' } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('items.setDone', { id: c.id } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('items.setDone', { id: c.id, done: true, extra: 1 } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await app.call('items.get', { id: c.id })).doneAt).toBeUndefined();
    expect((await events(c.id)).map((x) => x.action)).toEqual(['created']);
  });
});

describe('la marque survit aux autres écritures (fiche ouverte ailleurs)', () => {
  it('items.update avec l’ancienne révision réussit et ne remet pas la marque à zéro ; delete puis restore, reorder la gardent', async () => {
    const c = await card('Carte');
    const done = await app.call('items.setDone', { id: c.id, done: true });
    const updated = await app.call('items.update', { id: c.id, rev: c.rev, title: 'Titre modifié' });
    expect(updated).toMatchObject({ title: 'Titre modifié', doneAt: done.doneAt });
    const reordered = await app.call('items.reorder', { id: c.id, rank: 'zzzzzzzz' });
    expect(reordered.doneAt).toBe(done.doneAt);
    const deleted = await app.call('items.delete', { id: c.id, rev: updated.rev });
    expect(deleted.doneAt).toBe(done.doneAt);
    const restored = await app.call('items.restore', { id: c.id, rev: deleted.rev });
    expect(restored).toMatchObject({ doneAt: done.doneAt, deletedAt: null });
  });
});

describe('Journal (UC-37)', () => {
  it('un geste, une ligne : la phrase dit l’ancien et le nouvel état, sans changes ni champ technique', async () => {
    const c = await card('Titre secret du projet');
    await app.call('items.setDone', { id: c.id, done: true });
    await app.call('items.setDone', { id: c.id, done: false });
    const [off, on] = await events(c.id);
    expect(on).toMatchObject({ action: 'done_checked', entityKind: 'item', entityId: c.id, changes: [], data: { ref: c.ref, summary: `${c.ref} : case « Terminé » cochée (non → oui)` } });
    expect(off).toMatchObject({ action: 'done_unchecked', changes: [], data: { ref: c.ref, summary: `${c.ref} : case « Terminé » décochée (oui → non)` } });
    expect(Object.keys(on!.data as object).sort()).toEqual(['ref', 'summary']);
    expect(JSON.stringify([on, off])).not.toContain('Titre secret');
    expect(journalActionText('done_checked', 'item')).toBe('Case « Terminé » cochée');
    expect(journalActionText('done_unchecked', 'item')).toBe('Case « Terminé » décochée');
    const method = await app.call('methods.get', { key: 'builtin.board', version: '1.0.0' });
    const type = method.definition.objectTypes.find((t) => t.key === 'carte');
    expect(describeItemEvent(on!, type, method, 'carte')).toBe(`${c.ref} : case « Terminé » cochée (non → oui)`);
    // Journal de l'espace et activité du portefeuille : libellé français, jamais l'action brute.
    const journal = await app.call('history.list', { projectId: board, limit: 50 });
    expect(journal.some((e) => e.action === 'done_checked' && e.actorName)).toBe(true);
    const row = (await app.call('portfolio.overview', { today: '2026-10-28' })).rows.find((r) => r.projectId === board)!;
    expect(row.lastActivity?.summary).not.toMatch(/done_/);
  });
});

describe('comptes : liste des projets et portefeuille', () => {
  it('projects.list : les cartes cochées sont « terminées », plus « sans catégorie », sans double compte', async () => {
    const [a, b] = [await card('a'), await card('b')];
    await card('c');
    const before = (await app.call('projects.list')).find((p) => p.id === board)!.counts;
    expect(before).toMatchObject({ total: 3, done: 0, none: 3 });
    await app.call('items.setDone', { id: a.id, done: true });
    await app.call('items.setDone', { id: b.id, done: true });
    const after = (await app.call('projects.list')).find((p) => p.id === board)!.counts;
    expect(after).toMatchObject({ total: 3, done: 2, none: 1, todo: 0, active: 0, cancelled: 0 });
  });

  it('portefeuille : mêmes retards et même avancement que le cockpit pour les mêmes cartes', async () => {
    const draft = await app.call('methods.createDraft', { from: { key: 'builtin.board', version: '1.0.0' }, key: 'test.d3', name: 'Essai D3' });
    const def = structuredClone(draft.definition) as MethodDefinition;
    const t = def.objectTypes.find((x) => x.key === 'carte')!;
    t.fields = [...t.fields, { key: 'echeance', label: 'Échéance', type: 'date' }];
    t.roles = { ...t.roles, due: 'echeance' };
    await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
    await app.call('methods.publish', { key: draft.key, version: draft.version });
    const pid = (await app.call('projects.create', { name: 'Avec échéances', methodKey: 'test.d3' })).id;
    const mk = (title: string) => app.call('items.create', { projectId: pid, typeKey: 'carte', title, fields: { echeance: '2020-01-01' } });
    const [a, , c] = [await mk('a'), await mk('b'), await mk('c')];
    await app.call('items.setDone', { id: a.id, done: true });
    const row = async () => (await app.call('portfolio.overview', { today: '2026-10-28' })).rows.find((r) => r.projectId === pid)!;
    const r1 = await row();
    expect(r1.overdue.applicable && r1.overdue.value.map((x: { ref: string }) => x.ref).sort()).toEqual(['C-2', 'C-3']);
    expect(r1.progress).toMatchObject({ applicable: true, value: { counted: 3, done: 1 } });
    await app.call('items.setDone', { id: c.id, done: true });
    const r2 = await row();
    expect(r2.overdue.applicable && r2.overdue.value.map((x: { ref: string }) => x.ref)).toEqual(['C-2']);
    expect(r2.progress).toMatchObject({ value: { counted: 3, done: 2 } });
  });
});

describe('droits en équipe (Q5)', () => {
  it('administrateur, Contributeur et Responsable de projet cochent ; Valideur et Observateur refusés ; lecture partielle refusée par défaut', async () => {
    const team = env.makeApp({ settingsDir: join(env.root, 'reglages-eq'), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: 'Camille', secrets: new MemorySecretStore() });
    try {
      await team.call('workspace.create', { directory: join(env.root, 'espaces', 'eq'), name: 'Équipe' });
      const pid = (await team.call('projects.create', { name: 'Alpha', methodKey: 'builtin.board' })).id;
      const c = await team.call('items.create', { projectId: pid, typeKey: 'carte', title: 'une' });
      const camille = (await team.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
      const accounts: Record<string, string> = {};
      for (const [name, preset] of [['Cora', 'contributeur'], ['Resp', 'responsable-projet'], ['Val', 'valideur'], ['Obs', 'observateur']] as const) {
        await team.call('access.selectAccount', { accountId: camille.id });
        const acc = await team.call('access.createAccount', { name });
        const role = await team.call('access.createRole', { name: `${preset} (${name})`, permissions: [...findPreset(preset)!.permissions] as AccessPermission[] });
        await team.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
        accounts[name] = acc.id;
      }
      const as = (name: string) => team.call('access.selectAccount', { accountId: accounts[name]! });
      const state = async () => (await team.call('items.get', { id: c.id })).doneAt;

      await team.call('access.selectAccount', { accountId: camille.id });
      await expect(team.call('items.setDone', { id: c.id, done: true })).resolves.toMatchObject({ id: c.id });
      await expect(team.call('items.setDone', { id: c.id, done: false })).resolves.toMatchObject({ id: c.id });
      for (const name of ['Cora', 'Resp']) {
        await as(name);
        await expect(team.call('items.setDone', { id: c.id, done: true }), name).resolves.toMatchObject({ id: c.id });
        expect(await state()).toBeDefined();
        await expect(team.call('items.setDone', { id: c.id, done: false }), name).resolves.toMatchObject({ id: c.id });
      }
      for (const name of ['Val', 'Obs']) {
        await as(name);
        await expect(team.call('items.setDone', { id: c.id, done: true }), name).rejects.toMatchObject({ code: 'FORBIDDEN' });
        expect(await state()).toBeUndefined();
      }
      // Lecture partielle : action désignée seulement ; la nouvelle écriture n'y figure pas (refus par défaut).
      expect(DESIGNATED_WRITES.has('items.setDone')).toBe(false);
      await team.call('access.selectAccount', { accountId: camille.id });
      const tia = await team.call('access.createAccount', { name: 'Tia' });
      const role = await team.call('access.createRole', {
        name: 'Rôle Tia',
        permissions: [
          { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId: c.id } },
          { grant: { kind: 'capability', method: 'items.transition' }, scope: { kind: 'object', objectId: c.id } },
        ],
      });
      await team.call('access.selectAccount', { accountId: camille.id });
      await team.call('access.assign', { accountId: tia.id, roleId: role.id, scope: WS });
      await team.call('access.selectAccount', { accountId: tia.id });
      await expect(team.call('items.setDone', { id: c.id, done: true })).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await team.call('access.selectAccount', { accountId: camille.id });
      expect(await state()).toBeUndefined();
      expect((await team.call('history.list', { entityId: c.id })).filter((e) => e.action.startsWith('done_')).length).toBe(6);
    } finally {
      team.dispose();
    }
  }, 60_000);
});

describe('lecture partielle et résumé d’événement (leçon 1)', () => {
  it('un compte qui ne lit pas la carte ne voit ni sa référence ni son titre dans l’activité ni dans l’historique', async () => {
    const lue = await card('Carte lue');
    const secrete = await card('Titre SECRET-CARTE');
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const acc = await app.call('access.createAccount', { name: 'Tia' });
    const role = await app.call('access.createRole', {
      name: 'Rôle Tia',
      permissions: [
        { grant: { kind: 'group', group: 'portfolio', nature: 'read' }, scope: WS },
        { grant: { kind: 'group', group: 'history', nature: 'read' }, scope: { kind: 'project', projectId: board } },
        { grant: { kind: 'capability', method: 'projects.get' }, scope: { kind: 'project', projectId: board } },
        { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId: lue.id } },
      ],
    });
    await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
    await app.call('items.setDone', { id: secrete.id, done: true });
    const summaryOf = async () => (await app.call('portfolio.overview', { today: '2026-10-20' })).rows.find((r) => r.projectId === board)!.lastActivity?.summary ?? '';
    expect(await summaryOf()).toContain(secrete.ref); // le propriétaire lit tout
    await app.call('access.selectAccount', { accountId: acc.id });
    const seen = await summaryOf();
    expect(seen).not.toContain(secrete.ref);
    expect(seen).not.toContain('SECRET-CARTE');
    const history = JSON.stringify(await app.call('history.list', { projectId: board, limit: 50 }));
    expect(history).not.toContain('SECRET-CARTE');
    expect(history).not.toContain('done_checked');
    await app.call('access.selectAccount', { accountId: owner.id });
    expect(JSON.stringify(await app.call('history.list', { projectId: board, limit: 50 }))).toContain('done_checked');
  }, 60_000);
});

describe('export, relance, migration de méthode', () => {
  it('l’export garde la marque ; un espace fermé puis rouvert la garde', async () => {
    const [a, b] = [await card('a'), await card('b')];
    const done = await app.call('items.setDone', { id: a.id, done: true });
    const dest = join(env.root, 'export.json');
    await app.call('backup.exportData', { destination: dest, password: 'mot-de-passe-de-test' });
    const doc = JSON.parse((await decryptPayload(dest, { password: 'mot-de-passe-de-test' })).plain.toString('utf8'));
    const items = doc.items as Item[];
    expect(items.find((i) => i.id === a.id)!.doneAt).toBe(done.doneAt);
    expect(items.find((i) => i.id === b.id)!.doneAt).toBeUndefined();
    app.dispose();
    const app2 = env.makeApp();
    await app2.call('workspace.open', { directory: join(env.workspacesDir, 'ws') });
    expect((await app2.call('items.get', { id: a.id })).doneAt).toBe(done.doneAt);
    app = app2;
  });

  it('migration de méthode (UC-14) : la marque est ignorée sur un type à étapes, sans être effacée, et retrouvée au retour', async () => {
    const c = await card('Carte');
    const done = await app.call('items.setDone', { id: c.id, done: true });
    const draft = await app.call('methods.createDraft', { from: { key: 'builtin.board', version: '1.0.0' }, key: 'test.d3.etapes', name: 'Avec étapes' });
    const simple = (await app.call('methods.get', { key: 'builtin.simple', version: '1.3.0' })).definition as MethodDefinition;
    const def = structuredClone(draft.definition) as MethodDefinition;
    def.workflows = [structuredClone(simple.workflows.find((w) => w.key === 'action')!)];
    def.objectTypes.find((t) => t.key === 'carte')!.workflow = 'action';
    await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
    const withFlow = await app.call('methods.publish', { key: draft.key, version: draft.version });
    const p0 = (await app.call('projects.get', { id: board })).project;
    await app.call('projects.migrate', { id: board, rev: p0.rev, toVersion: withFlow.version, toKey: 'test.d3.etapes', acceptDataLoss: true });
    const migrated = await app.call('items.get', { id: c.id });
    expect(migrated.doneAt).toBe(done.doneAt); // conservée en base
    expect(migrated.state).toBe('a_faire');
    const counts = (await app.call('projects.list')).find((p) => p.id === board)!.counts;
    expect(counts).toMatchObject({ done: 0, todo: 1 }); // mais sans effet : le type a des étapes
    await expect(app.call('items.setDone', { id: c.id, done: false })).rejects.toMatchObject({ code: 'VALIDATION' });
  }, 60_000);
});

describe('sens inverse de la migration (UC-14) et opérations de service', () => {
  it('constat : une carte à l’étape finale migrée vers un type sans étapes redevient ouverte, sans marque ni avertissement', async () => {
    const pid = (await app.call('projects.create', { name: 'Étapes', methodKey: 'builtin.simple' })).id;
    const a = await app.call('items.create', { projectId: pid, typeKey: 'action', title: 'Action' });
    await app.call('items.transition', { id: a.id, rev: a.rev, to: 'en_cours' });
    const now = await app.call('items.get', { id: a.id });
    await app.call('items.transition', { id: a.id, rev: now.rev, to: 'terminee' });
    const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.d3.libre', name: 'Sans étapes' });
    const def = structuredClone(draft.definition) as MethodDefinition;
    delete (def.objectTypes.find((t) => t.key === 'action') as { workflow?: string }).workflow;
    def.workflows = def.workflows.filter((w) => w.key !== 'action');
    await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
    const free = await app.call('methods.publish', { key: draft.key, version: draft.version });
    const p0 = (await app.call('projects.get', { id: pid })).project;
    await app.call('projects.migrate', { id: pid, rev: p0.rev, toVersion: free.version, toKey: 'test.d3.libre', acceptDataLoss: true });
    const after = await app.call('items.get', { id: a.id });
    expect(after.state).toBeNull();
    expect(after.doneAt).toBeUndefined();
    expect((await app.call('projects.list')).find((p) => p.id === pid)!.counts).toMatchObject({ done: 0, none: 1 });
  }, 60_000);

  it('aucune opération de service (connecteur, import, extension, assistant) n’appelle items.setDone', () => {
    const root = join(__dirname, '../../src/backend/modules');
    const files: string[] = [];
    const walk = (d: string) => {
      for (const f of readdirSync(d)) {
        const p = join(d, f);
        if (statSync(p).isDirectory()) walk(p);
        else if (p.endsWith('.ts')) files.push(p);
      }
    };
    for (const m of ['connectors', 'imports', 'extensions', 'providers', 'proposals']) {
      try {
        walk(join(root, m));
      } catch {
        /* module absent */
      }
    }
    expect(files.length).toBeGreaterThan(5);
    expect(files.filter((f) => /setDone/.test(readFileSync(f, 'utf8')))).toEqual([]);
  });
});
