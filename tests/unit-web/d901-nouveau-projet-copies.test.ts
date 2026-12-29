/** UXI-12 : « Nouveau projet » range à part les copies de méthode faites en ajoutant une rubrique à un seul projet. */
import { describe, expect, it } from 'vitest';
import type { MethodVersionSummary } from '../../src/core/contracts/entities';
import { projectCopyKeys } from '../../src/renderer/features/projects/method-choices';

const m = (key: string, version: string, more: Partial<MethodVersionSummary> = {}) => ({ key, version, name: key, status: 'published', origin: 'user', ...more }) as MethodVersionSummary;

describe('copies faites pour un projet', () => {
  it('une copie née de l’ajout d’une rubrique, même modifiée ensuite', () => {
    const copie = { derivedFromKey: 'builtin.simple', releaseNote: 'Rubrique ajoutée : Budget.' };
    expect([...projectCopyKeys([m('a', '1.0.0', copie), m('a', '1.1.0', { derivedFromKey: 'builtin.simple', releaseNote: 'Mes changements' })])]).toEqual(['a']);
    expect([...projectCopyKeys([m('b', '1.0.0', { ...copie, releaseNote: 'Rubriques ajoutées : Budget, Risques.' })])]).toEqual(['b']);
  });
  it('ni une copie faite au Studio, ni une rubrique ajoutée ensuite à la méthode, ni une méthode sans origine', () => {
    expect(
      projectCopyKeys([
        m('c', '1.0.0', { derivedFromKey: 'builtin.simple', releaseNote: 'Première version' }),
        m('c', '1.1.0', { derivedFromKey: 'builtin.simple', releaseNote: 'Rubrique ajoutée : Budget.' }),
        m('d', '1.0.0', { releaseNote: 'Rubrique ajoutée : Budget.' }),
      ]).size,
    ).toBe(0);
  });
});
