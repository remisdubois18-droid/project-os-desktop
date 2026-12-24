/** Fenêtre de changement de version : ce que la nouvelle version arrête (studio-9), valeurs retirées en mots (studio-11), retour arrière (studio-6). */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { MigrationStop } from '../../src/core/contracts/entities';
import { lossWords, MigrationStops, revertMessage } from '../../src/renderer/features/projects/MigrationPanel';

const lines = (stops: MigrationStop[]) => [...renderToStaticMarkup(createElement(MigrationStops, { stops })).matchAll(/<li[^>]*>(.*?)<\/li>/g)].map((m) => m[1]);

describe('ce qui ne servira plus', () => {
  it('automatismes et tableaux nommés, avec leur raison', () => {
    expect(
      lines([
        { kind: 'flow', name: 'Signaler un blocage', why: 'Un statut choisi n’existe pas pour ce type d’élément.' },
        { kind: 'board', name: 'Lots urgents', why: 'Ses éléments n’existent plus dans la méthode.' },
      ]),
    ).toEqual([
      'L’automatisme « Signaler un blocage » n’agira plus : un statut choisi n’existe pas pour ce type d’élément.',
      'Le tableau « Lots urgents » ne pourra plus servir : ses éléments n’existent plus dans la méthode.',
    ]);
  });
  it('rien d’arrêté : rien d’affiché', () => {
    expect(renderToStaticMarkup(createElement(MigrationStops, { stops: [] }))).toBe('');
  });
});

describe('valeur retirée', () => {
  const planned = [{ typeKey: 'action', fieldKey: 'lot', label: 'Lot', change: 'removed' as const, affectedItems: 1 }];
  it('la valeur en mots du plan, jamais l’identifiant de l’élément lié', () => {
    const value = '01a2a82f-8575-7253-84e3-d824eae25d57';
    expect(lossWords({ itemId: 'i', ref: 'A-1', field: 'lot', value, shown: 'LOT-1 Gros œuvre' }, null, planned)).toBe('A-1 — Lot : LOT-1 Gros œuvre');
  });
  it('statut et étape aussi, même si l’ancienne version n’est pas encore lue', () => {
    expect(lossWords({ itemId: 'i', ref: 'A-1', field: 'state', value: 'bloquee', shown: 'Bloquée' }, null, [])).toBe('A-1 — Statut : Bloquée');
    expect(lossWords({ itemId: 'i', ref: 'A-1', field: 'phase', value: 'etudes', shown: 'Études' }, null, [])).toBe('A-1 — Étape : Études');
  });
});

describe('retour arrière', () => {
  const BASE = 'Revenir à la version 1.0.0 de la méthode ? Les éléments reprendront leurs valeurs d’avant ce changement.';
  it('dit d’avance qui revient dans la liste des personnes', () => {
    const say = (people?: string[]) => revertMessage('à la version 1.0.0 de la méthode', people);
    expect(say()).toBe(BASE);
    expect(say(['Yann Seul'])).toBe(`${BASE} « Yann Seul » n’est plus dans la liste des personnes : cette personne y reviendra.`);
    expect(say(['Yann Seul', 'Zoé Unique'])).toBe(`${BASE} Ces personnes ne sont plus dans la liste et y reviendront : « Yann Seul », « Zoé Unique ».`);
  });
});
