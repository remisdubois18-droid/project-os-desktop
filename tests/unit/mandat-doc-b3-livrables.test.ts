/**
 * Doc-B3 (mandat D-288, L2.3-a, L2.3-l) — source « À rédiger dans le document » (`redaction.texte`, toujours absente) et
 * tableau à remplir (`@a_remplir`, sans ligne), ajoutés à la fin du catalogue ; repli de la proposition d'un livrable,
 * seulement pour un emplacement sans aucune donnée de même nom. Méthodes fournies réelles ; valeurs attendues écrites à la main.
 */
import { describe, expect, it } from 'vitest';
import type { Binding, ListBinding, TemplateSlot } from '../../src/core/contracts/api/documents';
import type { Item, Project } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { autoBind } from '../../src/core/documents/auto-bindings';
import { LIBRARY, previewLibrary } from '../../src/core/documents/library';
import { HUMAN_SLOTS, PROJECT_DELIVERABLES, proposeDeliverableBindings } from '../../src/core/documents/library-deliverables';
import { buildRenderModel, FILL_LIST, isRedactionMissing, isRedactionSource, REDACTION_SOURCE, redactionLabel, resolveScalar, sourceCatalog, validateBindings, type DataContext } from '../../src/core/documents/sources';
import * as METHODS from '../../src/core/methods/library';
import { agile_1_0_0 } from '../../src/core/methods/library/agile-1.0.0';
import { hybride_1_0_0 } from '../../src/core/methods/library/hybride-1.0.0';
import { services_2_2_0 } from '../../src/core/methods/library/services-2.2.0';
import { noteMethod } from '../fixtures/documents/method';

const ALL: MethodDefinition[] = Object.values(METHODS).filter((v): v is MethodDefinition => !!v && typeof v === 'object' && 'objectTypes' in v);
const docTypeOf = (def: MethodDefinition) => def.objectTypes.find((t) => t.traits.includes('document'))!;
const slotsOf = (key: string) => [...previewLibrary(LIBRARY.find((t) => t.key === key)!).slots].sort((a, b) => a.slot.localeCompare(b.slot));
const propose = (key: string, def: MethodDefinition, existing: Binding[] = [], options?: { redaction?: boolean }) => proposeDeliverableBindings(key, slotsOf(key), existing, def, docTypeOf(def), options);
const sourceOf = (bs: Binding[], slot: string) => {
  const b = bs.find((x) => x.slot === slot);
  return !b ? undefined : b.kind === 'scalar' ? b.source : `${b.typeKey}:${b.columns.map((c) => `${c.column}=${c.source}`).sort().join(',')}`;
};

const project = {
  id: 'p1', name: 'Messagerie fictive', code: 'SVC', description: null, methodKey: services_2_2_0.key, methodVersion: services_2_2_0.version, status: 'active', currentPhase: null,
  fields: { chef_projet: 'Camille Exemple' }, createdAt: '', updatedAt: '', rev: 1,
} as unknown as Project;
const item = (id: string, typeKey: string, ref: string, title: string): Item =>
  ({ id, projectId: 'p1', typeKey, ref, title, state: 'ouverte', fields: {}, origin: { kind: 'manual' }, phase: null, createdAt: '', createdBy: '', updatedAt: '', updatedBy: '', rev: 1, deletedAt: null }) as unknown as Item;
const ctxOf = (def: MethodDefinition = services_2_2_0, items: Item[] = []): DataContext => ({
  def, project, methodName: def.name, doc: null, docType: docTypeOf(def), items, generation: { date: '2026-12-07', author: 'Camille Exemple', version: 1 },
});

const FILL: ListBinding = {
  slot: 'reserves_suivies', kind: 'list', typeKey: '@a_remplir', label: 'Tableau à remplir dans le document', filter: 'all',
  columns: ['ref', 'titre', 'statut'].map((column) => ({ column, source: 'redaction.texte', label: 'À rédiger dans le document' })),
};

