/**
 * Décisions sur l'accord d'enregistrement (RW3-M-1, recette Windows du 2026-10-06) : « Accorder l'enregistrement »
 * n'est pas proposé quand un accord est en vigueur ; « Refuser » et « Retirer l'accord » restent.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ConsentActions } from '../../src/renderer/features/recordings/RecordingsPage';

const render = (inForce: boolean) => renderToStaticMarkup(createElement(ConsentActions, { inForce, canGrant: true, busy: false, onDecide: () => undefined }));

describe('accord d’enregistrement : actions proposées (RW3-M-1)', () => {
  it('accord en vigueur : pas de bouton « Accorder », « Refuser » et « Retirer l’accord » présents', () => {
    const html = render(true);
    expect(html).not.toContain('Accorder l’enregistrement');
    expect(html).toContain('Refuser');
    expect(html).toContain('Retirer l’accord');
  });

  it('sans accord en vigueur : « Accorder » et « Refuser », pas de retrait', () => {
    const html = render(false);
    expect(html).toContain('Accorder l’enregistrement');
    expect(html).toContain('Refuser');
    expect(html).not.toContain('Retirer l’accord');
  });
});
