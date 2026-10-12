/**
 * CH-80 / SEC-01, constat B-17 : le journal local de synchronisation (`sync.journal`) ne présente que
 * les opérations propres au poste **du compte choisi** — en attente, refusées, locales — jamais celles
 * d'un autre compte. Les lignes sans compte (divergences, dépôts, file) sont des lignes
 * opérationnelles du poste : conservées.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
beforeEach(() => {
  env = testEnv();
});
afterEach(() => env.cleanup());

interface Acc {
  id: string;
  name: string;
}

const AT = '2026-01-01T00:00:00.000Z';

/** Ligne du journal local (`sync_ops`), injectée comme le ferait le crochet de capture. */
function op(a: BackendApp, id: string, state: string, reason: string | null, acc: Acc): void {
  a.requireSession().db.run(
    `INSERT INTO sync_ops (id, method, params, created_ids, base_revs, account_id, account_name, at, state, reason, transactions, updated_at)
     VALUES (?, 'items.create', NULL, '[]', '{}', ?, ?, ?, ?, ?, 1, ?)`,
    id,
    acc.id,
    acc.name,
    AT,
    state,
    reason,
    AT,
  );
}

describe('journal de synchronisation filtré par compte (B-17)', () => {
  it('seules les opérations du compte choisi sont présentées ; comptages inclus', async () => {
    const a = env.makeApp();
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'A'), name: 'Espace' });
    const owner = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
    const other = (await a.call('access.createAccount', { name: 'Second compte' })) as Acc;

    op(a, 'op-A-attente', 'pending', null, owner);
    op(a, 'op-B-attente', 'pending', null, other);
    op(a, 'op-A-locale', 'local', 'not-registered', owner);
    op(a, 'op-B-refusee', 'refused', null, other);
    // Échec d'application d'une écriture signée de l'autre compte : une opération d'autrui, jamais montrée
    // au compte choisi — elle n'apparaît que lorsque son compte est sélectionné. Forme écrite depuis
    // `sync.0015` (CH-99) : `account_id` porté à l'écriture.
    a.requireSession().db.run(
      `INSERT INTO sync_received (id, point_seq, method, account_name, account_id, outcome, error, received_at)
       VALUES ('rec-B', 42, 'items.create', ?, ?, 'failed', ?, ?)`,
      other.name,
      other.id,
      JSON.stringify({ code: 'CONFLICT', message: 'conflit' }),
      AT,
    );

    // Compte A choisi : seules ses opérations.
    const jA = await a.call('sync.journal', {});
    expect(jA.entries.map((e) => e.id).sort()).toEqual(['op-A-attente', 'op-A-locale']);
    expect(jA.counts.pending).toBe(1);
    expect(jA.counts.local).toBe(1);
    expect(jA.counts.refused).toBe(0);
    expect(jA.entries.every((e) => e.accountName === owner.name)).toBe(true);
    expect(jA.received.failed).toEqual([]);

    // Compte B choisi : seules les siennes, A n'apparaît plus ; son échec reçu devient visible.
    await a.call('access.selectAccount', { accountId: other.id });
    const jB = await a.call('sync.journal', {});
    expect(jB.entries.map((e) => e.id).sort()).toEqual(['op-B-attente', 'op-B-refusee']);
    expect(jB.counts.pending).toBe(1);
    expect(jB.counts.local).toBe(0);
    expect(jB.counts.refused).toBe(1);
    expect(jB.received.failed.map((f) => f.id)).toEqual(['rec-B']);
    // L'identifiant du compte auteur est exposé par le contrat du journal (CH-99).
    expect(jB.received.failed[0]).toMatchObject({ accountId: other.id, accountName: other.name });
  });

  it('deux comptes homonymes (même nom, identifiants distincts) : journaux séparés par account_id (CH-99)', async () => {
    const a = env.makeApp();
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'A'), name: 'Espace' });
    const owner = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
    const second = (await a.call('access.createAccount', { name: 'Homonyme' })) as Acc;
    // Collision assumée possible hors de la garde de `createAccount` (créations concurrentes reçues du point) :
    // le propriétaire est renommé au même nom que « second » — deux comptes, un seul nom. L'état `access` est
    // gardé en mémoire (`load()`) : un choix vers l'autre compte puis retour l'invalide, et `syncActor` recharge
    // le propriétaire renommé comme acteur.
    a.requireSession().db.run('UPDATE access_accounts SET name = ? WHERE id = ?', second.name, owner.id);
    await a.call('access.selectAccount', { accountId: second.id });
    await a.call('access.selectAccount', { accountId: owner.id });

    const received = (id: string, pointSeq: number, acc: { id: string | null; name: string }) =>
      a.requireSession().db.run(
        `INSERT INTO sync_received (id, point_seq, method, account_name, account_id, outcome, error, received_at)
         VALUES (?, ?, 'items.create', ?, ?, 'failed', ?, ?)`,
        id,
        pointSeq,
        acc.name,
        acc.id,
        JSON.stringify({ code: 'CONFLICT', message: `refus de ${id}` }),
        AT,
      );
    // Une écriture reçue de chaque homonyme (identifiant porté à l'écriture), plus une ligne ancienne non
    // remplie (identifiant NULL : le repli documenté par le nom la montre aux deux homonymes).
    received('rec-A', 40, { id: owner.id, name: second.name });
    received('rec-B', 41, { id: second.id, name: second.name });
    received('rec-ancienne', 42, { id: null, name: second.name });
    // Ligne ancienne d'un nom sans compte choisi correspondant : montrée à personne.
    received('rec-introuvable', 43, { id: null, name: 'Ancien nom' });

    // Premier homonyme choisi : sa ligne, et la ligne ancienne au nom correspondant — jamais celle de l'autre.
    const jA = await a.call('sync.journal', {});
    expect(jA.received.failed.map((f) => f.id)).toEqual(['rec-A', 'rec-ancienne']);
    expect(jA.received.failed.map((f) => f.accountId)).toEqual([owner.id, null]);

    // Second homonyme : la sienne, même repli pour la ligne ancienne ; rien de l'autre compte.
    await a.call('access.selectAccount', { accountId: second.id });
    const jB = await a.call('sync.journal', {});
    expect(jB.received.failed.map((f) => f.id)).toEqual(['rec-B', 'rec-ancienne']);
    expect(jB.received.failed.map((f) => f.accountId)).toEqual([second.id, null]);
  });
});
