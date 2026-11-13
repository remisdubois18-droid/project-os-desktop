/**
 * W3-2 : l’aperçu d’un fichier de méthode créé par l’assistant disait « Statuts : Statuts : Actions, Statuts : Réunions, … » :
 * l’assistant nomme ses suites de statuts « Statuts : Actions », et la ligne de l’aperçu ajoute encore « Statuts : ».
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { PackPreview } from '../../src/core/contracts/api/studio';

vi.mock('../../src/renderer/api/client', async () =>
  (await import('../helpers/client-pin-mock')).withPinned({
    call: vi.fn(() => new Promise(() => undefined)),
    onAppEvent: () => () => undefined,
    toApiError: (e: unknown) => e,
  }),
);
(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };

const { PackPreviewBody } = await import('../../src/renderer/features/studio/PackDialogs');
const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

const preview = {
  path: '/x.json', exportedAt: '2026-11-10T08:00:00.000Z', author: 'Camille', software: { name: 'Project OS', version: '0.9.0' }, checksum: 'a'.repeat(64),
  key: 'user.atelier', version: '1.0.0', name: 'Atelier', description: '',
  summary: { objectTypes: ['Actions'], workflows: ['Statuts : Actions', 'Statuts : Réunions'], views: [], phases: ['Demande'] },
  issues: [], findings: [], install: 'absent', installMessage: '', installedVersions: [], suggestedKey: null, envelope: 2, note: '', appliesTo: '', collision: 'new_version', warnings: [],
} as unknown as PackPreview;

describe('W3-2 : la ligne « Statuts » de l’aperçu', () => {
  it('ne répète pas « Statuts : » devant des suites déjà nommées « Statuts : … »', () => {
    const t = plain(renderToStaticMarkup(createElement(PackPreviewBody, { preview, sharing: 'shared' })));
    expect(t).toContain('Statuts : Actions, Réunions');
    expect(t).not.toMatch(/Statuts : Statuts/);
  });
});
