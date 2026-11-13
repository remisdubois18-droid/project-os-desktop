/**
 * AUD-1 : le motif d’archivage (version ou brouillon) est borné à 1 000 signes par le contrat ; sans `maxLength`, un texte collé plus long
 * est refusé par le serveur avec une phrase en anglais (« Too big : expected string to have <=1000 characters »). L’écran de publication
 * borne déjà sa note de la même façon.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { METHOD_DEPRECATION_REASON_MAX } from '../../src/core/contracts/api/core';
import type { MethodVersionSummary } from '../../src/core/contracts/entities';

vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, PDFWorker: class {}, getDocument: () => ({ promise: new Promise(() => undefined), destroy: async () => undefined }) }));
(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };

const { ToastProvider } = await import('../../src/renderer/components/toast');
const archive = await import('../../src/renderer/features/studio/ArchiveDialogs');

const summary = { key: 'user.m', version: '1.0.0', name: 'M', description: '', status: 'published', origin: 'user', createdAt: '', publishedAt: '', projectCount: 0, deprecation: null, createdBy: 'x' } as MethodVersionSummary;

const textarea = (html: string, id: string): string => new RegExp(`<textarea[^>]*id="${id}"[^>]*>`).exec(html)?.[0] ?? `(aucun champ ${id})`;

describe('AUD-1 : borne du motif d’archivage', () => {
  it('archiver une version : le champ du motif porte la borne du contrat', () => {
    const html = renderToStaticMarkup(createElement(ToastProvider, null, createElement(archive.ArchiveVersionDialog, { summary, onClose: () => undefined })));
    expect(textarea(html, 'archive-reason').toLowerCase()).toContain(`maxlength="${METHOD_DEPRECATION_REASON_MAX}"`);
  });
  it('archiver un brouillon : le champ du motif porte la borne du contrat', () => {
    const html = renderToStaticMarkup(createElement(archive.ArchiveDraftDialog, { summary: { ...summary, status: 'draft' }, onClose: () => undefined, onConfirm: () => undefined, busy: false, unsaved: false } as never));
    expect(textarea(html, 'archive-draft-reason').toLowerCase()).toContain(`maxlength="${METHOD_DEPRECATION_REASON_MAX}"`);
  });
});
