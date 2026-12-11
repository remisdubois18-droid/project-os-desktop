/**
 * Doc-B3 (mandat D-288 ; constat hors tranche de doc-b2, UC-42) — relevé automatique des fichiers modifiés (`retour` : ouverture
 * de l'onglet Documents, retour dans la fenêtre) selon le droit du compte, lu **sans trace** (`permissionFor`, garde reprise à
 * la ligne près du commit SD `cb6a028d9`, accord PA-4). En espace d'équipe, un compte qui ne peut pas relever le projet
 * (« non » ou « selon l'élément ») n'appelle pas `documents.syncExternal` : aucun refus inscrit au Journal. La demande
 * explicite (« Vérifier les fichiers modifiés ») est inchangée : elle part, le noyau décide.
 *
 * `call` simulé (environnement `node`, sans pont) : `access.status`, `access.myPermissions` et `documents.syncExternal` ;
 * la vraie lecture des droits (`permissionFor`) est exercée.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { syncExternalChanges } from '../../src/renderer/features/documents/DocumentsTab';

const call = vi.hoisted(() => vi.fn());
vi.mock('../../src/renderer/api/client', async (importOriginal) => ({ ...(await importOriginal<object>()), call }));

type Decision = 'always' | 'granted' | 'partial' | 'denied' | null;
const shown: string[] = [];
const toast = { success: (t: string) => void shown.push(t), info: (t: string) => void shown.push(t), error: (t: string) => void shown.push(t) };

/** Réponses du noyau : espace d'équipe (ou non), décision sur `documents.syncExternal` pour le compte courant. */
function noyau(team: boolean, decision: Decision) {
  call.mockImplementation(async (method: string) => {
    if (method === 'access.status') return team ? { team: true, currentAccount: { id: 'lou' } } : { team: false, currentAccount: null };
    if (method === 'access.myPermissions') return { account: { id: 'lou' }, capabilities: decision ? [{ method: 'documents.syncExternal', decision }] : [] };
    if (method === 'documents.syncExternal') return [];
    throw new Error(`appel inattendu : ${method}`);
  });
}
const relevés = () => call.mock.calls.filter(([m]) => m === 'documents.syncExternal');

beforeEach(() => {
  call.mockReset();
  shown.length = 0;
});

describe('Doc-B3 — relevé automatique selon le droit du compte', () => {
  it('équipe, droit « non » ou « selon l’élément » : aucun appel de relevé, rien affiché', async () => {
    for (const d of ['denied', 'partial', null] as Decision[]) {
      call.mockReset();
      noyau(true, d);
      await syncExternalChanges('p1', 'retour', toast);
      expect(relevés(), String(d)).toEqual([]);
      expect(call.mock.calls.map(([m]) => m)).toEqual(['access.status', 'access.myPermissions']);
    }
    expect(shown).toEqual([]);
  });

  it('équipe, droit « oui » ; espace personnel : relevé automatique comme avant', async () => {
    noyau(true, 'granted');
    await syncExternalChanges('p1', 'retour', toast);
    expect(relevés()).toEqual([['documents.syncExternal', { projectId: 'p1', automatic: true }]]);
    call.mockReset();
    noyau(false, null);
    await syncExternalChanges('p1', 'retour', toast);
    expect(relevés()).toEqual([['documents.syncExternal', { projectId: 'p1', automatic: true }]]);
  });

  it('« Vérifier les fichiers modifiés » (demande) : jamais filtré par l’écran, le noyau décide', async () => {
    noyau(true, 'denied');
    await syncExternalChanges('p1', 'demande', toast);
    expect(call.mock.calls).toEqual([['documents.syncExternal', { projectId: 'p1' }]]);
  });
});
