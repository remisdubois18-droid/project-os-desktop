/**
 * Dossier partagé et opérations en plusieurs étapes (D-314, D-490), délais réduits : un serveur muet ne retient ni la file ni le début d'une
 * opération ; à l'intérieur, un seul silence l'annule en entier ; un serveur lent mais vivant la laisse finir.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BatchGate } from '../../src/backend/app/batch-gate';
import { sharedFolders } from '../../src/backend/shared/folders';
import { SHARED_FOLDER_RULES } from '../../src/backend/shared/rules';
import { launchHere } from '../../src/backend/shared/runner';
import type { WorkspaceSession } from '../../src/backend/workspace/session';
import type { ApiResponse } from '../../src/core/contracts/api';
import { PartageMuet } from '../helpers/partage-muet';

const rules = { ...SHARED_FOLDER_RULES };
let partage: PartageMuet;
let porte: BatchGate;
let journal: string[];

beforeEach(() => {
  // 3 s par fichier et 5 s de silence, au dixième.
  Object.assign(SHARED_FOLDER_RULES, { batchMs: 500, beforeBatchMs: 80, probeMs: 500, reachableForMs: 0, unreachableForMs: 60_000 });
  partage = new PartageMuet('/partage');
  sharedFolders.useProgram(partage.launch);
  journal = [];
  const session = { beginBatch: () => journal.push('ouvre'), commitBatch: () => journal.push('valide'), abortBatch: () => journal.push('annule') } as unknown as WorkspaceSession;
  porte = new BatchGate(() => session);
});
afterEach(() => {
  sharedFolders.useProgram(launchHere);
  Object.assign(SHARED_FOLDER_RULES, rules);
});

const ok = (data: unknown = null): ApiResponse => ({ ok: true, data }) as ApiResponse;
const ouvre = async () => {
  let id = '';
  await porte.run('batch.begin', undefined, async () => ok((id = porte.begin().id)));
  return id;
};
/** Un appel qui range un document dans le dossier partagé. */
const range = (lot?: string, silenceMs = 30_000) =>
  porte.run('documents.importOne', lot, async () => {
    await sharedFolders.ask('A', '/partage', 'touch', { path: '/partage' }, { silenceMs });
    return ok();
  });
const duree = async (work: () => Promise<unknown>) => {
  const debut = Date.now();
  await work();
  return Date.now() - debut;
};

describe('serveur lent', () => {
  it('une série de cinq documents, à 3 s par fichier, réussit alors qu’elle dure trois fois le silence toléré', async () => {
    // Au cinquième ici : l'écart entre un fichier et le silence toléré doit tenir sur une machine chargée.
    SHARED_FOLDER_RULES.batchMs = 1_000;
    partage.delaiMs = 600;
    const lot = await ouvre();
    const total = await duree(async () => {
      for (let i = 0; i < 5; i++) expect(await range(lot)).toMatchObject({ ok: true });
    });
    porte.commit(lot);
    expect(total).toBeGreaterThan(SHARED_FOLDER_RULES.batchMs * 2);
    expect(journal).toEqual(['ouvre', 'valide']);
  });
});

describe('serveur muet', () => {
  it('un appel qui l’attend sort de la file : une opération ailleurs s’ouvre et finit ; l’appel revient ensuite', async () => {
    partage.muet = true;
    const attend = range().catch((e: Error) => e);
    await new Promise((done) => setTimeout(done, 20));
    // Le contrôle d'avant l'opération, borné, puis l'opération elle-même.
    expect(await duree(async () => porte.commit(await ouvre()))).toBeLessThan(300);
    expect(journal).toEqual(['ouvre', 'valide']);
    sharedFolders.stopAll();
    expect(await attend).toMatchObject({ details: { reason: 'notReachable' } });
  });

  it('dans l’opération : un seul silence, puis tout est annulé et les appels suivants sont refusés sans attendre', async () => {
    const lot = await ouvre();
    await range(lot);
    partage.muet = true;
    expect(await duree(() => range(lot).catch(() => undefined))).toBeLessThan(SHARED_FOLDER_RULES.batchMs + 200);
    expect(journal).toEqual(['ouvre', 'annule']);
    expect(await duree(async () => expect(await range(lot)).toMatchObject({ ok: false, error: { code: 'CONFLICT' } }))).toBeLessThan(50);
  });

  it('muet avant l’opération : les gestes y sont refusés sans attendre', async () => {
    partage.muet = true;
    await range(undefined, 100).catch(() => undefined);
    const lot = await ouvre();
    expect(await duree(() => range(lot).catch(() => undefined))).toBeLessThan(50);
  });
});
