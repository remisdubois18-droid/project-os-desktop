/**
 * Écran du point rendu en entier (`SyncPage`, rendu statique, API simulée) :
 * - MC35-KR-1 : l'avertissement « Écart avec le point » est affiché par la page quand le journal a un échec reçu ;
 * - MC35-K-E6 : champ « Empreinte du certificat du point » dans la configuration et le déménagement ; empreinte épinglée
 *   affichée, avec « Retirer l'empreinte » (MC35-K-E8) ;
 * - MC32-K-3 : titulaire non confirmé annoncé dans la section du jeton.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { SyncJournal, SyncStatus } from '../../src/core/contracts/api/sync';

const PIN = 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90';
const state: { status: SyncStatus; journal: SyncJournal } = {
  status: {
    available: true,
    reason: null,
    point: { url: 'https://point.exemple', profile: 'serveur-local', destination: 'hors de ce poste', updatedAt: '2026-10-02T12:00:00.000Z', updatedBy: 'Camille', certificateSha256: PIN },
    token: 'ok',
    node: { state: 'registered', node: 'N1', since: null, tokenAccountId: null },
    clockOffsetMs: null,
    pointIdKnown: true,
    status: 'simulated',
    statusLabel: 'testé sur serveur simulé',
  },
  journal: {
    counts: { applied: 0, pending: 0, refused: 0, local: 0, interrupted: 0 },
    entries: [],
    received: { applied: 0, failed: [{ id: 'o1', method: 'items.create', accountName: 'Camille', accountId: 'acc-1', pointSeq: 7, error: { code: 'CONFLICT', message: 'Refus du module.' } }] },
    divergences: [],
    lastSeq: 7,
  } as unknown as SyncJournal,
};

vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<typeof import('../../src/renderer/api/client')>()),
  call: (method: string) =>
    method === 'sync.status'
      ? state.status
      : method === 'sync.journal'
        ? state.journal
        : method === 'access.myPermissions'
          ? { capabilities: [{ method: 'sync.movePoint', decision: 'granted', label: 'Déménager le point' }, { method: 'sync.leave', decision: 'granted', label: 'Quitter' }] }
          // `ConflictsSection` lit `access.accounts` avec `.catch` (S1 des conflits) : le vrai `call` rend une promesse ; ici les
          // lectures sont synchrones (`useQuery` simulé), la liste vide porte donc un `catch` qui la rend telle quelle.
          : Object.assign([], { catch: () => [] }),
}));
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fn: () => unknown) => ({ data: fn(), error: null, loading: false, reload: () => undefined }),
}));
vi.mock('../../src/renderer/components/toast', () => ({ useToast: () => ({ show: () => undefined, push: () => undefined }) }));

describe('écran du point rendu en entier', () => {
  it('écart avec le point, champ de l’empreinte (configuration et déménagement), empreinte épinglée, titulaire non confirmé', async () => {
    const { SyncPage } = await import('../../src/renderer/features/sync/SyncPage');
    const html = renderToStaticMarkup(createElement(SyncPage));
    expect(html).toContain('Écart avec le point');
    expect(html).toContain('items.create — Camille (numéro 7 au point) : Refus du module.');
    expect(html.match(/Empreinte du certificat du point \(facultatif\)/g)?.length).toBe(2);
    expect(html).toContain('A1:B2:C3:D4');
    expect(html).toContain('Retirer l’empreinte');
    expect(html).toContain('Aucune empreinte à la nouvelle adresse');
    expect(html).toContain('Titulaire du jeton non confirmé par le point');
  });
});

describe('MC36-KE-1 : paramètres des actions de l’empreinte', () => {
  it('« Retirer l’empreinte » garde l’adresse et le profil ; déménagement : saisie, case cochée → `null`, champ vide → absent', async () => {
    const { moveCertificateParam, removePinParams } = await import('../../src/renderer/features/sync/CertificateField');
    expect(removePinParams({ url: 'https://point.exemple', profile: 'serveur-local' })).toEqual({ url: 'https://point.exemple', profile: 'serveur-local', certificateSha256: null });
    expect(moveCertificateParam('', false)).toEqual({});
    expect(moveCertificateParam('  ', true)).toEqual({ certificateSha256: null });
    expect(moveCertificateParam(PIN.toUpperCase().match(/.{2}/g)!.join(':'), true)).toEqual({ certificateSha256: PIN });
    expect(moveCertificateParam('illisible', false)).toBe(false);
  });
});
