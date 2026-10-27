/**
 * Traversée des notifications (fiche CORR-UX2-TOAST, D-50) : une notification de succès ou d'information est traversée
 * par le pointeur (elle ne retient ni ne recouvre le clic sur la commande placée dessous, et sa minuterie ne reste pas
 * gelée par un pointeur immobile) ; seuls « Fermer la notification » et « Tout fermer » restent cliquables ; une erreur
 * reste cliquable (R-51). Rendu en statique, règles de style lues dans la feuille.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ToastList, type Toast } from '../../src/renderer/components/toast';

const nodeFs = 'node:fs';
const styles: string = ((await import(nodeFs)) as { readFileSync(u: URL, e: string): string }).readFileSync(new URL('../../src/renderer/styles.css', import.meta.url), 'utf8');

/** Corps de la déclaration d'une règle dont le sélecteur est exactement `selector`, ou vide. */
function rule(selector: string): string | null {
  const esc = selector.replace(/[.*+?^${}()|[\]\\>]/g, '\\$&').replace(/\s+/g, '\\s*');
  const m = new RegExp(`(?:^|\\})\\s*${esc}\\s*\\{([^}]*)\\}`, 'm').exec(styles);
  return m ? m[1]! : '';
}
const html = (t: Toast) => renderToStaticMarkup(createElement(ToastList, { toasts: [t], onClose: () => {}, onClear: () => {} }));

describe('traversée du pointeur', () => {
  it('la carte de succès est traversée par le pointeur', () => {
    expect(rule('.toast-success')).toMatch(/pointer-events:\s*none/);
  });
  it('la carte d’information est traversée par le pointeur', () => {
    expect(rule('.toast-info')).toMatch(/pointer-events:\s*none/);
  });
  it('le bouton « Fermer la notification » reste cliquable sur un succès et une information', () => {
    expect(rule('.toast-success .toast-close, .toast-info .toast-close')).toMatch(/pointer-events:\s*auto/);
  });
  it('« Tout fermer » reste cliquable', () => {
    expect(rule('.toasts-clear')).not.toMatch(/pointer-events:\s*none/);
    expect(styles).toMatch(/\.toasts\s*>\s*\*\s*\{[^}]*pointer-events:\s*auto/);
  });
  it('une erreur n’est pas traversée : elle reste cliquable', () => {
    expect(rule('.toast-error')).not.toMatch(/pointer-events:\s*none/);
  });
});

describe('rendu', () => {
  it('succès et information gardent leur bouton de fermeture, focalisable (pause au clavier)', () => {
    for (const tone of ['success', 'info'] as const) {
      const out = html({ id: 1, tone, title: 'Fait' });
      expect(out).toContain(`toast-${tone}`);
      expect(out).toContain('aria-label="Fermer la notification"');
      expect(out).not.toContain('tabindex="-1"');
    }
  });
});
