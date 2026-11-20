/**
 * BAO-22, relance D-264, étape R-1 — bloc `modules.analyses` de la méthode et règle d'affichage de l'onglet « Analyses »
 * (noyau pur, `src/core/analyses/config.ts`). Réponse du propriétaire (D-264, question 2) : « Selon la méthode (Recommandé) » —
 * « Activé dans le Studio ; absent par défaut des méthodes simples, présent dans les méthodes complètes. » Règle 1 b, option A
 * (coordination) : une méthode de la bibliothèque (`pret.*`) sans bloc garde l'onglet, sans version nouvelle de méthode.
 */
import { describe, expect, it } from 'vitest';
import { analysesTabAvailable, ANALYSES_MODULE_ID, validateAnalysesBlock, withAnalysesTab } from '../../src/core/analyses/config';
import { simpleMethod } from '../../src/core/methods/builtin';
import { METHOD_LIBRARY_PREFIX } from '../../src/core/methods/library';

describe('bloc « modules.analyses »', () => {
  it('forme {} acceptée', () => {
    expect(ANALYSES_MODULE_ID).toBe('analyses');
    expect(validateAnalysesBlock({})).toEqual([]);
  });

  it('toute clé refusée, avec une phrase', () => {
    expect(validateAnalysesBlock({ x: 1 })).toEqual([
      { path: 'modules.analyses.x', message: 'Le bloc « modules.analyses » ne porte aucun réglage : la clé « x » n’est pas permise.' },
    ]);
  });

  it.each([[null], [[]], ['oui'], [true], [3]])('bloc %j qui n’est pas un objet : refusé', (block) => {
    expect(validateAnalysesBlock(block)).toEqual([
      { path: 'modules.analyses', message: 'Le bloc « modules.analyses » doit être un objet vide ({}).' },
    ]);
  });
});

describe('case du Studio : bloc ajouté puis retiré', () => {
  it('cochée : `modules.analyses: {}` ; décochée : bloc retiré ; les autres blocs restent', () => {
    const base = structuredClone(simpleMethod);
    const avant = structuredClone(base.modules);
    const on = withAnalysesTab(base, true);
    expect(on.modules?.analyses).toEqual({});
    for (const [k, v] of Object.entries(avant ?? {})) expect(on.modules?.[k]).toEqual(v);
    const off = withAnalysesTab(on, false);
    expect(off.modules?.analyses).toBeUndefined();
    expect(off.modules).toEqual(avant);
    // Le brouillon reçu n'est pas modifié en place.
    expect(base.modules?.analyses).toBeUndefined();
  });

  it('bloc refusé (clé de trop) remplacé par {} quand on coche', () => {
    const def = { ...structuredClone(simpleMethod), modules: { analyses: { x: 1 } } };
    expect(withAnalysesTab(def, true).modules?.analyses).toEqual({});
  });
});

describe('règle d’affichage de l’onglet', () => {
  const none = undefined;
  it('méthode simple (builtin.*) sans données : absent', () => {
    for (const key of ['builtin.simple', 'builtin.phases', 'builtin.blank', 'builtin.board']) expect(analysesTabAvailable({ methodKey: key, modules: none, hasData: false })).toBe(false);
  });
  it('méthode simple avec des analyses : présent (règle 1 c, EC-21)', () => {
    expect(analysesTabAvailable({ methodKey: 'builtin.simple', modules: none, hasData: true })).toBe(true);
  });
  it('méthode complète de la bibliothèque (`pret.*`) sans bloc : présent (règle 1 b)', () => {
    expect(METHOD_LIBRARY_PREFIX).toBe('pret.');
    expect(analysesTabAvailable({ methodKey: 'pret.hybride', modules: none, hasData: false })).toBe(true);
    expect(analysesTabAvailable({ methodKey: 'pret.flux', modules: { kanban: {} }, hasData: false })).toBe(true);
  });
  it('méthode de l’espace : présente avec le bloc (règle 1 a), absente sans', () => {
    expect(analysesTabAvailable({ methodKey: 'user.ma-methode', modules: { analyses: {} }, hasData: false })).toBe(true);
    expect(analysesTabAvailable({ methodKey: 'user.ma-methode', modules: { finance: {} }, hasData: false })).toBe(false);
    expect(analysesTabAvailable({ methodKey: 'builtin.simple', modules: { analyses: {} }, hasData: false })).toBe(true);
  });
  it('une clé qui contient « pret. » sans commencer par lui n’est pas une méthode de la bibliothèque', () => {
    expect(analysesTabAvailable({ methodKey: 'user.pret.copie', modules: none, hasData: false })).toBe(false);
    expect(analysesTabAvailable({ methodKey: 'pretexte.methode', modules: none, hasData: false })).toBe(false);
  });
});
