/**
 * Mandat D-288, tranche suites-libelles, point 3 (L2.3-c, suite de ch-rd-m) : dans « Créer ce livrable », la liste
 * `reserves_suivies` du procès-verbal de mise en production se relie au **type réserve suivie de la méthode** (bloc « Recette et
 * qualité », `modules.quality.reserves.typeKey`) au lieu du tableau à remplir. Choix réversible de la session : alias de la liste
 * existante (modèle `generique.pv_mep` inchangé, en version 1) ; colonnes reliées par le nom (Réf., Intitulé, Statut).
 * Méthode sans type réserve : tableau à remplir, comme avant. Correspondance déjà posée par la personne : jamais remplacée.
 */
import { describe, expect, it } from 'vitest';
import type { Binding, ListBinding } from '../../src/core/contracts/api/documents';
import type { Item, Project } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { LIBRARY, previewLibrary } from '../../src/core/documents/library';
import { proposeDeliverableBindings } from '../../src/core/documents/library-deliverables';
import { buildRenderModel, validateBindings, type DataContext } from '../../src/core/documents/sources';
import { phasesMethod } from '../../src/core/methods/builtin';
import { services_2_2_0 } from '../../src/core/methods/library/services-2.2.0';
import { services_2_3_0 } from '../../src/core/methods/library/services-2.3.0';
import { cycleV_2_3_0 } from '../../src/core/methods/library/cycle-v-2.3.0';

const KEY = 'generique.pv_mep';
const docTypeOf = (def: MethodDefinition) => def.objectTypes.find((t) => t.traits.includes('document'))!;
const slots = () => previewLibrary(LIBRARY.find((t) => t.key === KEY)!).slots;
const propose = (def: MethodDefinition, existing: Binding[] = []) => proposeDeliverableBindings(KEY, slots(), existing, def, docTypeOf(def));
const listOf = (bs: Binding[]) => bs.find((b) => b.slot === 'reserves_suivies') as ListBinding | undefined;
const shape = (b: ListBinding | undefined) => b && `${b.typeKey}:${b.filter}:${b.columns.map((c) => `${c.column}=${c.source}`).sort().join(',')}`;

describe('suites-libelles, point 3 — « réserves suivies » du PV de mise en production reliées aux réserves', () => {
  for (const def of [services_2_3_0, cycleV_2_3_0, phasesMethod] as MethodDefinition[]) {
    it(`${def.key} ${def.version} : liste reliée au type réserve, colonnes par le nom, sans reste ni erreur`, () => {
      const r = propose(def);
      expect(shape(listOf(r.bindings))).toBe('reserve:all:ref=ref,statut=state,titre=title');
      expect(listOf(r.bindings)!.label).toBe('Réserves');
      expect(r.linked).toContain('reserves_suivies');
      expect(r.redacted).not.toContain('reserves_suivies');
      expect(r.remaining).toEqual([]);
      expect(validateBindings(r.bindings, [...slots()], { def, docTypeKey: docTypeOf(def).key }).filter((i) => i.severity === 'error')).toEqual([]);
    });
  }

  it('méthode sans type réserve (Services 2.2.0) : tableau à remplir, comme avant', () => {
    expect(shape(listOf(propose(services_2_2_0).bindings))).toBe('@a_remplir:all:ref=redaction.texte,statut=redaction.texte,titre=redaction.texte');
  });

  it('relance 1, R2 — une colonne ne se relie pas au type réserve (champ « Statut » en double) : tableau à remplir, aucun arrêt', () => {
    const def = structuredClone(services_2_3_0) as MethodDefinition;
    def.objectTypes.find((t) => t.key === 'reserve')!.fields.push({ key: 'statut', label: 'Statut', type: 'text' });
    const r = propose(def);
    expect(shape(listOf(r.bindings))).toBe('@a_remplir:all:ref=redaction.texte,statut=redaction.texte,titre=redaction.texte');
    expect(r.redacted).toContain('reserves_suivies');
    expect(r.remaining).toEqual([]);
  });

  it('correspondance déjà posée par la personne : gardée telle quelle', () => {
    const mine: ListBinding = { slot: 'reserves_suivies', kind: 'list', typeKey: 'incident', label: 'Incidents', filter: 'open', columns: [] };
    const r = propose(services_2_3_0, [mine]);
    expect(r.bindings.filter((b) => b.slot === 'reserves_suivies')).toEqual([mine]);
  });

  it('génération : une ligne par réserve du projet (statut compris), aucune autre donnée, aucune valeur absente', () => {
    const def = services_2_3_0;
    const project = { id: 'p1', name: 'Messagerie fictive', code: 'SVC', fields: {}, methodKey: def.key, methodVersion: def.version } as unknown as Project;
    const it = (id: string, typeKey: string, ref: string, title: string, state: string): Item =>
      ({ id, projectId: 'p1', typeKey, ref, title, state, fields: {}, origin: { kind: 'manual' }, phase: null, rev: 1, deletedAt: null }) as unknown as Item;
    const items = [it('r2', 'reserve', 'RS-2', 'Sauvegarde non vérifiée', 'levee'), it('r1', 'reserve', 'RS-1', 'Délai de bascule trop court', 'bloquante'), it('a1', 'action', 'A-1', 'Lever la réserve : délai', 'a_faire')];
    const ctx: DataContext = { def, project, methodName: def.name, doc: null, docType: docTypeOf(def), items, generation: { date: '2026-12-10', author: 'Claire Martin', version: 1 } };
    const built = buildRenderModel([listOf(propose(def).bindings)!], ctx);
    expect(built.rows.reserves_suivies).toEqual(['RS-1', 'RS-2']);
    expect(built.model.lists.reserves_suivies!.rows.map((r) => [r.cells.ref, r.cells.titre, r.cells.statut].map((c) => c?.text))).toEqual([
      ['RS-1', 'Délai de bascule trop court', 'Bloquante'],
      ['RS-2', 'Sauvegarde non vérifiée', 'Levée'],
    ]);
    expect(built.missing).toEqual([]);
  });
});
