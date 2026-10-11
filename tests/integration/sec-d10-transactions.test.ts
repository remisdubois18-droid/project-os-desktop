/**
 * CH-80 / SEC-01, constat D-10 (niveau session) : `WorkspaceSession.tx()` imbriqué ouvre un savepoint
 * (via `Db.transaction`), jamais un passage à vide : l'échec intérieur rattrapé n'annule que les
 * écritures intérieures — ni notifications ni lignes d'historique ne survivent de l'écriture annulée.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ChangeNotice } from '../../src/core/contracts/entities';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
beforeEach(() => {
  env = testEnv();
});
afterEach(() => env.cleanup());

describe('transactions imbriquées de session (D-10)', () => {
  it('échec intérieur rattrapé : écritures et notifications intérieures annulées, extérieures validées', async () => {
    const a = env.makeApp();
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'A'), name: 'Espace' });
    const s = a.requireSession();
    const notices: ChangeNotice[][] = [];
    s.onChange((n) => notices.push(n));
    s.tx(() => {
      s.record({ projectId: null, entityKind: 'workspace', entityId: s.info.id, action: 'outer.1' });
      try {
        s.tx(() => {
          s.record({ projectId: null, entityKind: 'workspace', entityId: s.info.id, action: 'inner.annulee' });
          throw new Error('panne intérieure');
        });
      } catch {
        /* rattrapée : la transaction extérieure continue */
      }
      s.record({ projectId: null, entityKind: 'workspace', entityId: s.info.id, action: 'outer.2' });
    });
    const actions = s.db.all<{ action: string }>(`SELECT action FROM events ORDER BY seq`).map((r) => r.action);
    expect(actions).toContain('outer.1');
    expect(actions).toContain('outer.2');
    expect(actions).not.toContain('inner.annulee');
    // Aucune notification pour l'écriture annulée.
    const actionsNotified = notices.flat().map((n) => n.action);
    expect(actionsNotified).not.toContain('inner.annulee');
    expect(actionsNotified.sort()).toEqual(['outer.1', 'outer.2']);
  });

  it('échec intérieur non rattrapé : tout est annulé (comportement inchangé)', async () => {
    const a = env.makeApp();
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'A'), name: 'Espace' });
    const s = a.requireSession();
    expect(() =>
      s.tx(() => {
        s.record({ projectId: null, entityKind: 'workspace', entityId: s.info.id, action: 'outer.perdue' });
        s.tx(() => {
          throw new Error('panne');
        });
      }),
    ).toThrow('panne');
    expect(s.db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE action = 'outer.perdue'`)?.n).toBe(0);
  });
});
