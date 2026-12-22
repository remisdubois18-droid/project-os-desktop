/**
 * W4-5 (demande W3-2-D2) : à l’ouverture de la fenêtre de migration, des éléments à trancher sont une situation normale :
 * une information qui dit ce qu’il reste à faire, jamais le bandeau d’erreur rouge « Changement impossible en l’état : ».
 * Une vraie impossibilité (type ou étape disparus) reste dite, sans être une erreur.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, PDFWorker: class {}, getDocument: () => ({ promise: new Promise(() => undefined), destroy: async () => undefined }) }));
vi.mock('../../src/renderer/api/client', () => ({ call: async () => ({}), toApiError: (e: unknown) => e }));
(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };

const { MigrationBlocking } = await import('../../src/renderer/features/projects/MigrationPanel');
const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&#x27;/g, '’').replace(/\s+/g, ' ');
const AFAIRE = '2 éléments à trancher avant de changer de version : « À compléter » ou « Non applicable » pour chacun.';
const IMPOSSIBLE = 'Le type « Tâche » n’existe plus dans la version 2.0.0 alors que 3 éléments l’utilisent.';

describe('W4-5 : ce qui reste à faire avant de migrer', () => {
  it('éléments à trancher : une information, pas une erreur, qui dit ce qu’il reste à faire', () => {
    const html = renderToStaticMarkup(createElement(MigrationBlocking, { blocking: [AFAIRE] }));
    expect(html).not.toContain('banner-error');
    expect(html).not.toContain('role="alert"');
    expect(html).toContain('banner-info');
    expect(plain(html)).toContain('Avant de changer de version, il reste à faire :');
    expect(plain(html)).toContain(AFAIRE);
    expect(plain(html)).not.toContain('Migration impossible');
  });
  it('rien à dire : rien d’affiché', () => {
    expect(renderToStaticMarkup(createElement(MigrationBlocking, { blocking: [] }))).toBe('');
  });
  it('impossibilité réelle : dite avec ses raisons, en avertissement (pas en erreur)', () => {
    const html = renderToStaticMarkup(createElement(MigrationBlocking, { blocking: [IMPOSSIBLE] }));
    expect(html).not.toContain('banner-error');
    expect(plain(html)).toContain('Changement impossible en l’état :');
    expect(plain(html)).toContain(IMPOSSIBLE);
  });
  it('les deux ensemble : chaque raison sous son propre titre', () => {
    const t = plain(renderToStaticMarkup(createElement(MigrationBlocking, { blocking: [IMPOSSIBLE, AFAIRE] })));
    expect(t.indexOf('Changement impossible en l’état :')).toBeLessThan(t.indexOf(IMPOSSIBLE));
    expect(t.indexOf('Avant de changer de version, il reste à faire :')).toBeLessThan(t.indexOf(AFAIRE));
  });
});
