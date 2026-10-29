/** F1A étape 1 — relation entre deux historiques (ensembles d'identifiants d'événements). */
import { describe, expect, it } from 'vitest';
import { historyRelation } from '../../src/core/domain/project-file';

describe('F1A — relation entre l’historique local et celui du fichier', () => {
  it('identique', () => {
    expect(historyRelation(['a', 'b'], ['b', 'a'])).toBe('identical');
  });
  it('deux historiques vides sont identiques', () => {
    expect(historyRelation([], [])).toBe('identical');
  });
  it('le local est inclus dans le fichier : fichier plus récent', () => {
    expect(historyRelation(['a'], ['a', 'b'])).toBe('file-newer');
    expect(historyRelation([], ['a'])).toBe('file-newer');
  });
  it('le fichier est inclus dans le local : copie locale plus récente', () => {
    expect(historyRelation(['a', 'b', 'c'], ['b'])).toBe('local-newer');
    expect(historyRelation(['a'], [])).toBe('local-newer');
  });
  it('divergent', () => {
    expect(historyRelation(['a', 'x'], ['a', 'y'])).toBe('diverged');
    expect(historyRelation(['x'], ['y'])).toBe('diverged');
  });
  it('doublons et ordre indifférents', () => {
    expect(historyRelation(['a', 'a', 'b'], ['b', 'a', 'a', 'a'])).toBe('identical');
    expect(historyRelation(['b', 'a', 'a'], ['a', 'b', 'c', 'c'])).toBe('file-newer');
  });
  it('ne modifie pas ses arguments', () => {
    const l = ['b', 'a'];
    const f = ['a'];
    historyRelation(l, f);
    expect(l).toEqual(['b', 'a']);
    expect(f).toEqual(['a']);
  });
});
