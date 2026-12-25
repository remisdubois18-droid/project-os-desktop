/** Défaut G-planning-1 : ce que la fenêtre « Annuler l'import » promet est ce que l'annulation fait (`tests/integration/relecture-g-planning-1.test.ts`). */
import { expect, it } from 'vitest';
import type { ImportBatch } from '../../src/core/contracts/api/imports';
import { revertText } from '../../src/renderer/features/imports/BatchReport';

const text = (created: number, updated: number, kept?: string[]) => revertText({ kind: 'items', counts: { created, updated }, revertible: { ok: true, reasons: [], ...(kept ? { kept } : {}) } } as unknown as ImportBatch);

it('dit ce qui est rendu, ce qui est retiré et ce qui reste', () => {
  const said = text(1, 2).join(' ');
  expect(said).toContain('2 éléments mis à jour retrouveront leurs valeurs d’avant l’import, avancement et dates imposées compris.');
  expect(said).toContain('la référence de planning');
  expect(said).toContain('que quelqu’un a changé depuis l’import');
});

it('un lot trop ancien pour rendre l’avancement : la fenêtre le dit au lieu de le promettre', () => {
  const kept = 'L’avancement réel repris par cet import restera.';
  const said = text(0, 2, [kept]);
  expect(said).toContain(kept);
  expect(said.join(' ')).toContain('2 éléments mis à jour retrouveront leurs autres valeurs d’avant l’import.');
  expect(said.join(' ')).not.toContain('avancement et dates imposées compris');
});

it('ne parle pas de ce que le lot n’a pas fait', () => {
  expect(text(0, 2).join(' ')).not.toMatch(/supprimé/);
  expect(text(3, 0).join(' ')).not.toMatch(/mis à jour/);
});
