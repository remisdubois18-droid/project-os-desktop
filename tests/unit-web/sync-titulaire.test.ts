/**
 * Revue MC32-K-3 : écran du jeton, titulaire non confirmé (poste inscrit, nouveau jeton) : la file n'est pas exécutée,
 * confirmation par la synchronisation suivante si le jeton est celui du compte de l'inscription, sinon réinscription
 * nécessaire. Rien n'est dit hors de ce cas. Rendu par `react-dom/server` (environnement `node`).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { HolderNotice } from '../../src/renderer/features/sync/ReceivedDivergence';

describe('MC32-K-3 : titulaire du jeton non confirmé', () => {
  it('inscrit sans titulaire : annonce ; titulaire confirmé ou poste non inscrit : rien', () => {
    const html = renderToStaticMarkup(createElement(HolderNotice, { node: { state: 'registered', node: 'N1', since: null, tokenAccountId: null } }));
    expect(html).toContain('Titulaire du jeton non confirmé par le point : la file de ce poste n’est pas exécutée');
    expect(html).toContain('réinscription nécessaire pour exécuter la file');
    expect(renderToStaticMarkup(createElement(HolderNotice, { node: { state: 'registered', node: 'N1', since: null, tokenAccountId: 'c1' } }))).toBe('');
    expect(renderToStaticMarkup(createElement(HolderNotice, { node: { state: 'not-registered', node: null, since: null, tokenAccountId: null } }))).toBe('');
  });

  it('MC36-KS-4, MC37-KF-1 : nœud à l’ancien format : dit, confirmé par la synchronisation ou la réinscription', () => {
    const html = renderToStaticMarkup(createElement(HolderNotice, { node: { state: 'registered', node: 'N1', since: null, tokenAccountId: null, legacyNode: true } }));
    expect(html).toContain('inscrit avant que le titulaire soit gardé avec son nœud');
    expect(html).toContain('réinscription nécessaire pour exécuter la file');
    expect(html).toContain('le point le confirme si le jeton est celui du compte qui a inscrit ce poste');
  });
});
