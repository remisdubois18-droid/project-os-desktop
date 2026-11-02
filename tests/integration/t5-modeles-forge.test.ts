/**
 * T5b, étape 6 (D-60 (14), leçon 2) : opérations forgées **au point** (l'API) sur les modèles de carte — identifiant d'un autre projet,
 * inconnu ou de forme hostile, type qui n'est pas celui du modèle, projet étranger, tailles, clé supplémentaire. Refus **en entier**,
 * rien d'écrit, aucun texte du modèle d'un autre projet dans le refus. Les mêmes opérations reçues par un second poste sont dans
 * `t5-modeles-deux-postes`. Essai écrit dans la même passe que le code (écart à « essais d'abord », dit au journal de la fiche).
 */
import { afterEach, describe, expect, it } from 'vitest';
import { montage, rejected, templateTables, type Montage } from './t5-modeles-montage';

let m: Montage | null = null;
afterEach(() => m?.env.cleanup());
const draft = (over: Record<string, unknown> = {}) => ({ typeKey: 'action', title: 'Modèle', fields: {}, labelNames: [], entries: [], ...over });

describe('archiveTemplate et restoreTemplate forgées', () => {
  it('modèle d’un autre projet, identifiant inconnu, mal formé ou géant, type qui n’est pas celui du modèle : refusés en entier, rien d’écrit', async () => {
    m = await montage();
    const { app, libre, autre } = m;
    const mine = await app.call('board.saveTemplate', { projectId: libre.id, ...draft({ title: 'Le mien' }) });
    const theirs = await app.call('board.saveTemplate', { projectId: autre.id, ...draft({ title: 'SECRET-DE-L-AUTRE-PROJET' }) });
    const frozen = templateTables(app);
    for (const method of ['board.archiveTemplate', 'board.restoreTemplate'] as const) {
      const call = (params: Record<string, unknown>) => app.call(method, params as never);
      const foreign = await rejected(call({ projectId: libre.id, id: theirs.id, typeKey: 'action' }), 'NOT_FOUND');
      expect(JSON.stringify(foreign)).not.toContain('SECRET-DE-L-AUTRE-PROJET');
      await rejected(call({ projectId: autre.id, id: mine.id, typeKey: 'action' }), 'NOT_FOUND');
      await rejected(call({ projectId: libre.id, id: '00000000-0000-4000-8000-000000000000', typeKey: 'action' }), 'NOT_FOUND');
      await rejected(call({ projectId: libre.id, id: mine.id, typeKey: 'note' }), 'NOT_FOUND');
      for (const id of ['', '__proto__', '../../x', 'x'.repeat(10_000), 'pas-un-identifiant']) await rejected(call({ projectId: libre.id, id, typeKey: 'action' }), 'VALIDATION');
      await rejected(call({ projectId: libre.id, id: mine.id, typeKey: 'action', extra: true }), 'VALIDATION');
      await rejected(call({ projectId: libre.id, id: mine.id }), 'VALIDATION');
      await rejected(call({ projectId: libre.id, id: { $ne: 1 }, typeKey: 'action' }), 'VALIDATION');
    }
    expect(templateTables(app)).toBe(frozen);
  });
});

describe('saveTemplate forgée', () => {
  it('projet étranger ou inconnu, tableaux géants, objets à la place de textes, clé supplémentaire : refusés en entier, rien d’écrit', async () => {
    m = await montage();
    const { app, libre } = m;
    const frozen = templateTables(app);
    const bad: [Record<string, unknown>, string][] = [
      [{ projectId: 'x'.repeat(10_000), ...draft() }, 'VALIDATION'],
      [{ projectId: '00000000-0000-4000-8000-000000000000', ...draft() }, 'NOT_FOUND'],
      [{ projectId: libre.id, ...draft({ entries: Array.from({ length: 5000 }, () => 'x') }) }, 'VALIDATION'],
      [{ projectId: libre.id, ...draft({ labelNames: Array.from({ length: 5000 }, () => 'x') }) }, 'VALIDATION'],
      [{ projectId: libre.id, ...draft({ title: { a: 1 } }) }, 'VALIDATION'],
      [{ projectId: libre.id, ...draft({ entries: [{ text: 'x' }] }) }, 'VALIDATION'],
      [{ projectId: libre.id, ...draft({ fields: [1, 2] }) }, 'VALIDATION'],
      [{ projectId: libre.id, ...draft({ fields: { a: { b: 1 } } }) }, 'VALIDATION'],
      [{ projectId: libre.id, ...draft({ title: 'x'.repeat(10_000) }) }, 'VALIDATION'],
      [{ projectId: libre.id, ...draft({ typeKey: '__proto__' }) }, 'NOT_FOUND'],
      [{ projectId: libre.id, ...draft(), id: '00000000-0000-4000-8000-000000000000' }, 'VALIDATION'],
      [{ projectId: libre.id, ...draft(), archivedAt: 'x' }, 'VALIDATION'],
    ];
    for (const [params, code] of bad) await rejected(app.call('board.saveTemplate', params as never), code);
    expect(templateTables(app)).toBe(frozen);
    expect(await app.call('items.list', { projectId: libre.id })).toEqual([]);
  });
});
