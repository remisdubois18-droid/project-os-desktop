/**
 * AP-FIN-A (UC-40, UC-41, UC-31) : deux restes d'écran des assistants.
 *  1. La fenêtre d'activation d'une connexion de transcription n'appelle jamais `providers.catalog` (aucune donnée d'assistant
 *     à y lire).
 *  2. L'aperçu de l'extraction des actions d'une réunion affiche `consentGaps` (O-22), au mot près ; rien sans écart.
 * Rendu statique ; `useQuery` est simulé pour exécuter son chargeur tout de suite et noter les appels (les effets ne
 * s'exécutent pas en rendu statique). Le parcours réel est dans `tests/e2e/providers*.spec.ts` et `recordings.spec.ts`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { ProviderConfig } from '../../src/core/contracts/api/providers';
import pageSource from '../../src/renderer/features/recordings/RecordingsPage.tsx?raw';

const calls: string[] = [];
vi.mock('../../src/renderer/api/client', async () =>
  (await import('../helpers/client-pin-mock')).withPinned({
    call: (method: string) => {
      calls.push(method);
      return Promise.resolve({ providers: [], assistants: [] });
    },
  }),
);
vi.mock('../../src/renderer/api/hooks', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/renderer/api/hooks')>()),
  useQuery: (fetcher: () => Promise<unknown>) => {
    void fetcher().catch(() => undefined);
    return { data: undefined, error: null, loading: true, reload: () => undefined };
  },
}));

const { EnableDialog } = await import('../../src/renderer/features/providers/ProvidersPage');
const { ExtractionGapsNotice } = await import('../../src/renderer/features/recordings/RecordingsPage');

const transcription = (embedded: boolean) =>
  ({
    id: 'c1',
    rev: 1,
    label: 'Voix',
    capability: 'transcription',
    embedded,
    destination: embedded ? 'ce poste' : 'api.exemple.test',
    providerLabel: 'Exemple',
    model: 'm',
    options: {},
    enabled: false,
  }) as unknown as ProviderConfig;

const O22 = 'Votre accord ne couvre pas : la transcription d’une réunion. L’envoi sera refusé tant que l’accord n’est pas renouvelé dans « Services d’IA ».';
const text = (html: string) => html.replace(/<[^>]+>/g, '').replace(/&#x27;|&#39;/g, '’').replace(/&quot;/g, '"');

describe('AP-FIN-A — fenêtre d’activation d’une connexion de transcription', () => {
  for (const embedded of [false, true]) {
    it(`aucun appel providers.catalog (${embedded ? 'moteur sur ce poste' : 'moteur distant'}), les données envoyées restent dites`, () => {
      calls.length = 0;
      const html = renderToStaticMarkup(createElement(EnableDialog, { config: transcription(embedded), onClose: () => undefined, onDone: () => undefined }));
      expect(calls).not.toContain('providers.catalog');
      expect(calls).toEqual([]);
      expect(text(html)).toContain('l’audio de l’enregistrement choisi');
    });
  }
});

describe('AP-FIN-A — aperçu de l’extraction : écarts d’accord (O-22)', () => {
  it('un écart « transcription » affiche le message exact d’O-22', () => {
    const html = renderToStaticMarkup(createElement(ExtractionGapsNotice, { gaps: ['meeting.transcription'] }));
    expect(text(html)).toContain(O22);
    expect(html).toContain('role="alert"');
  });

  it('aucun écart : aucun message', () => {
    expect(renderToStaticMarkup(createElement(ExtractionGapsNotice, { gaps: [] }))).toBe('');
  });

  it('plusieurs écarts : tous nommés, dans l’ordre reçu', () => {
    const t = text(renderToStaticMarkup(createElement(ExtractionGapsNotice, { gaps: ['meeting.transcription', 'instructions.fixed'] })));
    expect(t.indexOf('la transcription d’une réunion')).toBeGreaterThan(-1);
    expect(t.indexOf('des consignes fixes')).toBeGreaterThan(t.indexOf('la transcription'));
  });

  it('le panneau de la transcription monte le message avec les écarts de l’aperçu (garde de source)', () => {
    const code = pageSource.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    expect(code).toContain('<ExtractionGapsNotice gaps={preview.assistant.consentGaps} />');
  });
});
