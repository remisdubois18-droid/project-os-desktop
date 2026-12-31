/**
 * SM-15 — criticité du projet (`src/core/studio/criticality.ts`), noyau pur. Critères (1) à (5) et (7) du plan et de la fiche : une
 * méthode peut n'avoir aucune criticité ; sinon un champ du projet en liste à choix unique est désigné et ses options, dans
 * l'ordre, sont les niveaux (la première est la plus basse) ; « au moins N » vaut pour N et tous les niveaux après lui ; renommer
 * un niveau ne touche que son libellé, donc aucune règle ne casse. Aucun niveau n'est imposé : les noms ci-dessous sont des
 * données d'essai.
 */
import { describe, expect, it } from 'vitest';
import type { FieldDef, MethodDefinition } from '../../src/core/contracts/method';
import { canonicalJson } from '../../src/core/domain/canonical';
import { validateMethodDefinition, validateMethodDraft } from '../../src/core/domain/method-validation';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { criticalityOf, criticalityState, describeAtLeast, levelAtLeast, levelsAtLeast, reconcileCriticality, setCriticality } from '../../src/core/studio/criticality';
import { definitionV2Essai } from '../helpers/journal-technique';

const FOURNIES: readonly MethodDefinition[] = [...BUILTIN_METHODS, ...METHOD_LIBRARY.filter((e) => !["pret.agilepm", "pret.safe"].includes(e.definition.key)).map((e) => e.definition)];
const NIVEAUX = [
  { key: 'standard', label: 'Standard' },
  { key: 'elevee', label: 'Élevée' },
  { key: 'critique', label: 'Critique' },
];

/** v2 d'essai : la question « criticite » a trois niveaux, une règle de la méthode lit « au moins Élevée ». */
function methode(): MethodDefinition {
  const d = definitionV2Essai('user.sm15') as MethodDefinition;
  const champ = d.projectFields.find((f) => f.key === 'criticite')!;
  champ.options = structuredClone(NIVEAUX);
  return d;
}
/** La même, sans criticité désignée (la question reste une question ordinaire). */
function sansCriticite(): MethodDefinition {
  const d = methode();
  delete (d as { projectCriticality?: unknown }).projectCriticality;
  return d;
}
const champ = (d: MethodDefinition, key: string): FieldDef => d.projectFields.find((f) => f.key === key)!;

describe('SM-15 (1) : sans criticité, rien de criticité', () => {
  it('les méthodes fournies n’ont aucune criticité', () => {
    expect(FOURNIES).toHaveLength(118); // + Kanban 2.7.0 (D-1497) ; + Événement 1.2.0 et Services 2.7.0 (D-1376, D-1377) ; + Tableau libre 1.3.0, Kanban 2.6.0, Management de projet 2.5.0 et Cycle en V 2.7.0 (D-1231, D-1232) ; + quatre versions de D-1110 à D-1116 ; + phases 1.17.0 et huit des dix versions de D-870 à D-873 ; + cinq méthodes par type de projet (D-809) et cinq versions avec les enseignements (D-811) ; + Scrum 2.6.0, Agile itératif 1.6.0 et Hybride 1.6.0 (D-803) ; + simple 1.17.0 et phases 1.15.0 (revue du 28/12) ; + Scrum 2.5.0, Agile itératif 1.5.0 et Hybride 1.5.0 (D-709) ; + builtin.simple 1.16.0 et builtin.phases 1.14.0 (D-674) ; + builtin.simple 1.15.0 et builtin.phases 1.13.0 (mots-finaux) ; + huit des dix versions de la bibliothèque et builtin.blank 1.2.0 (suite de STU-08) ; + builtin.phases 1.12.0 (STU-08) ; + builtin.simple 1.14.0 (STU-08) ; + builtin.simple 1.13.0 et builtin.phases 1.11.0 (S6, D-443) ; + builtin.simple 1.12.0 et builtin.phases 1.10.0 (D-393) ; + builtin.simple 1.11.0 et builtin.phases 1.9.0 (D-386) ; 41 + huit des dix versions de D-294 et builtin.phases 1.4.0, + builtin.simple 1.7.0 et builtin.phases 1.5.0 (audit du 2026-12-11), + builtin.simple 1.8.0 et builtin.phases 1.6.0 (D-335), + builtin.simple 1.9.0 et builtin.phases 1.7.0 (D-352), + builtin.simple 1.10.0 et builtin.phases 1.8.0 (D-362) (agilepm et safe exclus de FOURNIES) : voir D-265, D-271 et D-294
    for (const d of FOURNIES) {
      expect(criticalityState(d), d.key).toBe('none');
      expect(criticalityOf(d), d.key).toBeNull();
    }
  });
  it('retirer une criticité absente rend la même définition, au même objet', () => {
    for (const d of FOURNIES) {
      expect(setCriticality(d, null)).toBe(d);
      expect(reconcileCriticality(d)).toBe(d);
    }
  });
  it('une question en liste non désignée n’est pas une criticité', () => {
    const d = sansCriticite();
    expect(criticalityState(d)).toBe('none');
    expect(criticalityOf(d)).toBeNull();
  });
});

