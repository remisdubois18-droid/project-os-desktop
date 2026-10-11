/**
 * CH-80 / SEC-01, constat B-18 : une écriture faite au nom d'une opération de service
 * (`runServiceOperation`) porte le compte **de l'opération** — auteur de l'historique, acteur signalé
 * au crochet de capture — et non le compte actif du poste au moment de l'écriture. `journalCallEnd`
 * préserve le compte de l'opération qui a écrit la ligne `sync_ops` : le compte choisi en fin d'appel
 * ne l'écrase jamais.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { CaptureHook, CaptureTransaction } from '../../src/backend/modules/types';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
beforeEach(() => {
  env = testEnv();
});
afterEach(() => env.cleanup());

const AT = '2026-01-01T00:00:00.000Z';

async function team(): Promise<{ a: BackendApp; owner: { id: string; name: string }; other: { id: string; name: string } }> {
  const a = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'A'), name: 'Espace' });
  const owner = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
  const other = (await a.call('access.createAccount', { name: 'Autre compte' })) as { id: string; name: string };
  return { a, owner, other };
}

describe('attribution des écritures de service (B-18)', () => {
  it('historique et capture portent le compte de l’opération, pas le compte choisi', async () => {
    const { a, owner, other } = await team();
    // Compte choisi basculé sur un autre compte pendant que l'opération de service reste liée à A.
    await a.call('access.selectAccount', { accountId: other.id });
    const s = a.requireSession();
    const captured: CaptureTransaction['actor'][] = [];
    const prev = s.captureHook;
    s.captureHook = { onTransaction: (tx) => captured.push(tx.actor) } as CaptureHook;
    try {
      s.runServiceOperation({ kind: 'import', operationId: 'op-svc-1', accountId: owner.id, accountName: owner.name }, () => {
        expect(s.actor).toEqual({ id: owner.id, name: owner.name });
        s.tx(() => s.record({ projectId: null, entityKind: 'workspace', entityId: s.info.id, action: 'service.write' }));
      });
    } finally {
      s.captureHook = prev;
    }
    // Acteur signalé au crochet de capture : le compte de l'opération.
    expect(captured).toEqual([{ id: owner.id, name: owner.name }]);
    // Auteur inscrit à l'historique : le compte de l'opération, jamais le compte choisi.
    const ev = s.db.get<{ actor_id: string; actor_name: string }>(`SELECT actor_id, actor_name FROM events ORDER BY seq DESC LIMIT 1`);
    expect(ev).toEqual({ actor_id: owner.id, actor_name: owner.name });
    // Hors de l'opération : le compte choisi redevient l'acteur.
    expect(s.actor).toEqual({ id: other.id, name: other.name });
  });

  it('journalCallEnd préserve le compte de la ligne sync_ops', async () => {
    const { a, owner, other } = await team();
    const s = a.requireSession();
    s.db.run(
      `INSERT INTO sync_ops (id, method, params, created_ids, base_revs, account_id, account_name, at, state, transactions, updated_at)
       VALUES ('op-service', 'items.create', NULL, '[]', '{}', ?, ?, ?, 'open', 1, ?)`,
      owner.id,
      owner.name,
      AT,
      AT,
    );
    const hook = s.captureHook;
    expect(hook?.onCallEnd).toBeDefined();
    // Fin d'appel signalée alors que le compte choisi est un autre : le compte de l'opération fait foi.
    await a.call('access.selectAccount', { accountId: other.id });
    hook!.onCallEnd!({
      operationId: 'op-service',
      method: 'items.create',
      params: null,
      uncaptured: null,
      replayed: false,
      ok: true,
      error: null,
      transactions: 1,
      createdIds: [],
      actor: { id: other.id, name: other.name },
      session: s,
    });
    const row = s.db.get<{ account_id: string; account_name: string }>(`SELECT account_id, account_name FROM sync_ops WHERE id = 'op-service'`);
    expect(row).toEqual({ account_id: owner.id, account_name: owner.name });
  });
});
