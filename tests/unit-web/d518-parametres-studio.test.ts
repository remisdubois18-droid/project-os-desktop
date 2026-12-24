/**
 * Paramètres et Studio dans l'apparence « Frise » (D-518) : la page de sauvegarde répond d'abord à « de quand date la dernière ? »,
 * et chaque carte de méthode dessine autant de barres que d'étapes. La mise en page se vérifie à l'écran (e2e, captures).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { buildGallery } from '../../src/core/studio/gallery';

vi.mock('../../src/renderer/api/client', async () =>
  ({
    call: vi.fn(() => new Promise(() => undefined)),
    onAppEvent: () => () => undefined,
    toApiError: (e: unknown) => e,
  }),
);
(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };

const { LastBackupLine } = await import('../../src/renderer/features/backup/BackupPage');
const { MethodGallery } = await import('../../src/renderer/features/studio/MethodGallery');

const line = (props: Parameters<typeof LastBackupLine>[0]) => renderToStaticMarkup(createElement(LastBackupLine, props));

describe('dernière sauvegarde, en tête de la page', () => {
  it('jamais sauvegardé : dit et signalé', () => {
    const html = line({ lastSuccessAt: null, stale: false, schedule: 'off' });
    expect(html).toContain('Aucune sauvegarde pour le moment');
    expect(html).toContain('Aucune sauvegarde programmée');
    expect(html).toContain('is-due');
  });

  it('récente et programmée : son âge, sans alerte', () => {
    const html = line({ lastSuccessAt: new Date().toISOString(), stale: false, schedule: 'ready' });
    expect(html).toContain('Dernière sauvegarde il y a moins d’un jour');
    expect(html).toContain('Sauvegarde programmée active');
    expect(html).not.toContain('is-due');
  });

  it('trop ancienne : signalée même si elle est programmée', () => {
    expect(line({ lastSuccessAt: '2026-01-01T00:00:00.000Z', stale: true, schedule: 'ready' })).toContain('is-due');
  });

  it.each(['vault-locked', 'vault-unusable', 'other-host', 'moved', 'unreadable', 'newer'] as const)('programmée mais arrêtée (%s) : jamais dite active, et signalée', (schedule) => {
    const html = line({ lastSuccessAt: new Date().toISOString(), stale: false, schedule });
    expect(html).toContain('La sauvegarde programmée ne se fait pas');
    expect(html).not.toContain('active');
    expect(html).toContain('is-due');
  });

  it('réglage pas encore lu : seule la date est donnée', () => {
    const html = line({ lastSuccessAt: new Date().toISOString(), stale: false, schedule: null });
    expect(html).toContain('Dernière sauvegarde il y a moins d’un jour');
    expect(html).not.toContain('programmée');
  });
});

describe('frise des étapes sur les cartes de méthode', () => {
  const gallery = buildGallery({ methods: [] });
  const html = renderToStaticMarkup(createElement(MethodGallery, { gallery, query: '', onQuery: () => undefined, onPath: () => undefined, onAction: () => undefined, onLibrary: () => undefined }));

  it('autant de barres que d’étapes, cachées aux lecteurs d’écran : les étapes sont écrites dessous', () => {
    const card = html.slice(html.indexOf('<h3>Cycle en V</h3>'));
    const bars = /<span class="studio-gallery-steps" aria-hidden="true">((?:<i><\/i>)+)<\/span>/.exec(card.slice(0, card.indexOf('</li>')));
    expect(bars?.[1]).toBe('<i></i>'.repeat(7));
    expect(card).toContain('7 étapes');
  });
});
