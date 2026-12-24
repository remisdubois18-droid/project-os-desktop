/**
 * « Notes et images du diaporama… » sur un projet clôturé : les choix gardés se lisent, sans saisie que rien n'enregistrerait
 * (G-transverse-30) ; la phrase « Sans choix » dit ce que porte le diaporama (G-transverse-31). Écran réel joué sans navigateur.
 */
import { createElement, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { elements, find, renderWith, type FakeHooks, type ReactElement } from '../fixtures/tableau-blanc/crochets';

const { fake, client } = await vi.hoisted(async () => ({ fake: (await import('../fixtures/tableau-blanc/crochets')).makeFakeHooks() as FakeHooks, client: { calls: [] as string[] } }));
vi.mock('react', async (orig) => {
  const real = await orig<typeof import('react')>();
  const either = <K extends 'useState' | 'useRef' | 'useMemo' | 'useEffect'>(name: K) => ((...args: unknown[]) => (fake.on ? (fake[name] as (...a: unknown[]) => unknown)(...args) : (real[name] as (...a: unknown[]) => unknown)(...args))) as never;
  return { ...real, useState: either('useState'), useRef: either('useRef'), useMemo: either('useMemo'), useEffect: either('useEffect') };
});
const REPORT = { id: 'r1', projectId: 'p1', reportDate: '2026-12-18', weather: 'soleil', weatherNote: '', rev: 1, createdAt: '2026-12-18T09:00:00.000Z', createdBy: 'Paul' };
vi.mock('../../src/renderer/api/hooks', () => ({ useQuery: (fn: () => unknown) => ({ data: String(fn).includes('report.list') ? [REPORT] : undefined, loading: false, error: null, failed: false, reload: () => undefined }) }));
vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<object>()),
  call: async (method: string) => {
    client.calls.push(method);
    return method === 'report.get' ? { ...REPORT, deck: { notes: [{ slide: 'meteo', text: 'Insister sur le délai' }] }, deckFrozen: false } : {};
  },
}));
vi.mock('../../src/renderer/components/toast', async (orig) => ({ ...(await orig<object>()), useToast: () => ({ success: () => undefined, error: () => undefined, info: () => undefined }) }));

const { ReportsTab } = await import('../../src/renderer/features/reports/ReportsTab');
const { simpleMethod } = await import('../../src/core/methods/builtin');

const screen = (status: string): ReactElement =>
  renderWith(fake, ReportsTab as never, { ctx: { project: { id: 'p1', name: 'Site', status }, method: { definition: simpleMethod }, items: [], showTab: () => undefined } });
/** Panneau ouvert par le bouton du point ; `undefined` : aucun. */
const panel = (page: ReactElement) => elements(page).find((e) => typeof e.type === 'function' && 'draft' in e.props);
async function open(status: string) {
  (find(screen(status), 'aria-label', 'Notes et images du diaporama du point du 18/12/2026').props as { onClick(): void }).onClick();
  for (let k = 0; k < 20; k++) await Promise.resolve();
  const found = panel(screen(status))!;
  return { found, html: renderToStaticMarkup(createElement(found.type as ComponentType<object>, found.props)) };
}

beforeEach(() => {
  fake.reset();
  client.calls.length = 0;
});

describe('« Notes et images du diaporama… »', () => {
  it('projet clôturé : choix lus, aucun champ, « Fermer » ferme sans rien envoyer', async () => {
    const { found, html } = await open('closed');
    expect(html).toContain('Insister sur le délai');
    expect(html).not.toMatch(/<(textarea|input|select)\b/);
    expect(html).toContain('Ce projet est clôturé');
    expect(html).not.toContain('a été diffusé en diaporama');
    (found.props as { onClose(): void }).onClose();
    for (let k = 0; k < 20; k++) await Promise.resolve();
    expect(panel(screen('closed'))).toBeUndefined();
    expect(client.calls).toEqual(['report.get']);
  });

  it('projet actif : la saisie reste, et la phrase dit ce que porte un diaporama sans choix', async () => {
    const { html } = await open('active');
    expect(html).toContain('<textarea');
    expect(html).toContain('Sans choix, le diaporama n’a ni notes ni images.');
    expect(html).not.toContain('celui d’avant');
  });
});
