/**
 * Doc-B2 (mandat D-288, L2.3-a, L2.3-l) — « Créer ce livrable » : proposition de correspondances d'un livrable par la liaison par
 * le nom déjà en place (`autoBind`), sur les méthodes fournies réelles. Valeurs attendues écrites à la main.
 */
import { describe, expect, it } from 'vitest';
import type { Binding } from '../../src/core/contracts/api/documents';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { HUMAN_SLOTS, PROJECT_DELIVERABLES, proposeDeliverableBindings } from '../../src/core/documents/library-deliverables';
import { LIBRARY, previewLibrary } from '../../src/core/documents/library';
import { validateBindings } from '../../src/core/documents/sources';
import * as METHODS from '../../src/core/methods/library';
import { hybride_1_0_0 } from '../../src/core/methods/library/hybride-1.0.0';
import { services_2_2_0 } from '../../src/core/methods/library/services-2.2.0';
import { agile_1_0_0 } from '../../src/core/methods/library/agile-1.0.0';
import type { TemplateSummary } from '../../src/core/contracts/api/documents';
import { createDeliverable, deliverableRights } from '../../src/renderer/features/documents/create-deliverable-steps';
import type { StepCall, StepPermission } from '../../src/renderer/features/documents/example-model-steps';

const slotsOf = (key: string) => previewLibrary(LIBRARY.find((t) => t.key === key)!).slots;
const docType = (def: MethodDefinition) => def.objectTypes.find((t) => t.traits.includes('document'))!;
const propose = (key: string, def: MethodDefinition, existing: Binding[] = []) => proposeDeliverableBindings(key, [...slotsOf(key)].sort((a, b) => a.slot.localeCompare(b.slot)), existing, def, docType(def));
const sources = (bs: Binding[]) => Object.fromEntries(bs.map((b) => [b.slot, b.kind === 'scalar' ? b.source : `${b.typeKey}:${b.filter}:${b.columns.map((c) => `${c.column}=${c.source}`).sort().join(',')}`]));
const ALL: MethodDefinition[] = Object.values(METHODS).filter((v): v is MethodDefinition => !!v && typeof v === 'object' && 'objectTypes' in v);

