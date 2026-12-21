/**
 * Audit du 21/12/2026 (NOV-19, ERG-05) : une notification peut porter des gestes (« Annuler », « Voir les éléments supprimés ») ;
 * elle reste alors au moins 10 secondes, reçoit le pointeur, et un geste la ferme. Sans geste : rien ne change.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ACTION_DELAY_MS, TRANSIENT_DELAY_MS, ToastList, toastDelayMs, type Toast } from '../../src/renderer/components/toast';

const nodeFs = 'node:fs';
const css: string = ((await import(nodeFs)) as { readFileSync(u: URL, e: string): string }).readFileSync(new URL('../../src/renderer/components/toast-actions.css', import.meta.url), 'utf8');
const toast = (over: Partial<Toast> = {}): Toast => ({ id: 1, tone: 'success', title: '« Demander trois devis » est dans la corbeille', ...over });
const undo = { label: 'Annuler', run: () => undefined };

describe('notification avec gestes', () => {
  it('sans geste : durée inchangée', () => {
    expect(toastDelayMs(toast({ title: 'Court' }))).toBe(TRANSIENT_DELAY_MS);
  });

  it('avec un geste : au moins 10 secondes', () => {
    expect(ACTION_DELAY_MS).toBe(10000);
    expect(toastDelayMs(toast({ title: 'Court', actions: [undo] }))).toBe(10000);
    expect(toastDelayMs(toast({ tone: 'error', actions: [undo] }))).toBeNull();
  });

  it('rendu : les gestes sont des boutons, la carte reçoit le pointeur', () => {
    const html = renderToStaticMarkup(createElement(ToastList, { toasts: [toast({ actions: [undo, { label: 'Voir les éléments supprimés', run: () => undefined }] })], onClose: () => undefined, onClear: () => undefined }));
    expect(html).toContain('toast-with-actions');
    expect(html).toMatch(/<button[^>]*class="toast-action link-button"[^>]*>Annuler<\/button>/);
    expect(html).toContain('>Voir les éléments supprimés</button>');
    expect(css).toMatch(/\.toast\.toast-with-actions \{ pointer-events: auto; \}/);
  });

  it('sans geste : aucune zone de gestes', () => {
    const html = renderToStaticMarkup(createElement(ToastList, { toasts: [toast()], onClose: () => undefined, onClear: () => undefined }));
    expect(html).not.toContain('toast-actions');
    expect(html).not.toContain('toast-with-actions');
  });
});
