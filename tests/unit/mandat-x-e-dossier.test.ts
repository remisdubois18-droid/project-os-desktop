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
import { buildRenderModel, sourceCatalog, validateBindings, type DataContext } from '../../src/core/documents/sources';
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
      ['chef_projet', 'code', 'contacts', 'date', 'date_mise_en_service', 'date_remise', 'exploitation', 'nom', 'pieces_a_remettre', 'remis_a', 'reprise', 'reserves_suivies', 'responsable_service', 'sauvegardes', 'service', 'supervision'].sort(),
    );
  });

  it('Services 2.3.0 : réserves suivies avec l’action reliée (responsable, échéance) ; données du projet par le nom ; le reste « à rédiger »', () => {
    const r = propose(services_2_3_0);
    // Relance 1 (Q-x-e-1, réponse du propriétaire) : sur la ligne de chaque réserve, l'action reliée, son responsable et son échéance.
    expect(shape(listOf(r.bindings, 'reserves_suivies'))).toBe(
      'reserve:all:action=lien.action.title,echeance=lien.action.fields.echeance,ref=ref,responsable=lien.action.fields.responsable,statut=state,titre=title',
    );
    // Relance 1 : le tableau séparé des actions en cours est retiré (remplacé par les colonnes reliées de chaque réserve).
    expect(listOf(r.bindings, 'actions_en_cours')).toBeUndefined();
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

  it('méthode sans type réserve (Services 2.2.0) : réserves en tableau à remplir, aucun arrêt', () => {
    const r = propose(services_2_2_0);
    expect(listOf(r.bindings, 'reserves_suivies')!.typeKey).toBe('@a_remplir');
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
    const mine: ListBinding = { slot: 'reserves_suivies', kind: 'list', typeKey: 'incident', label: 'Incidents', filter: 'open', columns: [] };
    expect(propose(services_2_3_0, [mine]).bindings.filter((b) => b.slot === 'reserves_suivies')).toEqual([mine]);
  });

  it('génération : chaque réserve porte l’action reliée, son responsable et son échéance ; sans action : dite ; action non lue : vide et dite, jamais son nom', () => {
    const def = services_2_3_0 as MethodDefinition;
    const project = { id: 'p1', name: 'Messagerie fictive', code: 'SVC', fields: { service: 'Messagerie des agents', chef_projet: 'Claire Martin' }, methodKey: def.key, methodVersion: def.version } as unknown as Project;
    const it = (id: string, typeKey: string, ref: string, title: string, state: string, fields: Record<string, unknown> = {}): Item =>
      ({ id, projectId: 'p1', typeKey, ref, title, state, fields, origin: { kind: 'manual' }, phase: null, rev: 1, deletedAt: null }) as unknown as Item;
    const items = [
      it('r1', 'reserve', 'RS-1', 'Sauvegarde non vérifiée', 'bloquante'),
      it('r2', 'reserve', 'RS-2', 'Former les agents', 'ouverte'),
      it('r3', 'reserve', 'RS-3', 'Journal non relu', 'ouverte'),
      it('a1', 'action', 'A-1', 'Lever la réserve : Sauvegarde non vérifiée', 'en_cours', { responsable: 'Marie Martin', echeance: '2026-12-18' }),
      it('a2', 'action', 'A-2', 'Former les agents', 'terminee', { responsable: 'Luc Petit', echeance: '2026-12-01' }),
      it('a3', 'action', 'A-3', 'CACHE-XE action secrète', 'a_faire', { responsable: 'Zoé Secret', echeance: '2026-12-20' }),
    ];
    const links: Record<string, string[]> = { r1: ['a1'], r3: ['a3'] };
    const ctx: DataContext = {
      def, project, methodName: def.name, doc: null, docType: docTypeOf(def), items, generation: { date: '2026-12-10', author: 'Claire Martin', version: 1 },
      related: (itemId, typeKey) => {
        const linked = (links[itemId] ?? []).map((id) => items.find((x) => x.id === id)!).filter((x) => x.typeKey === typeKey);
        return { items: linked.filter((x) => x.id !== 'a3'), unread: linked.filter((x) => x.id === 'a3').length };
      },
    };
    const built = buildRenderModel(propose(def).bindings, ctx);
    const cols = ['ref', 'titre', 'statut', 'action', 'responsable', 'echeance'];
    expect(built.model.lists.reserves_suivies!.rows.map((r) => cols.map((k) => r.cells[k]?.text))).toEqual([
      ['RS-1', 'Sauvegarde non vérifiée', 'Bloquante', 'Lever la réserve : Sauvegarde non vérifiée', 'Marie Martin', '18/12/2026'],
      ['RS-2', 'Former les agents', 'Ouverte', null, null, null],
      ['RS-3', 'Journal non relu', 'Ouverte', null, null, null],
    ]);
    const why = (row: string, col: string) => built.missing.find((m) => m.slot === 'reserves_suivies' && m.rowKey === row && m.column === col)?.reason;
    // Relance 2 (choix de la coordination, comme D-267) : un seul motif neutre ; le document ne dit rien des droits.
    expect(why('RS-2', 'responsable')).toBe('Aucun élément « Action » relié à reprendre');
    expect(why('RS-3', 'responsable')).toBe('Aucun élément « Action » relié à reprendre');
    expect(JSON.stringify(built)).not.toMatch(/non lu|votre compte|droit/);
    expect(JSON.stringify(built)).not.toContain('CACHE-XE');
    expect(JSON.stringify(built)).not.toContain('Zoé Secret');
    // Une cellule reliée n'est jamais une valeur de référence : aucun écart proposé vers l'action.
    expect(Object.keys(built.values).filter((k) => k.startsWith('reserves_suivies[') && /\.(action|responsable|echeance)$/.test(k))).toEqual([]);
    expect(built.model.lists.pieces_a_remettre!.rows).toEqual([]);
    expect(built.values.service?.text).toBe('Messagerie des agents');
    const missing = built.missing.map((m) => m.slot);
    for (const s of ['contacts', 'exploitation', 'supervision', 'sauvegardes', 'reprise', 'remis_a', 'date_remise']) expect(missing).toContain(s);
  });

  it('colonne d’élément reliée : validée contre la méthode ; type inconnu = erreur ; proposée dans le catalogue des colonnes', () => {
    const def = services_2_3_0 as MethodDefinition;
    const ok = propose(def).bindings;
    const bad = ok.map((b) => (b.slot === 'reserves_suivies' && b.kind === 'list' ? { ...b, columns: b.columns.map((c) => (c.column === 'action' ? { ...c, source: 'lien.inconnu.title' } : c)) } : b));
    expect(validateBindings(bad, slots(), { def, docTypeKey: 'document' }).filter((i) => i.severity === 'error').map((i) => i.detail)).toEqual(['lien.inconnu.title']);
    const reserve = sourceCatalog(def, docTypeOf(def)).lists.find((l) => l.typeKey === 'reserve')!;
    expect(reserve.columns.filter((c) => c.source.startsWith('lien.')).map((c) => c.source)).toEqual(expect.arrayContaining(['lien.action.title', 'lien.action.fields.responsable', 'lien.action.fields.echeance']));
  });

  it('relance 2 — cas mixte : une action lisible et une non lue sur la même réserve : seule la lisible est reprise, sans rien dire de l’autre', () => {
    const def = services_2_3_0 as MethodDefinition;
    const project = { id: 'p1', name: 'Messagerie fictive', code: 'SVC', fields: {}, methodKey: def.key, methodVersion: def.version } as unknown as Project;
    const it = (id: string, typeKey: string, ref: string, title: string, state: string, fields: Record<string, unknown> = {}): Item =>
      ({ id, projectId: 'p1', typeKey, ref, title, state, fields, origin: { kind: 'manual' }, phase: null, rev: 1, deletedAt: null }) as unknown as Item;
    const items = [
      it('r1', 'reserve', 'RS-1', 'Sauvegarde non vérifiée', 'ouverte'),
      it('a1', 'action', 'A-1', 'Vérifier la sauvegarde', 'en_cours', { responsable: 'Marie Martin', echeance: '2026-12-18' }),
      it('a2', 'action', 'A-2', 'CACHE-XE seconde action', 'a_faire', { responsable: 'Zoé Secret', echeance: '2026-12-20' }),
    ];
    const ctx: DataContext = {
      def, project, methodName: def.name, doc: null, docType: docTypeOf(def), items, generation: { date: '2026-12-10', author: 'Claire Martin', version: 1 },
      related: (itemId, typeKey) => (itemId === 'r1' && typeKey === 'action' ? { items: [items[1]!], unread: 1 } : { items: [], unread: 0 }),
    };
    const built = buildRenderModel(propose(def).bindings, ctx);
    const row = built.model.lists.reserves_suivies!.rows[0]!;
    expect(['action', 'responsable', 'echeance'].map((k) => row.cells[k]?.text)).toEqual(['Vérifier la sauvegarde', 'Marie Martin', '18/12/2026']);
    expect(built.missing.filter((m) => m.slot === 'reserves_suivies')).toEqual([]);
    for (const mot of ['CACHE-XE', 'Zoé Secret', '20/12/2026', 'non lu']) expect(JSON.stringify(built)).not.toContain(mot);
  });

  it('relance 2 — colonne reliée : jamais un champ « référence » (il nommerait un élément peut-être illisible) ; type relié = type d’action seulement', () => {
    const base = services_2_3_0 as MethodDefinition;
    const def = {
      ...base,
      objectTypes: base.objectTypes.map((t) => (t.key === 'action' ? { ...t, fields: [...t.fields, { key: 'reserve_liee', label: 'Réserve liée', type: 'reference', targetTypes: ['reserve'] }], roles: { ...t.roles, assignee: 'reserve_liee' } } : t)),
    } as unknown as MethodDefinition;
    const reserve = sourceCatalog(def, docTypeOf(def)).lists.find((l) => l.typeKey === 'reserve')!;
    expect(reserve.columns.map((c) => c.source)).not.toContain('lien.action.fields.reserve_liee');
    const ok = propose(base).bindings;
    const withCol = (source: string) => ok.map((b) => (b.slot === 'reserves_suivies' && b.kind === 'list' ? { ...b, columns: b.columns.map((c) => (c.column === 'responsable' ? { ...c, source } : c)) } : b));
    const errors = (bs: Binding[]) => validateBindings(bs, slots(), { def, docTypeKey: 'document' }).filter((i) => i.severity === 'error').map((i) => `${i.message} ${i.detail ?? ''}`).join(' ');
    expect(errors(withCol('lien.action.fields.reserve_liee'))).toContain('lien.action.fields.reserve_liee');
    // Type relié sans trait « action » (ici le type réserve lui-même, ou les décisions) : refusé comme dans le catalogue.
    expect(errors(withCol('lien.decision.title'))).toContain('lien.decision.title');
    expect(errors(withCol('lien.reserve.title'))).toContain('lien.reserve.title');
    expect(errors(withCol('lien.action.title'))).toBe('');
    // Rendu : même posée à la main, la colonne « référence » ne reprend jamais « réf. — titre » de l'élément désigné.
    const project = { id: 'p1', name: 'P', code: 'SVC', fields: {}, methodKey: def.key, methodVersion: def.version } as unknown as Project;
    const mk = (id: string, typeKey: string, ref: string, title: string, fields: Record<string, unknown> = {}): Item =>
      ({ id, projectId: 'p1', typeKey, ref, title, state: 'ouverte', fields, origin: { kind: 'manual' }, phase: null, rev: 1, deletedAt: null }) as unknown as Item;
    const items = [mk('r1', 'reserve', 'RS-1', 'Visible'), mk('r9', 'reserve', 'RS-9', 'CACHE-XE réserve secrète'), mk('a1', 'action', 'A-1', 'Action', { reserve_liee: 'r9' })];
    const ctx: DataContext = {
      def, project, methodName: def.name, doc: null, docType: docTypeOf(def), items, generation: { date: '2026-12-10', author: 'Claire Martin', version: 1 },
      restrict: new Map([['reserve', new Set(['r1'])]]),
      related: (itemId) => (itemId === 'r1' ? { items: [items[2]!], unread: 0 } : { items: [], unread: 0 }),
    };
    const built = buildRenderModel(withCol('lien.action.fields.reserve_liee'), ctx);
    expect(built.model.lists.reserves_suivies!.rows[0]!.cells.responsable!.text).toBeNull();
    expect(JSON.stringify(built.model)).not.toContain('CACHE-XE');
  });
});
