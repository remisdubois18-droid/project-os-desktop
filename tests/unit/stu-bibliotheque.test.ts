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
 * Empreintes des versions livrées : une version figée ne change plus. Gel effectif à la livraison de stu-T3a, après
 * l'intégration de stu-C1 (contrat des éléments de départ) ; avant, ces valeurs suivent le brouillon.
 */
const FROZEN: Record<string, string> = {
  'pret.etapes@1.0.0': '87ffa343d5d965f18cb1966696230e387e1f6030a9a1a3b7f2476ce8c7ed25f6',
  'pret.iterations_courtes@1.0.0': '7fb3a4077df7eabd1c451ead5e9d1d56bd0d87fa610204e8d7b8b2e4b453a3ea',
  'pret.flux@1.0.0': 'f31c10d0e8abb1e321d9ecad2e86d8f2d2bf99295388834a6d17a6e76395aaed',
  'pret.cycle_v@1.0.0': '126c3842da9836db2d66d776e326b860cd4e1c4257d18ec0fe14c4c905e3c831',
};

const EX = 'Valeurs d’exemple, modifiables dans Méthodes';
const MARKS = /ITIL|PRINCE2|PMBOK|PMI\b|PeopleCert|AXELOS/;
const all = METHOD_LIBRARY.map((e) => e.definition);
const typeWith = (def: MethodDefinition, trait: Trait) => def.objectTypes.find((t) => t.traits.includes(trait));

describe('stu-T3a : bibliothèque des méthodes prêtes à l’emploi', () => {
  it('quatre méthodes de stu-T3a, clés réservées `pret.`, jamais parmi les méthodes installées d’office (Q-STU-6)', () => {
    expect(all.map((d) => `${d.key}@${d.version}`)).toEqual(expect.arrayContaining(Object.keys(FROZEN)));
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
          expect(name).toMatch(new RegExp(`\\(inspirée d[eu] (?:la |du )?${mark}®[^)]*\\)$`));
          expect(description.startsWith(`${mark}® est une marque déposée de `)).toBe(true);
          expect(description).toContain('n’est ni affiliée ni approuvée');
        } else {
          expect(description).not.toMatch(MARKS);
        }
      });

      it('aucune règle d’organisation, aucun livrable « Expression de besoin », aucun nom de méthode fournie', () => {
        const text = JSON.stringify(def);
        expect(text).not.toMatch(/Exempleville|Expression[ _]de[ _]besoin|Expression_Besoin/i);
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

  it('témoin : un bloc des risques absent ou un type document retiré sont détectés par ces contrôles', () => {
    const def = structuredClone(METHOD_LIBRARY[0]!.definition);
    delete def.modules!.risks;
    expect(validateRisksBlock(def.modules?.risks, def).length).toBeGreaterThan(0);
    const noDoc = { ...def, objectTypes: def.objectTypes.filter((t) => !t.traits.includes('document')) };
    expect(typeWith(noDoc, 'document')).toBeUndefined();
  });
});
