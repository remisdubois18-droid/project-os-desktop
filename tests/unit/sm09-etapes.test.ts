/**
 * SM-09 — Fonctions pures de la frise des étapes (§16, ARB-I-12) : ajouter, renommer, déplacer, dupliquer, retirer,
 * annuler le retrait ; une clé neuve ou dupliquée n'est jamais celle d'une version antérieure (critère 3) ; liste de ce
 * qui cite une étape ; déplacement parmi 30 étapes en 100 ms au plus (critère 7). Une « étape » est une `phase` du contrat.
 */
import { describe, expect, it } from 'vitest';
import { STARTER_MODULE_ID, type MethodDefinition, type PhaseDef } from '../../src/core/contracts/method';
import { phasesMethod_1_0_0 } from '../../src/core/methods/builtin';
import { addStep, citedStepKeys, collectOtherStepKeys, duplicateStep, moveStep, moveStepTo, relatedMethodKeys, removeStep, renameStep, restoreStep, restoreStepKeyed, stepCitations, uniqueStepKey } from '../../src/core/studio/editing';

const base = (): MethodDefinition => structuredClone(phasesMethod_1_0_0);
const keys = (d: MethodDefinition) => d.phases.map((p) => p.key);

describe('SM-09 — clé neuve jamais reprise (critère 3, ARB-I-12)', () => {
  it('une clé libre est tirée du libellé', () => {
    expect(uniqueStepKey('Étude préalable', [])).toBe('etude_prealable');
  });
  it('une clé déjà portée par une étape de la méthode reçoit un suffixe', () => {
    expect(uniqueStepKey('Cadrage', base().phases)).toBe('cadrage_2');
  });
  it('une clé employée par une version antérieure n’est jamais reprise, même si l’étape a été retirée depuis', () => {
    const def = base();
    const retiree = removeStep(def, 'cloture').def;
    expect(keys(retiree)).not.toContain('cloture');
    expect(uniqueStepKey('Clôture', retiree.phases, ['cloture'])).toBe('cloture_2');
    expect(addStep(retiree, 'Clôture', ['cloture']).phases.at(-1)?.key).toBe('cloture_2');
  });
  it('toutes les clés de toutes les versions sont évitées, dans l’ordre des suffixes', () => {
    expect(uniqueStepKey('Étude', [], ['etude', 'etude_2', 'etude_3'])).toBe('etude_4');
  });
  it('une étape dupliquée reçoit aussi une clé jamais employée', () => {
    const out = duplicateStep(base(), 'cadrage', ['cadrage_2']);
    expect(out.phases[1]?.key).toBe('cadrage_3');
    expect(new Set(keys(out)).size).toBe(keys(out).length);
  });
});

describe('SM-09 — ajouter, renommer, déplacer', () => {
  it('ajoute à la fin, sans modifier l’entrée', () => {
    const def = base();
    const before = JSON.stringify(def);
    const out = addStep(def, 'Recette');
    expect(JSON.stringify(def)).toBe(before);
    expect(out.phases.at(-1)).toMatchObject({ key: 'recette', label: 'Recette' });
    expect(out.phases).toHaveLength(def.phases.length + 1);
  });
  it('ignore un libellé vide', () => {
    expect(addStep(base(), '   ').phases).toHaveLength(base().phases.length);
  });
  it('renomme sans changer la clé', () => {
    const out = renameStep(base(), 'cadrage', 'Cadrage du projet');
    expect(out.phases[0]).toMatchObject({ key: 'cadrage', label: 'Cadrage du projet' });
  });
  it('déplace d’un cran, borné aux extrémités', () => {
    expect(keys(moveStep(base(), 'realisation', -1))).toEqual(['realisation', 'cadrage', 'cloture']);
    expect(keys(moveStep(base(), 'cadrage', -1))).toEqual(keys(base()));
    expect(keys(moveStep(base(), 'cloture', 1))).toEqual(keys(base()));
  });
  it('déplace vers une position donnée (glisser natif)', () => {
    expect(keys(moveStepTo(base(), 'cloture', 0))).toEqual(['cloture', 'cadrage', 'realisation']);
  });
  it('une clé inconnue ne change rien', () => {
    expect(keys(moveStep(base(), 'zzz', 1))).toEqual(keys(base()));
    expect(keys(renameStep(base(), 'zzz', 'X'))).toEqual(keys(base()));
  });
});

describe('SM-09 — dupliquer', () => {
  it('place la copie juste après, avec libellé « (copie) » et le même contenu', () => {
    const out = duplicateStep(base(), 'cadrage');
    expect(out.phases).toHaveLength(4);
    expect(out.phases[1]).toMatchObject({ label: 'Cadrage (copie)', deliverableTypes: ['livrable', 'decision'] });
    expect(out.phases[1]?.key).not.toBe('cadrage');
    expect(out.phases[1]?.exit).toEqual(out.phases[0]?.exit);
    expect(out.phases[1]?.exit).not.toBe(out.phases[0]?.exit);
  });
});