describe('Doc-B3 — source « À rédiger dans le document » et tableau à remplir', () => {
  it('catalogue d’avant inchangé en tête ; « À rédiger » et « Tableau à remplir » ajoutés à la fin, dans toute méthode', () => {
    const hyb = hybride_1_0_0 as MethodDefinition;
    const cat = sourceCatalog(hyb, docTypeOf(hyb));
    const before = [
      'project.name', 'project.code', 'project.description', 'project.method',
      ...hyb.projectFields.map((f) => `project.fields.${f.key}`),
      'doc.ref', 'doc.title', 'doc.state',
      ...docTypeOf(hyb).fields.map((f) => `doc.fields.${f.key}`),
      'generation.date', 'generation.author', 'generation.version',
      'phases.current', 'phases.milestone', 'stats.overdue', 'stats.done', 'stats.open', 'budget.totals',
    ];
    // D-345 : « Colonne de la liste » ajoutée après « À rédiger ».
    expect(cat.scalars.map((s) => s.source)).toEqual([...before, 'redaction.texte', 'liste.colonne']);
    expect(cat.scalars.at(-2)).toEqual({ source: 'redaction.texte', label: 'À rédiger dans le document', group: 'Rédaction' });
    const types = hyb.objectTypes.filter((t) => t.key !== 'document').map((t) => t.key);
    expect(cat.lists.map((l) => l.typeKey)).toEqual([...types, '@etapes', '@a_remplir']);
    expect(cat.lists.at(-1)).toEqual({ typeKey: '@a_remplir', label: 'Tableau à remplir dans le document', columns: [{ source: 'redaction.texte', label: 'À rédiger dans le document', group: 'Tableau à remplir dans le document' }] });
    // Méthode sans étape : le tableau à remplir est proposé quand même, à la fin.
    const note = noteMethod();
    expect(sourceCatalog(note, note.objectTypes.find((t) => t.key === 'note')!).lists.map((l) => l.typeKey)).toEqual(['action', 'decision', 'reunion', '@a_remplir']);
    expect([REDACTION_SOURCE, FILL_LIST]).toEqual(['redaction.texte', '@a_remplir']);
    expect(isRedactionSource('redaction.texte')).toBe(true);
    for (const other of ['redaction', 'redaction.autre', 'project.name', 'texte']) expect(isRedactionSource(other)).toBe(false);
  });

  it('`resolveScalar` : toujours absente, sans texte (jamais une chaîne vide), quelles que soient les données', () => {
    const r = resolveScalar('redaction.texte', ctxOf(services_2_2_0, [item('i1', 'decision', 'D-1', 'Lancer le projet')]));
    expect(r).toEqual({ text: null, raw: null, reason: 'À rédiger dans le document', provenance: 'À rédiger dans le document', itemId: null });
  });

  it('`buildRenderModel` : marqueur à compléter, signalé, jamais une valeur de référence ; tableau à remplir sans ligne ni valeur', () => {
    const bindings: Binding[] = [
      { slot: 'nom', kind: 'scalar', source: 'project.name', label: 'Projet — Nom' },
      { slot: 'contexte', kind: 'scalar', source: 'redaction.texte', label: 'À rédiger dans le document' },
      FILL,
    ];
    // Des éléments existent (dont un « reserve_suivie » qui n'est pas un type de la méthode) : aucune ligne n'est inventée.
    const built = buildRenderModel(bindings, ctxOf(services_2_2_0, [item('i1', 'decision', 'D-1', 'Lancer le projet'), item('i2', '@a_remplir', 'X-1', 'Ligne inventée')]));
    expect(built.model.scalars.contexte).toEqual({ text: null, label: 'À rédiger dans le document', empty: 'mark' });
    expect(Object.keys(built.values)).toEqual(['nom']);
    expect(built.missing).toEqual([{ slot: 'contexte', rowKey: null, column: null, label: 'À rédiger dans le document', reason: 'À rédiger dans le document' }]);
    expect(built.model.lists.reserves_suivies).toEqual({ label: 'Tableau à remplir dans le document', rows: [], toFill: true });
    expect(built.rows.reserves_suivies).toEqual([]);
  });

  it('`validateBindings` : « À rédiger » et tableau à remplir valides dans toute méthode ; colonnes contrôlées comme « Étapes du projet »', () => {
    const slots: TemplateSlot[] = [
      { slot: 'contexte', kind: 'scalar', columns: [] },
      { slot: 'reserves_suivies', kind: 'list', columns: ['ref', 'titre', 'statut'] },
    ] as TemplateSlot[];
    const ok: Binding[] = [{ slot: 'contexte', kind: 'scalar', source: 'redaction.texte', label: 'À rédiger dans le document' }, FILL];
    for (const def of [services_2_2_0, agile_1_0_0, noteMethod()] as MethodDefinition[]) {
      const dt = def.key === noteMethod().key ? 'note' : 'document';
      expect(validateBindings(ok, slots, { def, docTypeKey: dt }), def.key).toEqual([]);
    }
    const bad: ListBinding = { ...FILL, columns: [{ column: 'ref', source: 'title', label: 'Titre' }, { column: 'titre', source: 'redaction.texte', label: 'À rédiger dans le document' }, { column: 'autre', source: 'redaction.texte', label: 'À rédiger dans le document' }] };
    expect(validateBindings([ok[0]!, bad], slots, { def: services_2_2_0, docTypeKey: 'document' })).toEqual([
      { slot: 'reserves_suivies', severity: 'error', message: '« reserves_suivies.ref » : la donnée « Titre » n’est pas connue pour cette liste.', detail: 'title' },
      { slot: 'reserves_suivies', severity: 'error', message: '« reserves_suivies.statut » : colonne du modèle sans correspondance.' },
      { slot: 'reserves_suivies', severity: 'warning', message: '« reserves_suivies.autre » : correspondance sans colonne dans le modèle (ignorée).' },
    ]);
  });

  it('`autoBind` : « À rédiger » n’est jamais relié par le nom (texte, libellé), seulement choisi', () => {
    const cat = sourceCatalog(services_2_2_0, docTypeOf(services_2_2_0));
    const r = autoBind([{ slot: 'texte', kind: 'scalar' }, { slot: 'a_rediger_dans_le_document', kind: 'scalar' }, { slot: 'redaction', kind: 'scalar' }], [], cat.scalars);
    expect(r.linked).toEqual([]);
    expect(r.remaining).toEqual(['texte', 'a_rediger_dans_le_document', 'redaction']);
  });
});

