/**
 * g46 (intégration des audits, Demande D-2 d'AUD-3) — l'erreur de la lecture d'intégrité du Journal
 * (`backup.auditIntegrity`) est dite à l'écran, comme celles des filtres et de la page ; elle n'est plus muette.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

let lastMethod = '';
const FAILING = 'backup.auditIntegrity';
const MESSAGE = 'Lecture de l’intégrité du Journal impossible.';

vi.mock('../../src/renderer/api/client', async (orig) => {
  const real = await orig<typeof import('../../src/renderer/api/client')>();
  return {
    ...real,
    call: (method: string) => {
      lastMethod = method;
      return new Promise(() => undefined);
    },
  };
});
vi.mock('../../src/renderer/api/hooks', async (orig) => {
  const real = await orig<typeof import('../../src/renderer/api/hooks')>();
  return {
    ...real,
    useQuery: (fetcher: () => Promise<unknown>) => {
      void fetcher();
      const failing = lastMethod === FAILING;
      return { data: undefined, error: failing ? { code: 'INTERNAL', message: MESSAGE } : null, loading: !failing, reload: () => undefined };
    },
  };
});

describe('g46 — Journal : erreur de la lecture d’intégrité', () => {
  it('le bandeau d’erreur dit l’échec de la lecture d’intégrité', async () => {
    const { JournalPage } = await import('../../src/renderer/features/history/JournalPage');
    const { ToastProvider } = await import('../../src/renderer/components/toast');
    const html = renderToStaticMarkup(createElement(ToastProvider, null, createElement(JournalPage)));
    expect(html).toContain('role="alert"');
    expect(html).toContain(MESSAGE);
  });
});