describe('SM-09 — retirer et annuler le retrait', () => {
  it('retire l’étape et rend ce qu’il faut pour la remettre', () => {
    const def = base();
    const { def: out, removed } = removeStep(def, 'realisation');
    expect(keys(out)).toEqual(['cadrage', 'cloture']);
    expect(removed).toMatchObject({ index: 1, step: { key: 'realisation' } });
  });
  it('annuler le retrait rend l’état d’avant, à la même place', () => {
    const def = base();
    const { def: out, removed } = removeStep(def, 'realisation');
    expect(restoreStep(out, removed)).toEqual(def);
  });
  it('annuler le retrait ne défait pas les modifications faites depuis', () => {
    const { def: out, removed } = removeStep(base(), 'realisation');
    const renamed = renameStep(out, 'cadrage', 'Cadrage 2');
    const back = restoreStep(renamed, removed);
    expect(keys(back)).toEqual(['cadrage', 'realisation', 'cloture']);
    expect(back.phases[0]?.label).toBe('Cadrage 2');
  });
  it('remettre une étape dont la clé a été reprise la remet sous une clé neuve, avec son contenu (relance 1, point 2)', () => {
    const { removed } = removeStep(base(), 'realisation');
    const taken = addStep(removeStep(base(), 'realisation').def, 'Réalisation');
    expect(keys(taken)).toContain('realisation');
    const r = restoreStepKeyed(taken, removed);
    expect(r.renamed).toBe(true);
    expect(r.key).not.toBe('realisation');
    expect(r.def.phases).toHaveLength(taken.phases.length + 1);
    expect(r.def.phases.find((p) => p.key === r.key)?.label).toBe('Réalisation');
    expect(keys(restoreStep(taken, removed))).toEqual(keys(r.def));
  });
  it('remettre une étape dont la clé est libre garde sa clé ; une clé inconnue de l’annulation ne fait rien', () => {
    const { def: out, removed } = removeStep(base(), 'realisation');
    const r = restoreStepKeyed(out, removed);
    expect(r).toMatchObject({ key: 'realisation', renamed: false });
    expect(restoreStepKeyed(out, null)).toMatchObject({ key: null, renamed: false });
  });
  it('retirer une clé inconnue ne change rien', () => {
    expect(removeStep(base(), 'zzz').removed).toBeNull();
  });
});

describe('SM-09 — ce qui cite une étape (liste de E07)', () => {
  it('compte le point de sortie et les éléments attendus', () => {
    const c = stepCitations(base(), 'cadrage');
    expect(c.exitPoints).toEqual(['Validation du cadrage']);
    expect(c.expectedTypes.map((t) => t.key)).toEqual(['livrable', 'decision']);
  });
  it('compte les éléments de départ qui citent la clé, et eux seuls', () => {
    const def = base();
    def.modules = { ...(def.modules ?? {}), [STARTER_MODULE_ID]: { items: [
      { key: 'a', typeKey: 'livrable', title: 'Note', phase: 'cadrage' },
      { key: 'b', typeKey: 'action', title: 'Autre', phase: 'realisation' },
      { key: 'c', typeKey: 'decision', title: 'Transverse', phase: null },
    ] } };
    expect(stepCitations(def, 'cadrage').starterItems).toEqual(['Note']);
    expect(stepCitations(def, 'cloture').starterItems).toEqual([]);
  });
  it('compte les autres blocs de modules qui citent la clé (phase, phaseKey, phases)', () => {
    const def = base();
    def.modules = { ...(def.modules ?? {}), documents: { requis: [{ nom: 'Fiche', phase: 'cadrage' }, { nom: 'PV', phaseKey: 'cadrage' }, { nom: 'Bilan', phases: ['cadrage', 'cloture'] }] } };
    expect(stepCitations(def, 'cadrage').moduleRefs).toBe(3);
    expect(stepCitations(def, 'realisation').moduleRefs).toBe(0);
  });
  it('une étape que rien ne cite rend des listes vides', () => {
    const def: MethodDefinition = { ...base(), phases: [{ key: 'seule', label: 'Seule' } as PhaseDef] };
    expect(stepCitations(def, 'seule')).toEqual({ exitPoints: [], expectedTypes: [], starterItems: [], moduleRefs: 0 });
  });
});

describe('SM-09 — rapidité (critère 7)', () => {
  it('déplacer parmi 30 étapes prend 100 ms au plus', () => {
    let def = base();
    for (let i = 0; i < 27; i++) def = addStep(def, `Étape ${i + 1}`);
    expect(def.phases).toHaveLength(30);
    const t0 = performance.now();
    for (let i = 0; i < 29; i++) def = moveStep(def, def.phases[i]!.key, 1);
    def = moveStepTo(def, def.phases[29]!.key, 0);
    expect(performance.now() - t0).toBeLessThanOrEqual(100);
    expect(new Set(keys(def)).size).toBe(30);
  });
});