describe('Doc-B2 — livrables proposés depuis le projet', () => {
  it('note de cadrage, relevé de décisions, PV de mise en production : modèles du catalogue, dans cet ordre ; pas le PV de recette', () => {
    // x-e (mandat D-288) : dossier d'exploitation ajouté à la fin (essai recalé, dit dans la note x-e).
    expect(PROJECT_DELIVERABLES.map((d) => d.key)).toEqual(['generique.note_cadrage', 'generique.releve_decisions', 'generique.pv_mep', 'generique.dossier_exploitation']);
    for (const d of PROJECT_DELIVERABLES) expect(LIBRARY.some((t) => t.key === d.key)).toBe(true);
    expect(JSON.stringify(PROJECT_DELIVERABLES)).not.toMatch(/expression.?besoin|exemplevil/i);
  });

  it('relevé de décisions (hybride 1.0.0) : tout se relie par le nom, liste des décisions comprise, filtre « tous »', () => {
    const r = propose('generique.releve_decisions', hybride_1_0_0);
    expect(r.remaining).toEqual([]);
    expect(sources(r.bindings)).toEqual({
      nom: 'project.name',
      code: 'project.code',
      chef_projet: 'project.fields.chef_projet',
      date: 'generation.date',
      decisions: 'decision:all:date_decision=fields.date_decision,decideur=fields.decideur,ref=ref,statut=state,titre=title',
    });
    expect(validateBindings(r.bindings, slotsOf('generique.releve_decisions'), { def: hybride_1_0_0, docTypeKey: 'document' }).filter((i) => i.severity === 'error')).toEqual([]);
  });

  it('note de cadrage (hybride 1.0.0) : données de même nom et risques reliés ; sections libres « à rédiger » (Doc-B3), jamais reliées à une donnée', () => {
    const r = propose('generique.note_cadrage', hybride_1_0_0);
    // Doc-B3 : les sections sans donnée de même nom sont reliées à « À rédiger dans le document » (toujours absente).
    const libres = ['contexte', 'besoin', 'exclusions', 'parties_prenantes', 'contraintes', 'hypotheses', 'jalons', 'moyens', 'organisation', 'decisions_attendues', 'criteres_reussite'];
    expect(sources(r.bindings)).toEqual({
      nom: 'project.name',
      code: 'project.code',
      chef_projet: 'project.fields.chef_projet',
      date: 'generation.date',
      objectifs: 'project.fields.objectifs',
      perimetre: 'project.fields.perimetre',
      enveloppe_budgetaire: 'project.fields.enveloppe_budgetaire',
      risques: 'risque:all:ref=ref,statut=state,titre=title',
      ...Object.fromEntries(libres.map((s) => [s, 'redaction.texte'])),
    });
    expect(r.redacted).toEqual(libres);
    expect(r.remaining).toEqual([]);
  });

  it('PV de mise en production (Services 2.2.0) : mises en production reliées ; décision, date, signataires et réserves jamais reliés seuls', () => {
    const r = propose('generique.pv_mep', services_2_2_0);
    // Doc-B3 : sans donnée de même nom, « à rédiger » (saisies humaines comprises) ; « réserves suivies » : tableau à remplir.
    const libres = ['objet', 'version_livree', 'fenetre', 'participants', 'retour_arriere', 'reserves', 'decision', 'date_decision', 'signataires'];
    expect(sources(r.bindings)).toEqual({
      nom: 'project.name',
      mises_en_production: 'mise_en_production:all:changement=fields.changement,debut=fields.debut,fin=fields.fin,ref=ref,statut=state,titre=title',
      reserves_suivies: '@a_remplir:all:ref=redaction.texte,statut=redaction.texte,titre=redaction.texte',
      ...Object.fromEntries(libres.map((s) => [s, 'redaction.texte'])),
    });
    expect(r.remaining).toEqual([]);
  });

  it('emplacements saisis par une personne : reliés seulement à un champ du document, jamais au projet', () => {
    const base = services_2_2_0;
    const def: MethodDefinition = {
      ...base,
      projectFields: [...base.projectFields, { key: 'decision', label: 'Décision', type: 'text' }, { key: 'signataires', label: 'Signataires', type: 'text' }],
    };
    const fromProject = propose('generique.pv_mep', def);
    for (const s of ['decision', 'signataires']) {
      expect(fromProject.bindings.some((b) => b.slot === s)).toBe(false);
      expect(fromProject.remaining).toContain(s);
    }
    const withDoc: MethodDefinition = {
      ...base,
      objectTypes: base.objectTypes.map((t) => (t.key === 'document' ? { ...t, fields: [...t.fields, { key: 'decision', label: 'Décision', type: 'text' as const }] } : t)),
    };
    expect(sources(propose('generique.pv_mep', withDoc).bindings).decision).toBe('doc.fields.decision');
    expect(HUMAN_SLOTS).toEqual(['decision', 'date_decision', 'signataires', 'reserves']);
  });

  it('emplacement saisi par une personne de même nom qu’un attribut du document (doc.title renommé) : jamais relié, reste à relier', () => {
    // Relecture doc-b2 (R14) : la garde vaut pour toute source hors `doc.fields.*`, pas seulement `project.*`. Le titre du
    // type Document renommé « Signataires » donne la source `doc.title` (« Document — Signataires »), seule de ce nom.
    const def: MethodDefinition = {
      ...services_2_2_0,
      objectTypes: services_2_2_0.objectTypes.map((t) => (t.key === 'document' ? { ...t, titleLabel: 'Signataires' } : t)),
    };
    const r = propose('generique.pv_mep', def);
    expect(r.bindings.some((b) => b.slot === 'signataires')).toBe(false);
    expect(r.linked).not.toContain('signataires');
    expect(r.remaining).toContain('signataires');
  });

  it('une correspondance déjà enregistrée par la personne n’est jamais remplacée', () => {
    const mine: Binding[] = [{ slot: 'nom', kind: 'scalar', source: 'project.code', label: 'Projet — Code' }];
    const r = propose('generique.releve_decisions', hybride_1_0_0, mine);
    expect(r.bindings[0]).toEqual(mine[0]);
    expect(r.bindings.filter((b) => b.slot === 'nom')).toHaveLength(1);
    expect(r.linked).not.toContain('nom');
  });

  it('jamais une liste à moitié reliée : une colonne sans donnée de même nom laisse toute la liste à relier', () => {
    const def: MethodDefinition = {
      ...hybride_1_0_0,
      objectTypes: hybride_1_0_0.objectTypes.map((t) => (t.key === 'decision' ? { ...t, fields: t.fields.filter((f) => f.key !== 'decideur') } : t)),
    };
    const r = propose('generique.releve_decisions', def);
    expect(r.bindings.some((b) => b.slot === 'decisions')).toBe(false);
    expect(r.remaining).toEqual(['decisions']);
  });

  it('chaque méthode fournie : aucune saisie humaine reliée hors du document ; une proposition complète se publie sans erreur', () => {
    expect(ALL.length).toBeGreaterThan(20);
    for (const def of ALL) {
      const dt = docType(def);
      if (!dt) continue;
      for (const d of PROJECT_DELIVERABLES) {
        const r = propose(d.key, def);
        // Doc-B3 : un champ du document, ou « à rédiger dans le document » (toujours absente) ; jamais le projet.
        for (const b of r.bindings) if (HUMAN_SLOTS.includes(b.slot)) expect(b.kind === 'scalar' && (b.source.startsWith('doc.fields.') || b.source === 'redaction.texte'), `${def.key} ${def.version} ${d.key} ${b.slot}`).toBe(true);
        if (r.remaining.length === 0) {
          const errors = validateBindings(r.bindings, slotsOf(d.key), { def, docTypeKey: dt.key }).filter((i) => i.severity === 'error');
          expect(errors, `${def.key} ${def.version} ${d.key}`).toEqual([]);
        }
      }
    }
  });

  it('agile 1.0.0 (sans champ « chef de projet ») : le relevé aboutit, chef_projet « à rédiger » (Doc-B3), rien n’est deviné', () => {
    const r = propose('generique.releve_decisions', agile_1_0_0);
    expect(r.remaining).toEqual([]);
    expect(sources(r.bindings).chef_projet).toBe('redaction.texte');
  });

  it('droits de « Créer ce livrable » (lus sans trace) : règle du modèle d’exemple, phrase propre au geste pour « selon l’élément »', async () => {
    const reads: string[] = [];
    const rights = (answer: Record<string, StepPermission>) => deliverableRights(async (m) => (reads.push(m), answer[m] ?? 'yes'));
    expect(await rights({})).toBeNull();
    expect(reads).toEqual(['documents.addFromLibrary', 'documents.associateTemplate', 'documents.setBindings', 'documents.publishTemplateVersion']);
    expect(await rights({ 'documents.setBindings': 'no' })).toBe('Vous n’avez pas le droit d’ajouter, relier et publier un modèle : demandez-le à un administrateur.');
    const partial = await rights({ 'documents.associateTemplate': 'partial' });
    expect(partial).toBe('Votre droit sur les modèles dépend de l’élément visé : Project OS ne peut pas préparer ce livrable pour vous. Ajoutez-le depuis « Modèles de documents » ou demandez le droit à un administrateur.');
    expect(partial).not.toContain('modèle d’exemple');
    // Premier refus lu : « non » avant « selon l'élément » donne la phrase du refus.
    expect(await rights({ 'documents.addFromLibrary': 'no', 'documents.setBindings': 'partial' })).toContain('Vous n’avez pas le droit');
  });

  it('copie archivée par la personne : jamais réutilisée, même si la liste reçue la contient (garde de l’enchaînement)', async () => {
    // Relecture doc-b2 (R9) : `documents.listTemplates` sans option écarte déjà les modèles archivés (service) ; la garde de
    // l'enchaînement est vérifiée ici sur une liste qui en contient un. Tout appel autre que les lectures arrête l'essai.
    const archived = { id: 'archivee', origin: 'library', originRef: 'generique.releve_decisions v1', methodKey: hybride_1_0_0.key, typeKey: 'document', publishedVersion: 1, archived: true } as TemplateSummary;
    const calls: string[] = [];
    const call = (async (m: string) => {
      calls.push(m);
      if (m === 'documents.listTemplates') return [archived];
      throw new Error(`arrêt d’essai : ${m}`);
    }) as StepCall;
    const r = await createDeliverable(call, { libraryKey: 'generique.releve_decisions', def: hybride_1_0_0, docTypeKey: 'document', writeRefusal: null });
    expect(r).toEqual({ ok: false, templateId: null, message: 'arrêt d’essai : documents.library', remaining: [] });
    expect(calls).toEqual(['documents.listTemplates', 'documents.library']);
  });
});
