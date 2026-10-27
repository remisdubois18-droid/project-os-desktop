/**
 * Fermeture des notifications (fiche CORR-UX-NOTIFS-STATUT, D-50, A) : succès et informations se ferment seuls après une
 * durée proportionnée au texte, mise en pause au survol et au focus clavier ; les erreurs restent (R-51) ; la zone des
 * notifications ne capte pas les clics hors des cartes. Sans document simulé : minuterie testée avec des horloges
 * simulées, rendu en statique, règles de style lues dans la feuille.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDismissTimer, TRANSIENT_DELAY_MS, ToastList, toastDelayMs, type Toast } from '../../src/renderer/components/toast';

// Le projet web n'a pas les types de Node : lecture de la feuille par un module chargé sous un nom variable.
const nodeFs = 'node:fs';
const styles: string = ((await import(nodeFs)) as { readFileSync(u: URL, e: string): string }).readFileSync(new URL('../../src/renderer/styles.css', import.meta.url), 'utf8');
const toast = (over: Partial<Toast> = {}): Toast => ({ id: 1, tone: 'success', title: 'Fiche projet enregistrée', ...over });

describe('durée d’affichage', () => {
  it('un texte court reste affiché la durée de base', () => {
    expect(toastDelayMs(toast())).toBe(TRANSIENT_DELAY_MS);
  });
  it('un texte long reste plus longtemps, sans dépasser un plafond', () => {
    const long = toastDelayMs(toast({ title: 'x'.repeat(200) }));
    expect(long).toBeGreaterThan(TRANSIENT_DELAY_MS);
    expect(toastDelayMs(toast({ title: 'x'.repeat(5000) }))).toBeLessThanOrEqual(12000);
  });
  it('une erreur n’a aucune durée : elle reste jusqu’à sa fermeture', () => {
    expect(toastDelayMs(toast({ tone: 'error' }))).toBeNull();
  });
});

describe('minuterie de fermeture', () => {
  afterEach(() => vi.useRealTimers());

  it('ferme à l’échéance', () => {
    vi.useFakeTimers();
    const done = vi.fn();
    createDismissTimer(1000, done);
    vi.advanceTimersByTime(999);
    expect(done).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(done).toHaveBeenCalledTimes(1);
  });
  it('se met en pause (survol, focus) puis reprend avec le temps restant', () => {
    vi.useFakeTimers();
    const done = vi.fn();
    const timer = createDismissTimer(1000, done);
    vi.advanceTimersByTime(600);
    timer.pause();
    vi.advanceTimersByTime(60_000);
    expect(done).not.toHaveBeenCalled();
    timer.resume();
    vi.advanceTimersByTime(399);
    expect(done).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(done).toHaveBeenCalledTimes(1);
  });
  it('ne ferme plus après annulation', () => {
    vi.useFakeTimers();
    const done = vi.fn();
    createDismissTimer(1000, done).cancel();
    vi.advanceTimersByTime(5000);
    expect(done).not.toHaveBeenCalled();
  });
});

describe('zone des notifications', () => {
  it('ne capte pas les clics hors des cartes : seules les cartes, « Tout fermer » et le compte d’erreurs les reçoivent', () => {
    expect(styles).toMatch(/\.toasts\s*\{[^}]*pointer-events:\s*none/);
    expect(styles).toMatch(/\.toasts\s*>\s*\*\s*\{[^}]*pointer-events:\s*auto/);
  });
  it('limite la hauteur de la zone à la fenêtre', () => {
    expect(styles).toMatch(/\.toasts\s*\{[^}]*max-height:/);
  });
  it('affiche toujours une erreur avec son bouton de fermeture', () => {
    const html = renderToStaticMarkup(createElement(ToastList, { toasts: [toast({ tone: 'error', title: 'Échec' })], onClose: () => {}, onClear: () => {} }));
    expect(html).toContain('role="alert"');
    expect(html).toContain('Fermer la notification');
  });
});