describe('SM-15 : les niveaux sont les options du champ désigné, dans l’ordre', () => {
  it('trois niveaux, rangs 0, 1, 2, libellés et clés de la liste', () => {
    const c = criticalityOf(methode());
    expect(c).not.toBeNull();
    expect(c!.field.key).toBe('criticite');
    expect(c!.levels).toEqual([
      { key: 'standard', label: 'Standard', rank: 0 },
      { key: 'elevee', label: 'Élevée', rank: 1 },
      { key: 'critique', label: 'Critique', rank: 2 },
    ]);
    expect(c!.computed).toBe(false);
    expect(criticalityState(methode())).toBe('ready');
  });
  it('un champ calculé par une formule est signalé « calculé »', () => {
    const d = methode();
    champ(d, 'criticite').formula = { field: 'autre' };
    expect(criticalityOf(d)!.computed).toBe(true);
  });
  it('désignation sans champ, ou champ qui n’est pas une liste à choix unique : « dangling », aucun niveau', () => {
    const absent = methode();
    absent.projectCriticality = { field: 'inconnu' };
    expect(criticalityState(absent)).toBe('dangling');
    expect(criticalityOf(absent)).toBeNull();
    const texte = methode();
    champ(texte, 'criticite').type = 'text';
    expect(criticalityState(texte)).toBe('dangling');
    const multiple = methode();
    champ(multiple, 'criticite').type = 'multienum';
    expect(criticalityState(multiple)).toBe('dangling');
  });
});

describe('SM-15 (3) : « au moins »', () => {
  const niveaux = () => criticalityOf(methode())!.levels;
  it('« au moins Élevée » est vrai pour Élevée et Critique, faux pour Standard', () => {
    expect(levelAtLeast(niveaux(), 'elevee', 'elevee')).toBe(true);
    expect(levelAtLeast(niveaux(), 'critique', 'elevee')).toBe(true);
    expect(levelAtLeast(niveaux(), 'standard', 'elevee')).toBe(false);
  });
  it('« au moins » le plus bas vaut pour tous, « au moins » le plus haut pour lui seul', () => {
    expect(niveaux().map((n) => levelAtLeast(niveaux(), n.key, 'standard'))).toEqual([true, true, true]);
    expect(niveaux().map((n) => levelAtLeast(niveaux(), n.key, 'critique'))).toEqual([false, false, true]);
  });
  it('valeur vide ou inconnue, seuil inconnu : faux, jamais une exception', () => {
    for (const v of [null, undefined, '', 'inconnu']) expect(levelAtLeast(niveaux(), v, 'standard')).toBe(false);
    expect(levelAtLeast(niveaux(), 'critique', 'inconnu')).toBe(false);
    expect(levelAtLeast([], 'critique', 'critique')).toBe(false);
  });
  it('levelsAtLeast : les niveaux concernés, dans l’ordre', () => {
    expect(levelsAtLeast(niveaux(), 'elevee').map((n) => n.key)).toEqual(['elevee', 'critique']);
    expect(levelsAtLeast(niveaux(), 'standard').map((n) => n.key)).toEqual(['standard', 'elevee', 'critique']);
    expect(levelsAtLeast(niveaux(), 'inconnu')).toEqual([]);
  });
  it('describeAtLeast : une phrase en clair avec les libellés de la méthode', () => {
    expect(describeAtLeast(niveaux(), 'elevee')).toBe('au moins Élevée : Élevée, Critique');
    expect(describeAtLeast(niveaux(), 'critique')).toBe('au moins Critique : Critique');
    expect(describeAtLeast(niveaux(), 'inconnu')).toBe('');
  });
});

