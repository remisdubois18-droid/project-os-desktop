/**
 * Mandat D-288, tranche x-e, étape x-e-run (EXT-E3) — dossier d'exploitation proposé par « Créer ce livrable » : modèle neutre
 * (`generique.dossier_exploitation`), rempli par les liaisons existantes (liaison par le nom, alias de la liste des réserves
 * suivies, repli « à rédiger » de Doc-B3). Les réserves suivies sont reprises du type réserve de la méthode (D-294) ; les actions
 * en cours, dont celles qui lèvent les réserves, du type d'action que « Suivre ces réserves » emploie (`followTypes`), avec leur
 * responsable et leur échéance. Sections sans donnée : « à rédiger ». Méthodes fournies réelles ; valeurs écrites à la main.
 */
import { describe, expect, it } from 'vitest';
import type { Binding, ListBinding } from '../../src/core/contracts/api/documents';
import type { Item, Project } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { LIBRARY, previewLibrary } from '../../src/core/documents/library';
import { DELIVERABLE_TEMPLATES, HANDOVER_DELIVERABLE, PROJECT_DELIVERABLES, proposeDeliverableBindings } from '../../src/core/documents/library-deliverables';
import { buildRenderModel, validateBindings, type DataContext } from '../../src/core/documents/sources';
import * as METHODS from '../../src/core/methods/library';
import { services_2_2_0 } from '../../src/core/methods/library/services-2.2.0';
import { services_2_3_0 } from '../../src/core/methods/library/services-2.3.0';

const KEY = 'generique.dossier_exploitation';
const ALL: MethodDefinition[] = Object.values(METHODS).filter((v): v is MethodDefinition => !!v && typeof v === 'object' && 'objectTypes' in v);
const docTypeOf = (def: MethodDefinition) => def.objectTypes.find((t) => t.traits.includes('document'))!;
const slots = () => [...previewLibrary(LIBRARY.find((t) => t.key === KEY)!).slots].sort((a, b) => a.slot.localeCompare(b.slot));
const propose = (def: MethodDefinition, existing: Binding[] = []) => proposeDeliverableBindings(KEY, slots(), existing, def, docTypeOf(def));
const listOf = (bs: Binding[], slot: string) => bs.find((b) => b.slot === slot) as ListBinding | undefined;
const shape = (b: ListBinding | undefined) => b && `${b.typeKey}:${b.filter}:${b.columns.map((c) => `${c.column}=${c.source}`).sort().join(',')}`;
const sourceOf = (bs: Binding[], slot: string) => {
  const b = bs.find((x) => x.slot === slot);
  return b?.kind === 'scalar' ? b.source : b ? `liste:${b.typeKey}` : undefined;
};

