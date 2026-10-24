/**
 * stu-T3a — Bibliothèque des méthodes prêtes à l'emploi (REV-PI-4, Q-STU-1 à Q-STU-7) : complétude de chaque méthode
 * (socle de la fiche STU §3.2), validité avec les validateurs réels, zéro alerte de simulation, éléments de départ
 * corrects, mentions de marque, absence de toute règle d'organisation ; versions figées (empreintes épinglées).
 */
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { MethodDefinition, Trait } from '../../src/core/contracts/method';
import { canonicalJson } from '../../src/core/domain/canonical';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { validateFinanceBlock } from '../../src/core/finance/config';
import { validateMeetingsConfig } from '../../src/core/meetings/config';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';
import { METHOD_LIBRARY, METHOD_LIBRARY_PREFIX } from '../../src/core/methods/library';
import { validateRisksBlock } from '../../src/core/risks/config';
import { isLibraryKey, libraryEntryState, matchesLibrary } from '../../src/core/studio/library';
import { simulateMethod } from '../../src/core/studio/simulation';
import { starterBlockIssues, starterItems } from '../../src/core/studio/starter-items';

/**
 * Empreintes des versions livrées : une version figée ne change plus. Gel effectif à la livraison de chaque tranche
 * (stu-T3a, stu-T3b), intégration seulement après celle de stu-C1 (contrat des éléments de départ).
 */
const FROZEN: Record<string, string> = {
  'pret.etapes@1.0.0': '4bdbcbc4f3bd579457aa0d63c66702ecfb12036b39d2617d3dcef8fd629aca09',
  'pret.iterations_courtes@1.0.0': 'c605d474787943411bbc2cfc195dfbed5cb68581a5b380ec7402610895c80c8e',
  'pret.flux@1.0.0': '5bce908e4d1f1e85b2eb88829270458ef479b44c595a25dc567c5061aeefc240',
  'pret.cycle_v@1.0.0': 'cef8a562ea9e1e3a7c73ec9334c3c45f2908417da7c8b76504a7e01a0d1ab350',
  'pret.services@1.0.0': '13d0e5e74d8e022370cd9448d2c164ea4b821ae216aa64dd179412a9517f93c3',
  'pret.agile@1.0.0': '8a1238507bc4d971f8ad6cb4d605b17cce834580b435864c14b685b1ac43bd88',
  'pret.cinq_temps@1.0.0': '1215eda764b558338e4225e60048d3a7ae8018df76377c0de62e3c9ff207224e',
  'pret.hybride@1.0.0': '21044714a69960f65d5f9844b6d56126a3492a915af759f4876748282f61e915',
};

const EX = 'Valeurs d’exemple, modifiables dans Méthodes';
const MARKS = /ITIL|PRINCE2|PMBOK|PMI\b|PeopleCert|AXELOS/;
const all = METHOD_LIBRARY.map((e) => e.definition);
const typeWith = (def: MethodDefinition, trait: Trait) => def.objectTypes.find((t) => t.traits.includes(trait));