describe('SM-09 relance 1 — clés à éviter (points 3 et 4)', () => {
  it('copies : remonte la chaîne des ancêtres, sans boucle infinie', () => {
    const list = [{ key: 'user.c' , derivedFromKey: 'user.b' }, { key: 'user.b', derivedFromKey: 'user.a' }, { key: 'user.a' }, { key: 'user.x' }];
    expect(relatedMethodKeys('user.c', list)).toEqual(['user.b', 'user.a']);
    expect(relatedMethodKeys('user.a', list)).toEqual([]);
    expect(relatedMethodKeys('user.z', list)).toEqual([]);
  });
  it('copies : un cycle (a → b → a) s’arrête et n’inclut pas la méthode elle-même', () => {
    const list = [{ key: 'user.a', derivedFromKey: 'user.b' }, { key: 'user.b', derivedFromKey: 'user.a' }];
    expect(relatedMethodKeys('user.a', list)).toEqual(['user.b']);
  });
  it('copies : une méthode dérivée d’elle-même n’a pas d’ancêtre', () => {
    expect(relatedMethodKeys('user.a', [{ key: 'user.a', derivedFromKey: 'user.a' }])).toEqual([]);
  });
  it('clés encore citées dans la définition : éléments de départ et blocs de modules, même sans étape portant la clé', () => {
    const d = base();
    d.modules = {
      ...(d.modules ?? {}),
      [STARTER_MODULE_ID]: { items: [{ key: 'a', typeKey: 'reunion', title: 'R', phase: 'etape_4' }] },
      autre: { lignes: [{ phaseKey: 'etape_5' }, { phases: ['etape_6', 'etape_7'] }] },
    };
    expect(citedStepKeys(d).sort()).toEqual(['etape_4', 'etape_5', 'etape_6', 'etape_7']);
    expect(citedStepKeys(base())).toEqual([]);
  });
  it('une étape neuve n’hérite pas des citations orphelines : sa clé évite les clés citées', () => {
    const d = base();
    d.modules = { ...(d.modules ?? {}), [STARTER_MODULE_ID]: { items: [{ key: 'a', typeKey: 'reunion', title: 'R', phase: 'etape_4' }] } };
    expect(uniqueStepKey('Étape 4', d.phases, citedStepKeys(d))).toBe('etape_4_2');
  });
});

describe('SM-09 relance 1 — jamais de clé dans les libellés de citations (point 5)', () => {
  it('un type d’éléments attendu inconnu n’est pas nommé par sa clé', () => {
    const d = base();
    d.phases[0] = { ...d.phases[0]!, deliverableTypes: ['type_disparu_xyz'] };
    const c = stepCitations(d, 'cadrage');
    expect(c.expectedTypes).toHaveLength(1);
    expect(c.expectedTypes[0]!.label).not.toContain('type_disparu_xyz');
  });
});

describe('SM-09 relance 1 — lecture des clés des autres versions, copies comprises (point 3)', () => {
  const defOf = (...k: string[]) => ({ definition: { phases: k.map((key) => ({ key })) } });
  const versions = [
    { key: 'user.c', version: '1.0.0', derivedFromKey: 'user.b' },
    { key: 'user.c', version: '1.1.0', derivedFromKey: 'user.b' },
    { key: 'user.b', version: '1.0.0', derivedFromKey: 'user.a' },
    { key: 'user.a', version: '1.0.0' },
    { key: 'user.a', version: '2.0.0' },
    { key: 'user.z', version: '1.0.0' },
  ];
  const records: Record<string, ReturnType<typeof defOf>> = {
    'user.c@1.0.0': defOf('c_courante'),
    'user.c@1.1.0': defOf('c_ancienne'),
    'user.b@1.0.0': defOf('b_origine'),
    'user.a@1.0.0': defOf('cloture'),
    'user.a@2.0.0': defOf('a_deux'),
    'user.z@1.0.0': defOf('z_etranger'),
  };
  const get = async (key: string, version: string) => records[`${key}@${version}`]!;

  it('reprend les clés des autres versions de la méthode ET celles de toutes les versions de ses ancêtres, jamais celles d’une méthode sans lien', async () => {
    const out = await collectOtherStepKeys('user.c', '1.0.0', async () => versions, get);
    expect([...out].sort()).toEqual(['a_deux', 'b_origine', 'c_ancienne', 'cloture']);
  });
  it('une boucle de filiation ne bloque pas la lecture', async () => {
    const loop = [{ key: 'user.a', version: '1.0.0', derivedFromKey: 'user.b' }, { key: 'user.b', version: '1.0.0', derivedFromKey: 'user.a' }];
    const out = await collectOtherStepKeys('user.a', '1.0.0', async () => loop, async () => defOf('k'));
    expect(out).toEqual(['k']);
  });
  it('si la lecture d’une version échoue, l’échec remonte (l’écran le dit)', async () => {
    await expect(collectOtherStepKeys('user.c', '1.0.0', async () => versions, async () => Promise.reject(new Error('lecture')))).rejects.toThrow('lecture');
  });
});
