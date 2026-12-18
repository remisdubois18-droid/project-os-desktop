/**
 * D-428, lot 3 : capture et rejeu retirés. Les méthodes internes (`REPLAY_ONLY_METHODS`, anciennes méthodes de rejeu) ne sont
 * plus appelées par aucun chemin ; le répartiteur refuse toujours leur appel direct (écran ou appel imbriqué), sans atteindre
 * le gestionnaire : l'acceptation humaine d'un aperçu ne se contourne pas par une méthode appelable.
 * Remplace `dispatcher-journaliser-sous.test.ts` (mécanisme « journaliser sous » retiré).
 */
import { describe, expect, it } from 'vitest';
import { ApiDispatcher } from '../../src/backend/api/dispatcher';
import { REPLAY_ONLY_METHODS } from '../../src/core/contracts/capture';

const applyParams = () => ({
  batchId: 'lot-1',
  target: { projectId: 'projet-1' },
  typeKey: 'action',
  source: { name: 'tickets.csv', sha256: null, size: 12, encoding: 'utf-8', delimiter: ';' },
  settings: {},
  decisionConfirmation: null,
  rows: [{ index: 0, line: 2, outcome: 'created', title: 'Premier', message: null, itemId: null, itemRef: null, write: { decision: 'create', title: 'Premier', fields: {}, steps: [], sourceLabel: 'tickets.csv, ligne 2', externalKey: null, externalSource: null, rev: null } }],
});

function setup() {
  const d = new ApiDispatcher();
  const applied: unknown[] = [];
  d.register({ 'imports.apply': (p: unknown) => (applied.push(p), null), 'imports.exportReport': () => null } as never, { module: 'imports' });
  return { d, applied };
}

describe('méthodes internes : appel direct refusé', () => {
  it('la liste des méthodes internes contient toujours `imports.apply`', () => {
    expect(REPLAY_ONLY_METHODS).toContain('imports.apply');
  });

  it('un appel d’écran est refusé (FORBIDDEN) sans atteindre le gestionnaire', async () => {
    const { d, applied } = setup();
    const r = await d.invoke('imports.apply', applyParams());
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe('FORBIDDEN');
    expect(applied).toHaveLength(0);
  });

  it('un appel imbriqué depuis un gestionnaire est refusé', async () => {
    let nested: Awaited<ReturnType<ApiDispatcher['invoke']>> | undefined;
    const { d, applied } = setup();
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
});
