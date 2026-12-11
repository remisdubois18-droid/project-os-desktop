/**
 * Onglet « Documents » : relevé des fichiers modifiés hors application (relecture croisée du 2026-10-16, constat 3).
 * Le retour dans l'application (ouverture de l'onglet, fenêtre qui reprend le focus) déclenche un relevé automatique,
 * `automatic: true` : le service peut ne pas relire une copie dont l'identité n'a pas bougé. Le bouton « Vérifier les
 * fichiers modifiés » est une demande de la personne : sans `automatic`, chaque copie est relue en entier, et l'absence
 * de modification est annoncée. Avant correctif, les deux passaient le même paramètre `{ projectId }`.
 *
 * `call` simulé (environnement `node`, sans pont) ; le branchement de l'effet et du bouton se lit dans
 * `DocumentsTab.tsx` (aucun rendu interactif dans ce harnais) : les deux passent par `syncExternalChanges`.
 * Doc-B3 : le relevé `retour` lit d'abord le droit sans trace (`permissionFor`), simulé ici à « oui » ; le refus selon le droit
 * est éprouvé par `mandat-doc-b3-releve.test.ts`.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../src/renderer/api/client';
import { syncExternalChanges } from '../../src/renderer/features/documents/DocumentsTab';

const call = vi.hoisted(() => vi.fn());
vi.mock('../../src/renderer/api/client', async (importOriginal) => ({ ...(await importOriginal<object>()), call }));
vi.mock('../../src/renderer/components/permissions', async (importOriginal) => ({ ...(await importOriginal<object>()), permissionFor: async () => 'yes' }));

function toasts() {
  const shown: [string, string][] = [];
  return {
    shown,
    toast: {
      success: (t: string) => void shown.push(['success', t]),
      info: (t: string) => void shown.push(['info', t]),
      error: (t: string) => void shown.push(['error', t]),
    },
  };
}

beforeEach(() => call.mockReset());

describe('relevé des fichiers modifiés hors application (onglet Documents)', () => {
  it('retour dans l’application : relevé automatique ; versions annoncées ; rien à annoncer s’il n’y a rien', async () => {
    const t = toasts();
    call.mockResolvedValueOnce([{ documentId: 'd1', ref: 'N-1', version: 2 }]);
    await syncExternalChanges('p1', 'retour', t.toast);
    call.mockResolvedValueOnce([]);
    await syncExternalChanges('p1', 'retour', t.toast);
    expect(call.mock.calls).toEqual([
      ['documents.syncExternal', { projectId: 'p1', automatic: true }],
      ['documents.syncExternal', { projectId: 'p1', automatic: true }],
    ]);
    expect(t.shown).toEqual([['success', 'N-1 : modification hors application enregistrée comme version 2']]);
  });

  it('« Vérifier les fichiers modifiés » : demande explicite (octets relus) ; l’absence de modification est annoncée', async () => {
    const t = toasts();
    call.mockResolvedValueOnce([]);
    await syncExternalChanges('p1', 'demande', t.toast);
    call.mockResolvedValueOnce([{ documentId: 'd1', ref: 'N-1', version: 3 }]);
    await syncExternalChanges('p1', 'demande', t.toast);
    expect(call.mock.calls).toEqual([
      ['documents.syncExternal', { projectId: 'p1' }],
      ['documents.syncExternal', { projectId: 'p1' }],
    ]);
    expect(t.shown).toEqual([
      ['info', 'Vérification faite : aucune nouvelle version enregistrée. Une copie encore ouverte ou verrouillée dans l’éditeur du poste n’a pas pu être relue : fermez-la, puis relancez la vérification.'],
      ['success', 'N-1 : modification hors application enregistrée comme version 3'],
    ]);
  });

  it('refus du relevé : message du service affiché tel quel', async () => {
    const t = toasts();
    call.mockRejectedValueOnce(new ApiError('UNSUPPORTED', 'Un document n’a pas été relevé — N-2 « Carnet » : lecteur absent.'));
    await syncExternalChanges('p1', 'demande', t.toast);
    expect(t.shown).toEqual([['error', 'Un document n’a pas été relevé — N-2 « Carnet » : lecteur absent.']]);
  });
});