describe('stu-T3a : bibliothèque des méthodes prêtes à l’emploi', () => {
  it('huit méthodes (stu-T3a et stu-T3b), clés réservées `pret.`, jamais parmi les méthodes installées d’office (Q-STU-6)', () => {
    expect(all.map((d) => `${d.key}@${d.version}`)).toEqual(expect.arrayContaining(Object.keys(FROZEN)));
    expect(Object.keys(FROZEN)).toHaveLength(8);
    for (const d of all) expect(d.key.startsWith(METHOD_LIBRARY_PREFIX) && isLibraryKey(d.key)).toBe(true);
    expect(BUILTIN_METHODS.some((m) => isLibraryKey(m.key))).toBe(false);
    const ids = all.map((d) => `${d.key}@${d.version}`);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('empreintes épinglées (version figée)', () => {
    for (const d of all) {
      const id = `${d.key}@${d.version}`;
      const sum = createHash('sha256').update(canonicalJson(d)).digest('hex');
      if (FROZEN[id]) expect(sum, id).toBe(FROZEN[id]);
      else expect(id in FROZEN, `${id} : empreinte à épingler`).toBe(true);
    }
  });

  for (const def of all) {
    describe(def.key, () => {
      it('valide, blocs de modules sans problème avec les validateurs réels, zéro alerte de simulation', () => {
        const v = validateMethodDefinition(def);
        expect(v.issues).toEqual([]);
        expect(validateRisksBlock(def.modules?.risks, def)).toEqual([]);
        expect(validateFinanceBlock(def.modules?.finance, def)).toEqual([]);
        expect(validateMeetingsConfig(def.modules?.meetings).issues).toEqual([]);
        expect(starterBlockIssues(def)).toEqual([]);
        expect(simulateMethod(def).warnings).toBe(0);
      });

      it('socle complet (§3.2) : actions, décisions, réunions, documents, risques, budget, charge, phases, jalons, vues, rôles, départ', () => {
        const action = typeWith(def, 'action');
        expect(action, 'type action').toBeDefined();
        expect(action!.roles?.assignee && (action!.roles?.start || action!.roles?.due)).toBeTruthy();
        expect(typeWith(def, 'decision')).toBeDefined();
        expect(typeWith(def, 'meeting')).toBeDefined();
        expect(typeWith(def, 'document')?.fields.some((f) => f.key === 'nature' && f.type === 'enum')).toBe(true);
        expect(typeWith(def, 'risk')).toBeDefined();
        expect(typeWith(def, 'cost')).toBeDefined();
        const meetings = def.modules?.meetings as { meetingTypes: unknown[] };
        expect(meetings.meetingTypes.length).toBeGreaterThanOrEqual(2);
        expect((def.modules?.finance as { workload?: { types: { typeKey: string }[] } }).workload?.types[0]?.typeKey).toBe(action!.key);
        expect(def.projectFields.some((f) => f.key === 'enveloppe_budgetaire')).toBe(true);
        expect(def.phases.length).toBeGreaterThanOrEqual(2);
        expect(def.phases.some((p) => (p.exit?.checks.length ?? 0) > 0)).toBe(true);
        expect(def.phases.every((p) => (p.deliverableTypes ?? []).length > 0)).toBe(true);
        expect(def.closure?.checks.length).toBeGreaterThan(0);
        expect(def.views.some((v) => v.kind === 'kanban')).toBe(true);
        expect(def.views.some((v) => v.kind === 'timeline')).toBe(true);
        expect(def.views.some((v) => v.kind === 'calendar')).toBe(true);
        expect(def.dashboard?.cards.length).toBeGreaterThan(0);
        expect((def.projectRoles ?? []).length).toBeGreaterThan(0);
        expect(starterItems(def).length).toBeGreaterThanOrEqual(3);
        expect(starterItems(def).length).toBeLessThanOrEqual(8);
      });

      it('valeurs marquées « exemple, modifiable » : description de la méthode et des types porteurs d’exemples', () => {
        expect(def.description).toContain(EX);
        for (const trait of ['risk', 'cost', 'document'] as const) expect(typeWith(def, trait)!.description, trait).toContain(EX);
      });

      it('marques : seulement dans le nom (mention courte) et la description (mention complète en tête) ; nom de 105 caractères au plus', () => {
        expect(def.name.length).toBeLessThanOrEqual(105);
        const { name, description, ...rest } = def;
        expect(JSON.stringify(rest)).not.toMatch(MARKS);
        const mark = name.match(MARKS)?.[0];
        if (mark) {
          expect(name).toMatch(new RegExp(`\\(inspirée (?:de |du |d’)${mark}®[^)]*\\)$`));
          expect(description).toMatch(new RegExp(`^${mark}® est une marque déposée (?:de |du )`));
          expect(description).toContain('n’est ni affiliée ni approuvée');
        } else {
          expect(description).not.toMatch(MARKS);
        }
      });

      it('aucune règle d’organisation, aucun livrable « Expression de besoin », aucun nom de méthode fournie', () => {
        const text = JSON.stringify(def);
        expect(text).not.toMatch(/Montlu[cç]on|Expression[ _]de[ _]besoin|Expression_Besoin/i);
        expect(`${def.name} ${def.description}`).not.toMatch(/Méthode simple|Méthode par phases|Méthode vierge/);
      });
    });
  }

  it('origine « prête à l’emploi » seulement pour le contenu exact ; états d’une entrée dans l’espace', () => {
    const entry = METHOD_LIBRARY[0]!;
    expect(matchesLibrary(entry.definition)).toBe(true);
    expect(matchesLibrary({ ...entry.definition, name: 'Autre' })).toBe(false);
    expect(matchesLibrary({ ...entry.definition, version: '9.9.9' })).toBe(false);
    const summary = (status: 'draft' | 'published' | 'deprecated') =>
      [{ key: entry.definition.key, version: entry.definition.version, status }] as unknown as Parameters<typeof libraryEntryState>[1];
    expect(libraryEntryState(entry, [], null)).toBe('absent');
    expect(libraryEntryState(entry, summary('published'), true)).toBe('added');
    expect(libraryEntryState(entry, summary('deprecated'), true)).toBe('deprecated');
    expect(libraryEntryState(entry, summary('published'), false)).toBe('key_taken');
    expect(libraryEntryState(entry, summary('draft'), null)).toBe('key_taken');
  });

  it('témoin : un bloc des risques absent est détecté par ces contrôles', () => {
    const def = structuredClone(METHOD_LIBRARY[0]!.definition);
    delete def.modules!.risks;
    expect(validateRisksBlock(def.modules?.risks, def).length).toBeGreaterThan(0);
  });
});
