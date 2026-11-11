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
  'pret.iterations_courtes@1.0.0': '321decec3f194bb6c2e25a9303adb97acbc293d7f34bbaa47f8efad4aa98006c',
  'pret.flux@1.0.0': 'c1df5288fa8adc4dd06c84c3c7cd75699721fb51101e335258e11363d85bcff1',
  'pret.cycle_v@1.0.0': '7f25da1e4ad82cc2e950e619ba4297aeca0a0a4f78aed555741c3e1aa56a4d6e',
  'pret.services@1.0.0': '90054e0433dee7308030d880e08d7e5495a17c0078d3c1425f262fad68a51b85',
  'pret.agile@1.0.0': '1c6221c87aa3904bf0012a7bafc31233496bc34deb1384765016226cad1a5949',
  'pret.cinq_temps@1.0.0': 'bdcb78efe48a5192ef187d46c546854f68ee4bd2175430fae53cf79a7dc6d9c6',
  'pret.hybride@1.0.0': 'a3ef9a1517d9bf2e1fab3dd0de464f34e055a115ec4da7d8a30a313a861b10eb',
  // SM-31 et SM-32 : nouvelles versions 2.0.0, gelées à la livraison ; les 1.0.0 ci-dessus restent intactes.
  'pret.etapes@2.0.0': '0d4dd6b4017ce1689b05238c3e2b904ea86766118afb8e17e13c753c35176c28',
  'pret.cinq_temps@2.0.0': '90ecdab552beb957b459fc367dfba4f0aef6f4b201ae649982daf45bc4077f9e',
  'pret.iterations_courtes@2.0.0': '172edbc1eeaf4b854a46301d1925aea2ccb7940147f481c6029ea916fbe637a5',
  'pret.flux@2.0.0': 'b449783753016b0f4bf42d5bd75208e089da0c01d43da3b595dd91e6569745ee',
  'pret.cycle_v@2.0.0': 'be39ed3726806bac242ed722e51b61699295d776cac71d28c5ebb4c1c5283c7f',
  'pret.services@2.0.0': '2cea8f7da77bd4f2d57dab8de23b6f20ea9fca0e129427f731123a9d2874e084',
  // SM-36 : méthodes de référence neuves (format 2).
  'pret.agilepm@1.0.0': 'f4ecca29127bf1328f19ff41ac62e7a1833e161da6789ded4f07df64bc4bce6b',
  'pret.safe@1.0.0': '9b214e1863a819eb8bf8bc64cd8e9fccd23d5cd1ff4cc61277db1098e6f889d3',
};

const EX = 'Valeurs d’exemple, modifiables dans Méthodes';
const MARKS = /ITIL|PRINCE2|PMBOK|PMI\b|PeopleCert|AXELOS/;
const all = METHOD_LIBRARY.map((e) => e.definition);
const typeWith = (def: MethodDefinition, trait: Trait) => def.objectTypes.find((t) => t.traits.includes(trait));

describe('stu-T3a : bibliothèque des méthodes prêtes à l’emploi', () => {
  it('seize versions (huit 1.0.0 de stu-T3a et stu-T3b, six 2.0.0 de SM-31 et SM-32, AgilePM et SAFe de SM-36), clés réservées `pret.`, jamais parmi les méthodes installées d’office (Q-STU-6)', () => {
    expect(all.map((d) => `${d.key}@${d.version}`)).toEqual(expect.arrayContaining(Object.keys(FROZEN)));
    expect(Object.keys(FROZEN)).toHaveLength(16);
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

  it('témoin : un bloc des risques absent est détecté par ces contrôles', () => {
    const def = structuredClone(METHOD_LIBRARY[0]!.definition);
    delete def.modules!.risks;
    expect(validateRisksBlock(def.modules?.risks, def).length).toBeGreaterThan(0);
  });
});