describe('x-e-run — dossier d’exploitation dans « Créer ce livrable »', () => {
  it('modèle neutre ajouté à la fin de la bibliothèque et des livrables du projet ; les autres inchangés', () => {
    expect(HANDOVER_DELIVERABLE).toBe(KEY);
    expect(PROJECT_DELIVERABLES.map((d) => d.key)).toEqual(['generique.note_cadrage', 'generique.releve_decisions', 'generique.pv_mep', KEY]);
    expect(PROJECT_DELIVERABLES.at(-1)!.label).toBe('Dossier d’exploitation');
    const t = DELIVERABLE_TEMPLATES.at(-1)!;
    expect(t).toMatchObject({ key: KEY, version: 1, name: 'Dossier d’exploitation (modèle générique)' });
    const all = JSON.stringify(t);
    for (const mot of ['Exempleville', 'Structure', 'DSI', 'Expression', 'besoin']) expect(all).not.toContain(mot);
    // Ordre de lecture des emplacements : rien d'autre que ce que le dossier demande.
    expect(slots().map((s) => s.slot).sort()).toEqual(
      ['actions_en_cours', 'chef_projet', 'code', 'contacts', 'date', 'date_mise_en_service', 'date_remise', 'exploitation', 'nom', 'pieces_a_remettre', 'remis_a', 'reprise', 'reserves_suivies', 'responsable_service', 'sauvegardes', 'service', 'supervision'].sort(),
    );
  });

  it('Services 2.3.0 : réserves suivies et actions en cours (responsable, échéance) reliées ; données du projet par le nom ; le reste « à rédiger »', () => {
    const r = propose(services_2_3_0);
    expect(shape(listOf(r.bindings, 'reserves_suivies'))).toBe('reserve:all:ref=ref,statut=state,titre=title');
    expect(shape(listOf(r.bindings, 'actions_en_cours'))).toBe('action:open:echeance=fields.echeance,ref=ref,responsable=fields.responsable,statut=state,titre=title');
    expect(listOf(r.bindings, 'actions_en_cours')!.label).toBe('Actions');
    expect(shape(listOf(r.bindings, 'pieces_a_remettre'))).toBe('@a_remplir:all:emplacement=redaction.texte,piece=redaction.texte,remarque=redaction.texte');
    expect(sourceOf(r.bindings, 'service')).toBe('project.fields.service');
    expect(sourceOf(r.bindings, 'responsable_service')).toBe('project.fields.responsable_service');
    expect(sourceOf(r.bindings, 'chef_projet')).toBe('project.fields.chef_projet');
    expect(sourceOf(r.bindings, 'date_mise_en_service')).toBe('project.fields.date_mise_en_service');
    for (const s of ['contacts', 'exploitation', 'supervision', 'sauvegardes', 'reprise', 'remis_a', 'date_remise']) expect(sourceOf(r.bindings, s)).toBe('redaction.texte');
    expect(r.redacted).toEqual(['contacts', 'exploitation', 'supervision', 'sauvegardes', 'reprise', 'pieces_a_remettre', 'remis_a', 'date_remise']);
    expect(r.remaining).toEqual([]);
    expect(validateBindings(r.bindings, slots(), { def: services_2_3_0, docTypeKey: 'document' }).filter((i) => i.severity === 'error')).toEqual([]);
  });

  it('méthode sans type réserve (Services 2.2.0) : réserves et actions en tableau à remplir, aucun arrêt', () => {
    const r = propose(services_2_2_0);
    expect(listOf(r.bindings, 'reserves_suivies')!.typeKey).toBe('@a_remplir');
    expect(listOf(r.bindings, 'actions_en_cours')!.typeKey).toBe('@a_remplir');
    expect(r.remaining).toEqual([]);
  });

  it('chaque méthode fournie : dossier proposé sans reste ni erreur', () => {
    for (const def of ALL) {
      const r = propose(def);
      expect([def.key, def.version, r.remaining]).toEqual([def.key, def.version, []]);
      const errors = validateBindings(r.bindings, slots(), { def, docTypeKey: docTypeOf(def).key }).filter((i) => i.severity === 'error');
      expect([def.key, def.version, errors]).toEqual([def.key, def.version, []]);
    }
  });

  it('correspondance déjà posée par la personne : jamais remplacée', () => {
    const mine: ListBinding = { slot: 'actions_en_cours', kind: 'list', typeKey: 'incident', label: 'Incidents', filter: 'all', columns: [] };
    expect(propose(services_2_3_0, [mine]).bindings.filter((b) => b.slot === 'actions_en_cours')).toEqual([mine]);
  });

  it('génération : réserves avec leur statut, actions ouvertes avec responsable et échéance (terminées écartées), sections « à rédiger » signalées', () => {
    const def = services_2_3_0 as MethodDefinition;
    const project = { id: 'p1', name: 'Messagerie fictive', code: 'SVC', fields: { service: 'Messagerie des agents', chef_projet: 'Claire Martin' }, methodKey: def.key, methodVersion: def.version } as unknown as Project;
    const it = (id: string, typeKey: string, ref: string, title: string, state: string, fields: Record<string, unknown> = {}): Item =>
      ({ id, projectId: 'p1', typeKey, ref, title, state, fields, origin: { kind: 'manual' }, phase: null, rev: 1, deletedAt: null }) as unknown as Item;
    const items = [
      it('r1', 'reserve', 'RS-1', 'Sauvegarde non vérifiée', 'bloquante'),
      it('a1', 'action', 'A-1', 'Lever la réserve : Sauvegarde non vérifiée', 'en_cours', { responsable: 'Marie Martin', echeance: '2026-12-18' }),
      it('a2', 'action', 'A-2', 'Former les agents', 'terminee', { responsable: 'Luc Petit', echeance: '2026-12-01' }),
    ];
    const ctx: DataContext = { def, project, methodName: def.name, doc: null, docType: docTypeOf(def), items, generation: { date: '2026-12-10', author: 'Claire Martin', version: 1 } };
    const built = buildRenderModel(propose(def).bindings, ctx);
    expect(built.model.lists.reserves_suivies!.rows.map((r) => [r.cells.ref, r.cells.titre, r.cells.statut].map((c) => c?.text))).toEqual([['RS-1', 'Sauvegarde non vérifiée', 'Bloquante']]);
    expect(built.model.lists.actions_en_cours!.rows.map((r) => ['ref', 'titre', 'responsable', 'echeance', 'statut'].map((k) => r.cells[k]?.text))).toEqual([
      ['A-1', 'Lever la réserve : Sauvegarde non vérifiée', 'Marie Martin', '18/12/2026', 'En cours'],
    ]);
    expect(built.model.lists.pieces_a_remettre!.rows).toEqual([]);
    expect(built.values.service?.text).toBe('Messagerie des agents');
    const missing = built.missing.map((m) => m.slot);
    for (const s of ['contacts', 'exploitation', 'supervision', 'sauvegardes', 'reprise', 'remis_a', 'date_remise']) expect(missing).toContain(s);
  });
});