describe('Doc-B3 — trois livrables aboutis sur les méthodes fournies', () => {
  it('chaque méthode fournie, chaque type Document : note de cadrage, relevé et PV de mise en production sans reste, publiables sans erreur', () => {
    expect(ALL.length).toBe(82); // 36 + dix versions « Réserve » (D-294, tranche CH-RD-M) + dix de la suite de STU-08 + trois de D-709 + trois de D-803 + dix de D-809 et D-811 + dix de D-870 à D-873
    let checked = 0;
    for (const def of ALL) {
      for (const dt of def.objectTypes.filter((t) => t.traits.includes('document'))) {
        for (const d of PROJECT_DELIVERABLES) {
          const r = proposeDeliverableBindings(d.key, slotsOf(d.key), [], def, dt);
          const where = `${def.key} ${def.version} ${dt.key} ${d.key}`;
          expect(r.remaining, where).toEqual([]);
          expect(validateBindings(r.bindings, slotsOf(d.key), { def, docTypeKey: dt.key }).filter((i) => i.severity === 'error'), where).toEqual([]);
          // Saisies humaines : un champ du document, ou « à rédiger » ; jamais le projet ni la génération.
          for (const b of r.bindings) if (HUMAN_SLOTS.includes(b.slot)) expect(b.kind === 'scalar' && (b.source.startsWith('doc.fields.') || b.source === 'redaction.texte'), `${where} ${b.slot}`).toBe(true);
          // Repli seulement pour un emplacement qui n'a été relié à rien d'autre (aucun doublon).
          expect(new Set(r.bindings.map((b) => b.slot)).size, where).toBe(r.bindings.length);
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThanOrEqual(108);
  });

  it('note de cadrage (Services 2.2.0) : données de même nom reliées, sections libres « à rédiger », risques reliés', () => {
    const r = propose('generique.note_cadrage', services_2_2_0);
    expect(r.remaining).toEqual([]);
    expect(r.redacted).toEqual(['contexte', 'besoin', 'objectifs', 'perimetre', 'exclusions', 'parties_prenantes', 'contraintes', 'hypotheses', 'jalons', 'moyens', 'organisation', 'decisions_attendues', 'criteres_reussite']);
    expect(sourceOf(r.bindings, 'nom')).toBe('project.name');
    expect(sourceOf(r.bindings, 'chef_projet')).toBe('project.fields.chef_projet');
    expect(sourceOf(r.bindings, 'contexte')).toBe('redaction.texte');
    expect(sourceOf(r.bindings, 'risques')).toBe('risque:ref=ref,statut=state,titre=title');
  });

  it('relevé de décisions (Agile 1.0.0, sans champ « chef de projet ») : abouti, responsable « à rédiger », rien deviné', () => {
    const r = propose('generique.releve_decisions', agile_1_0_0);
    expect(r.remaining).toEqual([]);
    expect(r.redacted).toEqual(['chef_projet']);
    expect(sourceOf(r.bindings, 'decisions')).toBe('decision:date_decision=fields.date_decision,decideur=fields.decideur,ref=ref,statut=state,titre=title');
  });

  it('PV de mise en production : Services (mises en production reliées), Agile (deux tableaux à remplir) ; saisies humaines « à rédiger »', () => {
    const s = propose('generique.pv_mep', services_2_2_0);
    expect(s.remaining).toEqual([]);
    expect(s.redacted).toEqual(['objet', 'version_livree', 'fenetre', 'participants', 'retour_arriere', 'reserves', 'reserves_suivies', 'decision', 'date_decision', 'signataires']);
    expect(sourceOf(s.bindings, 'mises_en_production')).toBe('mise_en_production:changement=fields.changement,debut=fields.debut,fin=fields.fin,ref=ref,statut=state,titre=title');
    expect(sourceOf(s.bindings, 'reserves_suivies')).toBe('@a_remplir:ref=redaction.texte,statut=redaction.texte,titre=redaction.texte');
    for (const h of HUMAN_SLOTS) expect(sourceOf(s.bindings, h)).toBe('redaction.texte');
    const a = propose('generique.pv_mep', agile_1_0_0);
    expect(a.remaining).toEqual([]);
    expect(sourceOf(a.bindings, 'mises_en_production')).toBe('@a_remplir:changement=redaction.texte,debut=redaction.texte,fin=redaction.texte,ref=redaction.texte,statut=redaction.texte,titre=redaction.texte');
    expect(a.bindings.find((b) => b.slot === 'reserves_suivies')).toMatchObject({ kind: 'list', typeKey: '@a_remplir', label: 'Tableau à remplir dans le document', filter: 'all' });
  });

  it('saisie humaine dont la donnée de même nom est hors du document : jamais reliée ni « à rédiger » à sa place, arrêt', () => {
    const def: MethodDefinition = { ...services_2_2_0, projectFields: [...services_2_2_0.projectFields, { key: 'decision', label: 'Décision', type: 'text' }] };
    const r = propose('generique.pv_mep', def);
    expect(sourceOf(r.bindings, 'decision')).toBeUndefined();
    expect(r.remaining).toEqual(['decision']);
    // Un champ du document de ce nom : relié à lui (la personne le remplit).
    const withDoc: MethodDefinition = { ...services_2_2_0, objectTypes: services_2_2_0.objectTypes.map((t) => (t.key === 'document' ? { ...t, fields: [...t.fields, { key: 'signataires', label: 'Signataires', type: 'text' as const }] } : t)) };
    expect(sourceOf(propose('generique.pv_mep', withDoc).bindings, 'signataires')).toBe('doc.fields.signataires');
  });

  it('ambiguïté (deux données de même nom) et liste à moitié reliée : arrêt, jamais le repli', () => {
    const def: MethodDefinition = {
      ...services_2_2_0,
      projectFields: [...services_2_2_0.projectFields, { key: 'contexte', label: 'Contexte', type: 'longtext' }],
      objectTypes: services_2_2_0.objectTypes.map((t) => (t.key === 'document' ? { ...t, fields: [...t.fields, { key: 'contexte', label: 'Contexte', type: 'longtext' as const }] } : t.key === 'decision' ? { ...t, fields: t.fields.filter((f) => f.key !== 'decideur') } : t)),
    };
    expect(propose('generique.note_cadrage', def).remaining).toEqual(['contexte']);
    const rel = propose('generique.releve_decisions', def);
    expect(rel.remaining).toEqual(['decisions']);
    expect(sourceOf(rel.bindings, 'decisions')).toBeUndefined();
  });

  it('copie de la personne (`redaction: false`) : aucun repli, les emplacements restent à relier ; ses liens jamais remplacés', () => {
    const mine: Binding[] = [{ slot: 'contexte', kind: 'scalar', source: 'project.description', label: 'Projet — Description' }];
    const r = propose('generique.note_cadrage', services_2_2_0, mine, { redaction: false });
    expect(r.bindings[0]).toEqual(mine[0]);
    expect(r.redacted).toEqual([]);
    expect(r.bindings.some((b) => b.kind === 'scalar' && b.source === 'redaction.texte')).toBe(false);
    expect(r.remaining).toEqual(['besoin', 'objectifs', 'perimetre', 'exclusions', 'parties_prenantes', 'contraintes', 'hypotheses', 'jalons', 'moyens', 'organisation', 'decisions_attendues', 'criteres_reussite']);
    // Avec le repli, un lien déjà choisi n'est pas remplacé non plus.
    const withFallback = propose('generique.note_cadrage', services_2_2_0, mine);
    expect(withFallback.bindings.filter((b) => b.slot === 'contexte')).toEqual(mine);
  });

  it('relecture R2 : chaque section « à rédiger » du geste porte son libellé ; le compte rendu la distingue d’une donnée manquante', () => {
    const r = propose('generique.note_cadrage', services_2_2_0);
    const redaction = r.bindings.filter((b) => b.kind === 'scalar' && b.source === 'redaction.texte');
    expect(Object.fromEntries(redaction.map((b) => [b.slot, b.label]))).toMatchObject({ contexte: 'À rédiger — contexte', besoin: 'À rédiger — besoin', criteres_reussite: 'À rédiger — critères de réussite' });
    expect(new Set(redaction.map((b) => b.label)).size).toBe(redaction.length);
    expect(redactionLabel('jalons')).toBe('À rédiger — jalons');
    // Le marqueur du document et le compte rendu reprennent ce libellé ; une donnée vraiment absente reste une valeur absente.
    const built = buildRenderModel([...redaction, { slot: 'description', kind: 'scalar', source: 'project.description', label: 'Projet — Description' }], ctxOf());
    expect(built.model.scalars.contexte).toEqual({ text: null, label: 'À rédiger — contexte', empty: 'mark' });
    expect(built.missing.filter(isRedactionMissing).map((m) => m.label)).toEqual(redaction.map((b) => b.label));
    expect(built.missing.filter((m) => !isRedactionMissing(m)).map((m) => m.slot)).toEqual(['description']);
  });

  it('Expression_Besoin jamais réintroduit ; aucune organisation nommée', () => {
    expect(JSON.stringify(sourceCatalog(services_2_2_0, docTypeOf(services_2_2_0)))).not.toMatch(/expression.?besoin/i);
    // x-e (mandat D-288) : dossier d'exploitation ajouté à la fin (essai recalé, dit dans la note x-e).
    expect(PROJECT_DELIVERABLES.map((d) => d.key)).toEqual(['generique.note_cadrage', 'generique.releve_decisions', 'generique.pv_mep', 'generique.dossier_exploitation']);
  });
});
