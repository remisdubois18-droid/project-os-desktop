/**
 * TL1B, étape 1 (D-66, D-69) — **vert d'emblée** : l'écran des rappels du projet garde ses valeurs de référence, relevées sur
 * le code de départ (tête `b0c9f9c4`, étape 0) : nom du bouton, phrases des lectures sautées, rendu statique du panneau sans
 * propriété neuve (quatre groupes pour le projet de référence, aucune mention des cartes du tableau). Complète
 * `tests/unit/tl1b-noyau-sans-effet.test.ts` (calculs).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { simpleMethod } from '../../src/core/methods/builtin';
import { computeReminders } from '../../src/core/reminders/compute';
import { ReminderPanel } from '../../src/renderer/features/reminders/ReminderCenter';
import { badgeName, skippedMessages } from '../../src/renderer/features/reminders/reminders-model';

const mk = (n: number, typeKey: string, fields: Record<string, string>, state: string | null = null): Item =>
  ({
    id: `i${n}`, projectId: 'p', typeKey, ref: `${typeKey[0]!.toUpperCase()}-${n}`, title: `Élément ${n}`, state, fields, phase: null, origin: 'manual',
    createdAt: 't', createdBy: 'x', updatedAt: 't', updatedBy: 'x', rev: 1, deletedAt: null,
  }) as unknown as Item;
const steps: Item[] = [
  mk(1, 'action', { echeance: '2026-10-20' }, 'a_faire'),
  mk(2, 'action', { echeance: '2026-11-01' }, 'a_faire'),
  mk(4, 'reunion', { date_reunion: '2026-10-31' }),
  mk(5, 'decision', { date_decision: '2026-10-25' }),
];

describe('l’écran des rappels du projet ne bouge pas', () => {
  it('nom du bouton et phrases des lectures sautées', () => {
    expect(badgeName(0)).toBe('Rappels du jour : aucun');
    expect(badgeName(4)).toBe('Rappels du jour : 4');
    expect(skippedMessages({ projects: 2, failed: 1, phases: 0 })).toEqual([
      'Votre compte ne lit pas 2 projets : leurs rappels ne sont pas comptés.',
      'La lecture de 1 projet a échoué : ses rappels ne sont pas comptés.',
    ]);
  });

  it('rendu statique du panneau sans propriété neuve : stable, quatre groupes, aucune mention des cartes', () => {
    const r = computeReminders([{ id: 'p', name: 'Projet à étapes', definition: simpleMethod, items: steps }], '2026-10-30');
    const render = () =>
      renderToStaticMarkup(
        createElement(ReminderPanel, { reminders: r, today: '2026-10-30', settings: { available: true, enabled: true, frequency: 'launch', hour: 9, background: false }, skipped: { projects: 0, failed: 0, phases: 0 }, onOpen: () => undefined, onSettings: () => undefined, settingsError: null }),
      );
    const html = render();
    expect(html).toBe(render());
    expect(html).not.toContain('Cartes du tableau');
    expect((html.match(/data-group=/g) ?? []).length).toBe(4);
  });
});
