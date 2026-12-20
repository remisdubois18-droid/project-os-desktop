/**
 * BAO-12, étape 1 — « Partir de l'exemple recommandé » : fonction pure. Elle ajoute ce qui manque (type, champs, statuts, bloc)
 * sans jamais remplacer un élément de même clé ; une méthode « Cinq temps » garde son type `partie_prenante`.
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { simpleMethod_1_3_0 } from '../../src/core/methods/builtin';
import { cinqTemps_2_0_0 } from '../../src/core/methods/library/cinq-temps-2.0.0';
import {
  RECOMMENDED_STAKEHOLDER_TYPE,
  RECOMMENDED_STAKEHOLDER_WORKFLOW,
  computeStakeholderRegister,
  recommendedStakeholderAdditions,
  resolveStakeholdersConfig,
  withRecommendedStakeholders,
} from '../../src/core/stakeholders';

const simple = (): MethodDefinition => structuredClone(simpleMethod_1_3_0);
const cinq = (): MethodDefinition => structuredClone(cinqTemps_2_0_0);
const typeOf = (d: MethodDefinition) => d.objectTypes.find((t) => t.key === 'partie_prenante');

describe('exemple recommandé des parties prenantes', () => {
  it('méthode sans rien : ajoute le type, ses statuts et le bloc ; la définition reste valide', () => {
    const before = simple();
    const after = withRecommendedStakeholders(before);
    expect(before).toEqual(simple()); // la définition reçue n'est pas modifiée
    expect(validateMethodDefinition(after).issues).toEqual([]);
    expect(typeOf(after)!.fields.map((f) => [f.key, f.type])).toEqual([
      ['personne', 'person'],
      ['influence', 'enum'],
      ['interet', 'enum'],
      ['attentes', 'longtext'],
      ['communication', 'longtext'],
    ]);
    expect(after.workflows.some((w) => w.key === 'partie_prenante')).toBe(true);
    expect(resolveStakeholdersConfig(after).config!.types[0]).toMatchObject({ typeKey: 'partie_prenante', personField: 'personne' });
    expect(recommendedStakeholderAdditions(before)).toEqual([
      'type d’élément « Partie prenante »',
      'type d’élément « Communication prévue »',
      'statuts « Suivi des parties prenantes »',
      'statuts « Suivi du plan de communication »',
      'configuration « Parties prenantes » (registre et carte)',
      'tableau « Qui fait quoi » sur « Actions »',
      'plan de communication (« Plan de communication »)',
    ]);
  });

  it('minimisation : l’exemple ne porte aucune coordonnée (ni courriel, ni téléphone, ni adresse, ni organisme)', () => {
    const fields = typeOf(withRecommendedStakeholders(simple()))!.fields;
    expect(fields.some((f) => f.type === 'url')).toBe(false);
    expect(fields.map((f) => `${f.key} ${f.label}`).join(' ')).not.toMatch(/courriel|mail|t[ée]l[ée]phone|adresse|organisme/i);
  });

  it('« Cinq temps » : le type existant est gardé tel quel, seul le champ « personne » et le bloc sont ajoutés', () => {
    const before = cinq();
    const after = withRecommendedStakeholders(before);
    expect(validateMethodDefinition(after).issues).toEqual([]);
    const kept = typeOf(before)!;
    const now = typeOf(after)!;
    expect({ ...now, fields: now.fields.filter((f) => f.key !== 'personne') }).toEqual(kept);
    expect(now.fields.at(-1)).toMatchObject({ key: 'personne', type: 'person' });
    // Seuls ajouts hors du type gardé : le type du plan de communication et ses statuts (étape 3).
    expect(after.workflows.filter((w) => w.key !== 'communication_prevue')).toEqual(before.workflows);
    expect(after.objectTypes.map((t) => t.key)).toEqual([...before.objectTypes.map((t) => t.key), 'communication_prevue']);
    expect(after.objectTypes.slice(0, -1).filter((t) => t.key !== 'partie_prenante')).toEqual(before.objectTypes.filter((t) => t.key !== 'partie_prenante'));
    // L'échelle de « Cinq temps » va de la plus forte à la plus faible : le bloc le dit, la carte reste dans le bon sens.
    expect(resolveStakeholdersConfig(after).config!.types[0]).toMatchObject({ scale: 'descending', personField: 'personne' });
    expect(recommendedStakeholderAdditions(before).filter((a) => a.includes('Partie prenante') || a.includes('configuration'))).toEqual([
      'champ « Personne » du type « Partie prenante »',
      'configuration « Parties prenantes » (registre et carte)',
    ]);
  });

  it('un bloc déjà là n’est jamais remplacé ; rien à ajouter la seconde fois', () => {
    const once = withRecommendedStakeholders(simple());
    const marked = structuredClone(once);
    (marked.modules!.stakeholders as { types: { cells?: unknown }[] }).types[0]!.cells = [];
    marked.objectTypes.find((t) => t.key === 'partie_prenante')!.label = 'Acteur';
    const twice = withRecommendedStakeholders(marked);
    expect(twice).toEqual(marked);
    expect(recommendedStakeholderAdditions(marked)).toEqual([]);
  });

  it('un champ de même clé mais d’une autre sorte n’est pas remplacé, et le bloc ne le désigne pas', () => {
    const d = simple();
    d.objectTypes.push({ key: 'partie_prenante', label: 'Acteur', pluralLabel: 'Acteurs', refPrefix: 'AC', traits: [], fields: [{ key: 'personne', label: 'Qui', type: 'text' }] });
    const after = withRecommendedStakeholders(d);
    const t = typeOf(after)!;
    expect(t.fields.find((f) => f.key === 'personne')).toEqual({ key: 'personne', label: 'Qui', type: 'text' });
    expect(t.label).toBe('Acteur');
    const cfg = resolveStakeholdersConfig(after);
    expect(cfg.issues).toEqual([]);
    expect(cfg.config!.types[0]!.personField).toBeUndefined();
  });

  it('les autres blocs de modules sont gardés', () => {
    const d = simple();
    d.modules = { autre: { a: 1 } };
    expect(withRecommendedStakeholders(d).modules!.autre).toEqual({ a: 1 });
  });

  it('type existant à échelles de sens différents (relance 1) : le bloc donne le sens de chaque axe', () => {
    const before = simple();
    const type = structuredClone(RECOMMENDED_STAKEHOLDER_TYPE);
    type.fields.find((f) => f.key === 'influence')!.options!.reverse(); // influence : forte → faible ; intérêt inchangé
    before.objectTypes.push(type);
    before.workflows.push(structuredClone(RECOMMENDED_STAKEHOLDER_WORKFLOW));
    const after = withRecommendedStakeholders(before);
    expect(validateMethodDefinition(after).issues).toEqual([]);
    const cfg = resolveStakeholdersConfig(after).config!.types[0]!;
    expect(cfg.scale).toBeUndefined();
    expect(cfg).toMatchObject({ influenceScale: 'descending' });
    expect(cfg.interestScale).toBeUndefined();
    const reg = computeStakeholderRegister(after, cfg, []);
    expect(reg.map.influences.map((o) => o.key)).toEqual(['forte', 'moyenne', 'faible']);
    expect(reg.map.interests.map((o) => o.key)).toEqual(['faible', 'moyen', 'fort']);

    // L'inverse : intérêt seul écrit du plus fort au plus faible.
    const autre = simple();
    const type2 = structuredClone(RECOMMENDED_STAKEHOLDER_TYPE);
    type2.fields.find((f) => f.key === 'interet')!.options!.reverse();
    autre.objectTypes.push(type2);
    autre.workflows.push(structuredClone(RECOMMENDED_STAKEHOLDER_WORKFLOW));
    const cfg2 = resolveStakeholdersConfig(withRecommendedStakeholders(autre)).config!.types[0]!;
    expect(cfg2.scale).toBeUndefined();
    expect(cfg2.influenceScale).toBeUndefined();
    expect(cfg2).toMatchObject({ interestScale: 'descending' });
  });
});
