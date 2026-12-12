/**
 * Doc-B3 (mandat D-288 ; constat hors tranche de doc-b2, UC-42) — relevé automatique des fichiers modifiés (`retour` : ouverture
 * de l'onglet Documents, retour dans la fenêtre), espace individuel (D-313 : `permissionFor` permet tout). La demande explicite
 * (« Vérifier les fichiers modifiés ») part aussi, le noyau décide.
 *
 * `call` simulé (environnement `node`, sans pont) : `documents.syncExternal` ; la vraie `permissionFor` est exercée.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { syncExternalChanges } from '../../src/renderer/features/documents/DocumentsTab';

const call = vi.hoisted(() => vi.fn());
vi.mock('../../src/renderer/api/client', async (importOriginal) => ({ ...(await importOriginal<object>()), call }));

const shown: string[] = [];
const toast = { success: (t: string) => void shown.push(t), info: (t: string) => void shown.push(t), error: (t: string) => void shown.push(t) };

/** Réponses du noyau. */
function noyau() {
  call.mockImplementation(async (method: string) => {
    if (method === 'documents.syncExternal') return [];
    throw new Error(`appel inattendu : ${method}`);
  });
}

beforeEach(() => {
  call.mockReset();
  shown.length = 0;
});

describe('Doc-B3 — relevé automatique', () => {
  it('espace individuel : relevé automatique comme avant, sans aucune lecture de droits', async () => {
    noyau();
    await syncExternalChanges('p1', 'retour', toast);
    expect(call.mock.calls).toEqual([['documents.syncExternal', { projectId: 'p1', automatic: true }]]);
  });

  it('« Vérifier les fichiers modifiés » (demande) : jamais filtré par l’écran, le noyau décide', async () => {
    noyau();
    await syncExternalChanges('p1', 'demande', toast);
    expect(call.mock.calls).toEqual([['documents.syncExternal', { projectId: 'p1' }]]);
  });
});
