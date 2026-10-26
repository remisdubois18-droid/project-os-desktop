/**
 * REP-IMP, mécanisme générique « journaliser sous » et garde de l'appel direct (décision d'ORCH du 2026-10-26, garde-fous
 * (i) à (vi)). Le gestionnaire d'une méthode locale (`imports.execute`, chemin du poste) déclare, avant d'écrire,
 * l'opération réplicable qui la remplace dans le journal (`imports.apply`, plan converti).
 * - (i) seule une méthode du **même module**, **capturable** et dont les paramètres passent **son** schéma peut être
 *   substituée ; une seule substitution, avant toute écriture, par l'appel de premier niveau, jamais pendant un rejeu ;
 * - (iv) un appel direct (écran, appel imbriqué) de la méthode interne de rejeu est refusé ; le rejeu du module `sync` passe.
 */
import { describe, expect, it } from 'vitest';
import { ApiDispatcher } from '../../src/backend/api/dispatcher';
import type { ReplayRequest } from '../../src/backend/modules/types';
import { currentCall, journalUnder, type OperationState } from '../../src/backend/workspace/call-context';

const applyParams = (over: Record<string, unknown> = {}) => ({
  batchId: 'lot-1',
  target: { projectId: 'projet-1' },
  typeKey: 'action',
  source: { name: 'tickets.csv', sha256: null, size: 12, encoding: 'utf-8', delimiter: ';' },
  settings: {},
  decisionConfirmation: null,
  rows: [{ index: 0, line: 2, outcome: 'created', title: 'Premier', message: null, itemId: null, itemRef: null, write: { decision: 'create', title: 'Premier', fields: {}, steps: [], sourceLabel: 'tickets.csv, ligne 2', externalKey: null, externalSource: null, rev: null } }],
  ...over,
});
const executeParams = { target: { projectId: 'projet-1' }, sourcePath: '/home/camille/tickets.csv', typeKey: 'action', fingerprint: 'empreinte' };

interface Ended {
  method: string;
  params: unknown;
  uncaptured: string | null;
}

/** Répartiteur à deux modules : `imports` (déclaré) et `items` (non déclaré). */
function setup(execute: (op: OperationState) => unknown) {
  const d = new ApiDispatcher();
  d.setCapturePolicy({ declaredModules: ['imports'], uncaptured: [], external: [] });
  const ended: Ended[] = [];
  d.setOperationEnd((op) => ended.push({ method: op.method, params: op.params, uncaptured: op.uncaptured }));
  const applied: unknown[] = [];
  d.register(
    {
      'imports.execute': () => {
        const op = currentCall()!.operation!;
        const out = execute(op);
        op.transactions += 1; // l'écriture vient après la déclaration ; la fin d'appel n'est signalée que si l'appel a écrit
        return out;
      },
      'imports.apply': (p: unknown) => {
        const op = currentCall()!.operation!;
        op.transactions += 1;
        applied.push(p);
        return null;
      },
      'imports.exportReport': () => null,
    } as never,
    { module: 'imports' },
  );
  d.register({ 'items.create': () => null } as never, { module: 'items' });
  return { d, ended, applied };
}

