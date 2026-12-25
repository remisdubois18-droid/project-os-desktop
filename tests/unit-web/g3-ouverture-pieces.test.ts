/**
 * Lot G3 de l'audit du 17/12/2026 : ouverture d'une pièce depuis un écran sans bouton « Afficher dans le dossier » (pièces de
 * carte et de réunion, copie invitée, diapositives, modèle).
 *
 * - SEC-R01 : un type non ouvrable est montré dans son dossier (annoncé), jamais confié au système ni refusé par un message qui
 *   renvoie à un bouton absent.
 * - SEC-N17 : une pièce reçue est préparée (marque, contenu actif) ; avec contenu actif, l'avis décide ; « Ne pas ouvrir »
 *   n'ouvre rien. D'où vient un modèle, la partie locale le sait : l'écran ne le lui dit pas.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const S = vi.hoisted(() => ({ calls: [] as { method: string; params: unknown }[], activeContent: [] as string[], confirm: true, asked: 0 }));
vi.mock('../../src/renderer/api/client', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../src/renderer/api/client')>();
  return {
    ...real,
    call: async (method: string, params: unknown) => {
      S.calls.push({ method, params });
      if (method === 'documents.prepareFileOpen') return { path: (params as { path: string }).path, protectedView: true, activeContent: S.activeContent };
      return null;
    },
  };
});
vi.mock('../../src/renderer/components/confirm-dialog', () => ({
  askConfirm: async () => {
    S.asked += 1;
    return S.confirm;
  },
}));

import { openReceivedFile, receivedOpenNotice } from '../../src/renderer/components/open-received';
import { NOT_OPENABLE_SHOWN } from '../../src/core/documents/program-files';

const methods = () => S.calls.map((c) => c.method);
beforeEach(() => {
  S.calls = [];
  S.activeContent = [];
  S.confirm = true;
  S.asked = 0;
});

describe('lot G3 : ouverture d’une pièce', () => {
  it.each(['C:\\espace\\files\\meetings\\page.html', 'C:\\espace\\files\\cards\\archive.7z', '/espace/files/cards/dessin.svg', '/espace/files/cards/aide.chm', '/espace/files/cards/image.iso'])('SEC-R01 : %s est montré dans son dossier, jamais ouvert ; ATQ-03 : marqué d’abord', async (path) => {
    const outcome = await openReceivedFile(path);
    expect(outcome).toBe('shown');
    // ATQ-03 : la marque « venu d'Internet » est posée (préparation) AVANT que le fichier soit montré dans l'explorateur.
    expect(methods()).toEqual(['documents.prepareFileOpen', 'shell.showItemInFolder']);
    expect(S.calls[0]!.params).toEqual({ path });
    expect(S.calls[1]!.params).toEqual({ path });
    expect(receivedOpenNotice(outcome)).toBe(NOT_OPENABLE_SHOWN);
  });

  it('SEC-N17 : pièce ordinaire préparée puis ouverte, sans avis ni annonce', async () => {
    const outcome = await openReceivedFile('/espace/files/cards/cr.docx');
    expect(outcome).toBe('opened');
    expect(methods()).toEqual(['documents.prepareFileOpen', 'shell.openPath']);
    expect(S.asked).toBe(0);
    expect(receivedOpenNotice(outcome)).toBe('');
  });

  it('SEC-N17 : contenu actif → avis ; « Ne pas ouvrir » n’ouvre rien, « Ouvrir quand même » ouvre', async () => {
    S.activeContent = ['Macros (word/vbaProject.bin) : du code que l’application qui ouvre le fichier peut exécuter.'];
    S.confirm = false;
    expect(await openReceivedFile('/espace/files/meetings/a.docm')).toBe('cancelled');
    expect(methods()).toEqual(['documents.prepareFileOpen']);
    S.calls = [];
    S.confirm = true;
    expect(await openReceivedFile('/espace/files/meetings/a.docm')).toBe('opened');
    expect(methods()).toEqual(['documents.prepareFileOpen', 'shell.openPath']);
    expect(S.asked).toBe(2);
  });

  it('modèle : la partie locale décide de la marque et de l’avis, l’écran ne lui dit rien ; type non ouvrable montré dans son dossier', async () => {
    expect(await openReceivedFile('/espace/files/documents/modeles/m.docx')).toBe('opened');
    expect(methods()).toEqual(['documents.prepareFileOpen', 'shell.openPath']);
    expect(S.calls[0]!.params).toEqual({ path: '/espace/files/documents/modeles/m.docx' });
    S.calls = [];
    expect(await openReceivedFile('/espace/files/documents/modeles/m.xml')).toBe('shown');
    expect(methods()).toEqual(['documents.prepareFileOpen', 'shell.showItemInFolder']);
  });
});