describe('SM-15 (2) : renommer trois niveaux ne casse aucune règle', () => {
  it('libellés changés : mêmes clés, mêmes rangs, mêmes réponses, aucun problème de contrôle', () => {
    const avant = methode();
    expect(validateMethodDefinition(avant).issues).toEqual([]);
    const apres = structuredClone(avant);
    champ(apres, 'criticite').options = champ(apres, 'criticite').options!.map((o, i) => ({ ...o, label: ['Courant', 'Sensible', 'Vital'][i]! }));
    const a = criticalityOf(avant)!.levels;
    const b = criticalityOf(apres)!.levels;
    expect(b.map((n) => [n.key, n.rank])).toEqual(a.map((n) => [n.key, n.rank]));
    expect(b.map((n) => n.label)).toEqual(['Courant', 'Sensible', 'Vital']);
    for (const n of a) for (const s of a) expect(levelAtLeast(b, n.key, s.key)).toBe(levelAtLeast(a, n.key, s.key));
    expect(validateMethodDefinition(apres).issues).toEqual([]);
    expect(describeAtLeast(b, 'elevee')).toBe('au moins Sensible : Sensible, Vital');
    // La règle de la méthode lit toujours la clé : sa définition n'a pas bougé.
    expect(canonicalJson(apres.conditionalRules)).toBe(canonicalJson(avant.conditionalRules));
  });
  it('déplacer un niveau change son rang (l’ordre de la liste est le sens), jamais sa clé', () => {
    const d = methode();
    const [bas, ...suite] = champ(d, 'criticite').options!;
    champ(d, 'criticite').options = [...suite, bas!];
    const n = criticalityOf(d)!.levels;
    expect(n.map((x) => x.key)).toEqual(['elevee', 'critique', 'standard']);
    expect(levelAtLeast(n, 'standard', 'elevee')).toBe(true);
  });
});

describe('SM-15 (5) : une seule criticité, choisie parmi les listes à choix unique', () => {
  it('désigner une liste du projet, puis une autre, remplace ; sans toucher à l’entrée', () => {
    const d = sansCriticite();
    d.projectFields.push({ key: 'urgence', label: 'Urgence', type: 'enum', options: [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }] } as FieldDef);
    const avant = canonicalJson(d);
    const un = setCriticality(d, 'criticite');
    expect(un.projectCriticality).toEqual({ field: 'criticite' });
    expect(canonicalJson(d)).toBe(avant);
    const deux = setCriticality(un, 'urgence');
    expect(deux.projectCriticality).toEqual({ field: 'urgence' });
    expect(criticalityOf(deux)!.levels.map((n) => n.key)).toEqual(['a', 'b']);
  });
  it('un champ absent, un texte, un choix multiple, un nombre : refusés, définition inchangée (même objet)', () => {
    const d = sansCriticite();
    d.projectFields.push({ key: 'zone', label: 'Zone', type: 'multienum', options: [{ key: 'n', label: 'N' }] } as FieldDef);
    for (const k of ['inconnu', 'zone', 'title']) expect(setCriticality(d, k)).toBe(d);
    const texte = d.projectFields.find((f) => f.type === 'text' || f.type === 'number');
    if (texte) expect(setCriticality(d, texte.key)).toBe(d);
  });
  it('retirer : le membre disparaît (pas de clé à `undefined`) ; la question reste', () => {
    const d = setCriticality(methode(), null);
    expect('projectCriticality' in d).toBe(false);
    expect(champ(d, 'criticite')).toBeDefined();
  });
});

describe('SM-15 (7) : ôter la question ou changer son type ne laisse pas de référence cassée', () => {
  it('champ retiré : la désignation disparaît avec lui', () => {
    const d = methode();
    d.projectFields = d.projectFields.filter((f) => f.key !== 'criticite');
    const r = reconcileCriticality(d);
    expect('projectCriticality' in r).toBe(false);
  });
  it('champ passé en texte ou en choix multiple : la désignation disparaît', () => {
    for (const type of ['text', 'multienum'] as const) {
      const d = methode();
      champ(d, 'criticite').type = type;
      expect('projectCriticality' in reconcileCriticality(d), type).toBe(false);
    }
  });
  it('désignation valide : même objet ; ne modifie jamais son entrée', () => {
    const d = methode();
    expect(reconcileCriticality(d)).toBe(d);
    const casse = methode();
    casse.projectFields = casse.projectFields.filter((f) => f.key !== 'criticite');
    const avant = canonicalJson(casse);
    reconcileCriticality(casse);
    expect(canonicalJson(casse)).toBe(avant);
  });
});

describe('SM-15 (6) : la forme la plus ancienne qui suffit (SM-13)', () => {
  it('v1 + criticité désignée : brouillon accepté, rendu en format 2 ; criticité retirée : format 1', () => {
    const v1 = structuredClone(FOURNIES.find((d) => d.key === 'builtin.phases')!);
    v1.key = 'user.sm15v1';
    v1.projectFields.push({ key: 'niveau', label: 'Niveau', type: 'enum', options: structuredClone(NIVEAUX) } as FieldDef);
    expect(v1.formatVersion).toBe(1);
    const avec = validateMethodDraft(setCriticality(v1, 'niveau'));
    expect(avec.issues).toEqual([]);
    expect(avec.definition!.formatVersion).toBe(2);
    expect(avec.definition!.projectCriticality).toEqual({ field: 'niveau' });
    const sans = validateMethodDraft(setCriticality(setCriticality(v1, 'niveau'), null));
    expect(sans.issues).toEqual([]);
    expect(sans.definition!.formatVersion).toBe(1);
    expect(canonicalJson(sans.definition)).toBe(canonicalJson(v1));
  });
});