describe('journaliser sous : substitution de l’opération journalisée', () => {
  it('l’opération signalée au crochet est imports.apply (méthode et paramètres convertis), capturable, sans le chemin', async () => {
    const { d, ended } = setup(() => {
      journalUnder('imports.apply', applyParams());
      return null;
    });
    const r = await d.invoke('imports.execute', executeParams);
    expect(r.ok).toBe(true);
    expect(ended).toHaveLength(1);
    expect(ended[0]!.method).toBe('imports.apply');
    expect(ended[0]!.uncaptured).toBeNull();
    expect(JSON.stringify(ended[0]!.params)).not.toContain('sourcePath');
    expect(JSON.stringify(ended[0]!.params)).not.toContain('/home/camille');
  });

  it('sans déclaration, l’appel reste local (chemin du poste)', async () => {
    const { d, ended } = setup(() => null);
    expect((await d.invoke('imports.execute', executeParams)).ok).toBe(true);
    expect(ended[0]).toMatchObject({ method: 'imports.execute', uncaptured: 'local-path' });
  });

  it('(i) une méthode d’un autre module est refusée', async () => {
    let caught: unknown;
    const { d } = setup(() => {
      try {
        journalUnder('items.create', { projectId: 'p', typeKey: 'action', title: 'x' });
      } catch (e) {
        caught = e;
      }
      return null;
    });
    await d.invoke('imports.execute', executeParams);
    expect((caught as Error | undefined)?.message).toMatch(/même module/);
  });

  it('(i) des paramètres qui ne passent pas le schéma de la méthode substituée sont refusés', async () => {
    let caught: unknown;
    const { d, ended } = setup(() => {
      try {
        journalUnder('imports.apply', applyParams({ rows: [] }));
      } catch (e) {
        caught = e;
      }
      return null;
    });
    await d.invoke('imports.execute', executeParams);
    expect((caught as Error | undefined)?.message).toMatch(/paramètres/i);
    expect(ended[0]!.method).toBe('imports.execute');
  });

  it('(i) une méthode substituée non capturable (chemin local dans ses paramètres) est refusée', async () => {
    let caught: unknown;
    const { d } = setup(() => {
      try {
        journalUnder('imports.exportReport', { id: 'lot-1', targetPath: '/tmp/x.txt' });
      } catch (e) {
        caught = e;
      }
      return null;
    });
    await d.invoke('imports.execute', executeParams);
    expect((caught as Error | undefined)?.message).toMatch(/capt/i);
  });

  it('(i) une méthode inconnue est refusée', async () => {
    let caught: unknown;
    const { d } = setup(() => {
      try {
        journalUnder('imports.inconnue', {});
      } catch (e) {
        caught = e;
      }
      return null;
    });
    await d.invoke('imports.execute', executeParams);
    expect(caught).toBeInstanceOf(Error);
  });

  it('une seule substitution par opération, et jamais après une écriture', async () => {
    const errors: string[] = [];
    const { d } = setup((op) => {
      journalUnder('imports.apply', applyParams());
      try {
        journalUnder('imports.apply', applyParams({ batchId: 'lot-2' }));
      } catch (e) {
        errors.push((e as Error).message);
      }
      return op.id;
    });
    await d.invoke('imports.execute', executeParams);
    expect(errors).toHaveLength(1);
  });

  it('une substitution après une transaction validée est refusée (le journal porte déjà l’ancien nom)', async () => {
    let caught: unknown;
    const d = new ApiDispatcher();
    d.setCapturePolicy({ declaredModules: ['imports'], uncaptured: [], external: [] });
    d.register(
      {
        'imports.execute': () => {
          currentCall()!.operation!.transactions = 1;
          try {
            journalUnder('imports.apply', applyParams());
          } catch (e) {
            caught = e;
          }
          return null;
        },
        'imports.apply': () => null,
      } as never,
      { module: 'imports' },
    );
    await d.invoke('imports.execute', executeParams);
    expect(caught).toBeInstanceOf(Error);
  });

  it('hors d’un appel d’API, ou depuis un appel imbriqué, la déclaration est refusée', async () => {
    expect(() => journalUnder('imports.apply', applyParams())).toThrow();
    let caught: unknown;
    const d = new ApiDispatcher();
    d.setCapturePolicy({ declaredModules: ['imports'], uncaptured: [], external: [] });
    d.register(
      {
        'imports.execute': async () => {
          await d.invoke('imports.list', { projectId: 'projet-1' });
          return null;
        },
        'imports.list': () => {
          try {
            journalUnder('imports.apply', applyParams());
          } catch (e) {
            caught = e;
          }
          return [];
        },
        'imports.apply': () => null,
      } as never,
      { module: 'imports' },
    );
    await d.invoke('imports.execute', executeParams);
    expect(caught).toBeInstanceOf(Error);
  });

  it('pendant un rejeu, la déclaration est refusée (le rejeu ne se re-journalise pas sous un autre nom)', async () => {
    let caught: unknown;
    const d = new ApiDispatcher();
    d.setCapturePolicy({ declaredModules: ['imports'], uncaptured: [], external: [] });
    d.register(
      {
        'imports.apply': () => {
          try {
            journalUnder('imports.apply', applyParams({ batchId: 'lot-3' }));
          } catch (e) {
            caught = e;
          }
          return null;
        },
      } as never,
      { module: 'imports' },
    );
    const replay: ReplayRequest = { id: 'op-1', method: 'imports.apply', params: applyParams(), createdIds: [], accountId: 'c1', accountName: 'Camille' } as ReplayRequest;
    expect((await d.replay(replay)).ok).toBe(true);
    expect(caught).toBeInstanceOf(Error);
  });
});

describe('(iv) appel direct de la méthode interne de rejeu', () => {
  it('un appel d’écran est refusé (FORBIDDEN) sans atteindre le gestionnaire', async () => {
    const { d, applied } = setup(() => null);
    const r = await d.invoke('imports.apply', applyParams());
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe('FORBIDDEN');
    expect(applied).toHaveLength(0);
  });

  it('un appel imbriqué depuis un gestionnaire est refusé', async () => {
    let nested: Awaited<ReturnType<ApiDispatcher['invoke']>> | undefined;
    const { d, applied } = setup(() => null);
    d.register(
      {
        'imports.list': async () => {
          nested = await d.invoke('imports.apply', applyParams());
          return [];
        },
      } as never,
      { module: 'imports', override: true },
    );
    await d.invoke('imports.list', { projectId: 'projet-1' });
    expect(nested?.ok).toBe(false);
    expect(applied).toHaveLength(0);
  });

  it('le rejeu du module sync (dispatcher.replay) atteint le gestionnaire', async () => {
    const { d, applied } = setup(() => null);
    const replay = { id: 'op-2', method: 'imports.apply', params: applyParams(), createdIds: [], accountId: 'c1', accountName: 'Camille' } as ReplayRequest;
    const r = await d.replay(replay);
    expect(r.ok).toBe(true);
    expect(applied).toHaveLength(1);
  });
});
