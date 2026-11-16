/**
 * D233-RECEPTION-SIGNAL (UC-42, UC-26), relance 1 : le bandeau « Versions non posées ou non vérifiées » de la carte « Fichiers »,
 * rendu par l'écran du point en entier (`SyncPage`, rendu statique, API simulée, sur le modèle de `sync-page-empreinte`) :
 * - `notPlaced: 1` et `unverified: 2` : rôle `note` nommé, le `<strong>` porte la première ligne, un `li` la seconde ;
 * - `unverified: 1` seul : le `<strong>` porte la phrase « non vérifiée », aucune liste ;
 * - rien de compté : aucun bandeau.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { SyncFilesSummary, SyncJournal, SyncStatus } from '../../src/core/contracts/api/sync';

const FILES: SyncFilesSummary = { at: '2026-11-16T10:00:00.000Z', deposited: 0, received: 0, materialized: 0, pending: 0, missing: 0, denied: 0, altered: 0 };
const state: { status: SyncStatus; journal: SyncJournal } = {
  status: {
    available: true,
    reason: null,
    point: { url: 'https://point.exemple', profile: 'serveur-local', destination: 'hors de ce poste', updatedAt: '2026-10-02T12:00:00.000Z', updatedBy: 'Camille', certificateSha256: null },
    token: 'ok',
    node: { state: 'registered', node: 'N1', since: null, tokenAccountId: null },
    clockOffsetMs: null,
    pointIdKnown: true,
    status: 'simulated',
    statusLabel: 'testé sur serveur simulé',
    files: FILES,
  } as SyncStatus,
  journal: {
    counts: { applied: 0, pending: 0, refused: 0, local: 0, interrupted: 0 },
    entries: [],
    received: { applied: 0, failed: [] },
    divergences: [],
    lastSeq: 0,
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
          ? { capabilities: [] }
          : Object.assign([], { catch: () => [] }),
}));
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fn: () => unknown) => ({ data: fn(), error: null, loading: false, reload: () => undefined }),
}));
vi.mock('../../src/renderer/components/toast', () => ({ useToast: () => ({ show: () => undefined, push: () => undefined }) }));

async function render(files: SyncFilesSummary): Promise<string> {
  state.status = { ...state.status, files };
  const { SyncPage } = await import('../../src/renderer/features/sync/SyncPage');
  return renderToStaticMarkup(createElement(SyncPage));
}
/** Le bandeau seul (`role="note"` nommé ; d'autres notes existent sur la page) : de sa balise ouvrante à sa fin. */
function banner(html: string): string {
  const start = html.indexOf('role="note" aria-label="Versions non posées ou non vérifiées"');
  expect(start).toBeGreaterThan(-1);
  const open = html.lastIndexOf('<div', start);
  return html.slice(open, html.indexOf('</div>', start) + '</div>'.length);
}

describe('D233 : bandeau des versions non posées ou non vérifiées', () => {
  it('une non posée et deux non vérifiées : rôle note nommé, première ligne en gras, seconde en liste', async () => {
    const b = banner(await render({ ...FILES, notPlaced: 1, unverified: 2 }));
    expect(b).toContain('role="note" aria-label="Versions non posées ou non vérifiées"');
    expect(b).toMatch(/<strong>1 version \(document ou modèle\) n’est pas posée à sa place : un dossier de son chemin est un lien/);
    expect(b).toContain('la modification est gardée : le point fait foi.</strong>');
    expect(b).not.toContain('reçue');
    expect(b).toMatch(/<ul class="small"><li>2 versions n’ont pas pu être vérifiées à leur place \(fichiers occupés ou illisibles pour ce poste, par exemple ouverts dans une autre application\) : rien n’a été écrasé ; nouvel essai à la prochaine synchronisation\.<\/li><\/ul>/);
  });

  it('seulement des versions non vérifiées : le gras porte la phrase « non vérifiée », aucune liste', async () => {
    const b = banner(await render({ ...FILES, unverified: 1 }));
    expect(b).toContain('aria-label="Versions non posées ou non vérifiées"');
    expect(b).toMatch(/<strong>1 version n’a pas pu être vérifiée à sa place \(fichier occupé ou illisible pour ce poste, par exemple ouvert dans une autre application\) : rien n’a été écrasé ; nouvel essai à la prochaine synchronisation\.<\/strong>/);
    expect(b).not.toContain('<ul');
    expect(b).not.toContain('pas posée');
  });

  it('rien de compté : aucun bandeau', async () => {
    const html = await render(FILES);
    expect(html).not.toContain('aria-label="Versions non posées ou non vérifiées"');
    expect(html).not.toContain('Versions non posées ou non vérifiées');
    expect(html).toContain('Aucun fichier joint échangé au dernier cycle.');
  });
});
