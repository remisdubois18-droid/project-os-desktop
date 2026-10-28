/**
 * A2-METHODES-DOCUMENT : les trois méthodes fournies reçoivent un type « Document » par de NOUVELLES versions
 * (simple 1.6.0, par phases 1.3.0, vierge 1.1.0). Les versions publiées ne bougent pas, les numéros retirés restent réservés.
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { typesWithTrait } from '../../src/core/domain/method-model';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';
import { milestoneProblems } from '../../src/core/studio/milestone-editing';
import { simulateMethod } from '../../src/core/studio/simulation';

const find = (key: string, version: string): MethodDefinition | undefined => BUILTIN_METHODS.find((m) => m.key === key && m.version === version);

/** [clé, ancienne version, nouvelle version] */
const PAIRS: ReadonlyArray<[string, string, string]> = [
  ['builtin.simple', '1.3.0', '1.6.0'],
  ['builtin.phases', '1.0.0', '1.3.0'],
  ['builtin.blank', '1.0.0', '1.1.0'],
];

const INTERNAL_WORDS = /trait|type d['’]usage|workflow|statut documentaire|rattachement|association|empreinte|convertisseur|Studio|\(s\)/i;

describe('A2 — catalogue des méthodes fournies', () => {
  it.each([
    ['builtin.simple', '1.3.0'],
    ['builtin.simple', '1.6.0'],
    ['builtin.phases', '1.0.0'],
    ['builtin.phases', '1.3.0'],
    ['builtin.blank', '1.0.0'],
    ['builtin.blank', '1.1.0'],
  ])('%s %s est au catalogue', (key, version) => {
    expect(find(key, version), `${key}@${version}`).toBeDefined();
  });

  it('aucune version retirée n’est au catalogue', () => {
    const ids = BUILTIN_METHODS.map((m) => `${m.key}@${m.version}`);
    for (const id of ['builtin.simple@1.4.0', 'builtin.simple@1.5.0', 'builtin.phases@1.1.0', 'builtin.phases@1.2.0']) expect(ids).not.toContain(id);
  });

  describe.each(PAIRS)('%s : %s → %s', (key, oldV, newV) => {
    const oldDef = find(key, oldV);
    const newDef = find(key, newV);

    it('la nouvelle version = l’ancienne plus exactement le type, le flux et la description', () => {
      expect(oldDef).toBeDefined();
      expect(newDef).toBeDefined();
      const stripped = structuredClone(newDef!);
      stripped.version = oldDef!.version;
      stripped.description = oldDef!.description;
      expect(stripped.objectTypes.map((t) => t.key).slice(-1)).toEqual(['document']);
      expect(stripped.workflows.map((w) => w.key).slice(-1)).toEqual(['document']);
      stripped.objectTypes = stripped.objectTypes.filter((t) => t.key !== 'document');
      stripped.workflows = stripped.workflows.filter((w) => w.key !== 'document');
      expect(stripped).toEqual(oldDef);
    });

    it('le type « Document » est sans champ obligatoire, sans calcul ni règle ; le flux a deux états sans transition', () => {
      const type = newDef!.objectTypes.find((t) => t.key === 'document')!;
      expect(type).toMatchObject({ key: 'document', label: 'Document', pluralLabel: 'Documents', refPrefix: 'DOC', traits: ['document'], workflow: 'document' });
      expect(type.fields.map((f) => [f.key, f.type])).toEqual([
        ['redacteur', 'person'],
        ['echeance', 'date'],
        ['description', 'longtext'],
      ]);
      expect(type.fields.some((f) => f.required)).toBe(false);
      expect(type.fields.some((f) => 'formula' in f || 'computed' in f)).toBe(false);
      expect(type.rules ?? []).toEqual([]);
      expect(type.roles).toEqual({ assignee: 'redacteur', due: 'echeance', description: 'description' });
      const flow = newDef!.workflows.find((w) => w.key === 'document')!;
      expect(flow.initial).toBe('en_cours');
      expect(flow.states.map((s) => [s.key, s.label, s.category])).toEqual([
        ['en_cours', 'En cours', 'active'],
        ['termine', 'Terminé', 'done'],
      ]);
      expect(flow.transitions ?? []).toEqual([]);
    });

    it('typesWithTrait(document) : vide avant, non vide après', () => {
      expect(typesWithTrait(oldDef!, 'document')).toEqual([]);
      expect(typesWithTrait(newDef!, 'document').map((t) => t.key)).toEqual(['document']);
    });

    it('valide, zéro alerte de simulation, aucun problème de jalon', () => {
      expect(validateMethodDefinition(newDef!).issues).toEqual([]);
      expect(simulateMethod(newDef!).warnings).toBe(0);
      expect(milestoneProblems(newDef!)).toEqual([]);
    });

    it('aucun mot interne dans les textes ajoutés', () => {
      const type = newDef!.objectTypes.find((t) => t.key === 'document')!;
      const flow = newDef!.workflows.find((w) => w.key === 'document')!;
      const texts = [newDef!.description, type.label, type.pluralLabel, type.description ?? '', ...type.fields.flatMap((f) => [f.label, f.description ?? '']), flow.label, ...flow.states.map((s) => s.label)];
      for (const t of texts) expect(t, t).not.toMatch(INTERNAL_WORDS);
    });
  });

  it('le type « Document » est identique dans les trois méthodes', () => {
    const types = PAIRS.map(([k, , n]) => find(k, n)!.objectTypes.find((t) => t.key === 'document'));
    expect(types[1]).toEqual(types[0]);
    expect(types[2]).toEqual(types[0]);
    const flows = PAIRS.map(([k, , n]) => find(k, n)!.workflows.find((w) => w.key === 'document'));
    expect(flows[1]).toEqual(flows[0]);
    expect(flows[2]).toEqual(flows[0]);
  });

  it('descriptions : documents annoncés ; « Studio » disparaît de la vierge', () => {
    expect(find('builtin.simple', '1.6.0')!.description).toContain('documents. Aucune phase imposée.');
    expect(find('builtin.phases', '1.3.0')!.description).toContain('Les documents du projet sont rangés dans l’onglet « Documents ».');
    const blank = find('builtin.blank', '1.1.0')!.description;
    expect(blank).toContain('et des documents');
    expect(blank).not.toContain('Studio');
    expect(blank).toContain('Méthodes');
  });
});
