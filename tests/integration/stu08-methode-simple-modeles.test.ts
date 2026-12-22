/**
 * STU-08 (audit du 21/12/2026) : les méthodes fournies remplissent les modèles de documents fournis.
 * - Chaque modèle que « Créer ce livrable » propose est rempli à 80 % au moins de ses rubriques par la Méthode simple et par la
 *   Méthode par phases courantes (règle unique de `deliverableGaps`, D-356 : rubrique « à rédiger » ou « à relier » = non
 *   remplie). Le niveau de toutes les autres méthodes proposées est relevé ici : il ne peut pas baisser sans rougir, et un
 *   progrès oblige à relever le chiffre.
 * - Méthode par phases : 1.12.0 = 1.11.0 + les mêmes seize champs du type Document que la Méthode simple 1.14.0.
 * - 1.14.0 = 1.13.0 + champs du type Document : un projet resté en 1.13.0 y passe sans perte ni blocage, ses documents gardés.
 * - Le procès-verbal de mise en production et le dossier d'exploitation, préparés par « Créer ce livrable » sur un projet en
 *   1.14.0, se génèrent avec les valeurs saisies sur le document, sans marqueur pour ces rubriques.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { deliverableGaps } from '../../src/core/documents/deliverable-gaps';
import { PROJECT_DELIVERABLES } from '../../src/core/documents/library-deliverables';
import { blankMethod, phasesMethod, simpleMethod } from '../../src/core/methods/builtin';
import { phasesMethod_1_11_0 } from '../../src/core/methods/builtin/phases-1.11.0';
import { simpleMethod_1_13_0 } from '../../src/core/methods/builtin/simple-1.13.0';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { createDeliverable } from '../../src/renderer/features/documents/create-deliverable-steps';
import type { StepCall } from '../../src/renderer/features/documents/example-model-steps';
import { testEnv, type TestEnv } from '../helpers/backend';

const SEUIL = 0.8;

function coverage(def: typeof simpleMethod): Record<string, { filled: number; total: number }> {
  const g = deliverableGaps(def);
  if (!g.documentType) throw new Error('sans type Document');
  return Object.fromEntries(g.templates.map((t) => [t.key, { filled: t.total - t.toWrite.length - t.toLink.length, total: t.total }]));
}

describe('STU-08 — modèles fournis remplis par les méthodes fournies', () => {
  it('Méthode simple courante : chaque modèle de « Créer ce livrable » rempli à 80 % au moins', () => {
    const c = coverage(simpleMethod);
    expect(Object.keys(c).sort()).toEqual(PROJECT_DELIVERABLES.map((d) => d.key).sort());
    for (const [key, { filled, total }] of Object.entries(c)) expect(filled / total, `${key} : ${filled}/${total}`).toBeGreaterThanOrEqual(SEUIL);
    expect(c['generique.pv_mep']).toEqual({ filled: 7, total: 8 });
    expect(c['generique.dossier_exploitation']).toEqual({ filled: 14, total: 16 });
  });

  it('avant (1.13.0) : 2 rubriques sur 8 et 4 sur 16, le constat de l’audit', () => {
    const c = coverage(simpleMethod_1_13_0);
    expect(c['generique.pv_mep']).toEqual({ filled: 2, total: 8 });
    expect(c['generique.dossier_exploitation']).toEqual({ filled: 4, total: 16 });
  });

  it('Méthode par phases courante : chaque modèle de « Créer ce livrable » rempli à 80 % au moins', () => {
    const c = coverage(phasesMethod);
    expect(Object.keys(c).sort()).toEqual(PROJECT_DELIVERABLES.map((d) => d.key).sort());
    for (const [key, { filled, total }] of Object.entries(c)) expect(filled / total, `${key} : ${filled}/${total}`).toBeGreaterThanOrEqual(SEUIL);
    expect(c['generique.pv_mep']).toEqual({ filled: 8, total: 8 });
    expect(c['generique.dossier_exploitation']).toEqual({ filled: 15, total: 16 });
  });

  it('avant (par phases 1.11.0) : 3 rubriques sur 8 et 5 sur 16, l’écart relevé par l’audit', () => {
    const c = coverage(phasesMethod_1_11_0);
    expect(c['generique.pv_mep']).toEqual({ filled: 3, total: 8 });
    expect(c['generique.dossier_exploitation']).toEqual({ filled: 5, total: 16 });
  });

  it('les autres méthodes fournies : niveau relevé, qui ne peut pas baisser ; aucune oubliée', () => {
    // Dernière version de chaque méthode : les anciennes sont figées. Ordre des chiffres : celui de PROJECT_DELIVERABLES.
    const autres = [...new Map([blankMethod, ...METHOD_LIBRARY.map((e) => e.definition)].map((d) => [d.key, d])).values()];
    const niveau = Object.fromEntries(
      autres
        .filter((d) => deliverableGaps(d).documentType)
        .map((d) => {
          const c = coverage(d);
          return [`${d.key} ${d.version}`, PROJECT_DELIVERABLES.map((x) => `${c[x.key]!.filled}/${c[x.key]!.total}`).join(' ')];
        }),
    );
    expect(niveau).toMatchInlineSnapshot(`
      {
        "builtin.blank 1.1.0": "3/18 3/5 1/8 3/16",
        "pret.agile 1.3.0": "5/18 4/5 2/8 4/16",
        "pret.agilepm 1.3.0": "6/18 5/5 2/8 5/16",
        "pret.cinq_temps 2.3.0": "7/18 5/5 2/8 5/16",
        "pret.cycle_v 2.3.0": "6/18 5/5 2/8 5/16",
        "pret.etapes 2.3.0": "6/18 5/5 2/8 5/16",
        "pret.flux 2.3.0": "5/18 4/5 2/8 5/16",
        "pret.hybride 1.3.0": "7/18 5/5 2/8 5/16",
        "pret.iterations_courtes 2.3.0": "5/18 4/5 2/8 4/16",
        "pret.safe 1.3.0": "5/18 4/5 2/8 4/16",
        "pret.services 2.3.0": "6/18 5/5 3/8 8/16",
      }
    `);
  });

  it('les champs ajoutés sont rangés dans deux sections repliées de la fiche d’un document, facultatifs', () => {
    const doc = simpleMethod.objectTypes.find((t) => t.key === 'document')!;
    const before = simpleMethod_1_13_0.objectTypes.find((t) => t.key === 'document')!;
    const added = doc.fields.filter((f) => !before.fields.some((b) => b.key === f.key));
    expect(added.length).toBe(16);
    expect(added.every((f) => !f.required && !f.formula)).toBe(true);
    const collapsed = doc.form!.sections.filter((s) => s.collapsed).flatMap((s) => s.fields);
    expect(added.map((f) => f.key).sort()).toEqual([...collapsed].sort());
    expect(doc.form!.sections.find((s) => !s.collapsed)!.fields).toEqual(before.fields.map((f) => f.key));
  });

  it('Méthode par phases : les champs ajoutés sont ceux de la Méthode simple, sans rien d’autre de changé au type Document', () => {
    const de = (d: typeof simpleMethod) => d.objectTypes.find((t) => t.key === 'document')!;
    const ajoutes = (now: typeof simpleMethod, old: typeof simpleMethod) => de(now).fields.filter((f) => !de(old).fields.some((b) => b.key === f.key));
    const phases = ajoutes(phasesMethod, phasesMethod_1_11_0);
    expect(phases.map((f) => [f.key, f.type])).toEqual(ajoutes(simpleMethod, simpleMethod_1_13_0).map((f) => [f.key, f.type]));
    expect(phases.every((f) => !f.required && !f.formula)).toBe(true);
    expect(de(phasesMethod).fields.filter((f) => !phases.includes(f))).toEqual(de(phasesMethod_1_11_0).fields);
  });
});

describe.each([
  { nom: 'Méthode simple', methodKey: 'builtin.simple', de: '1.13.0', vers: '1.14.0' },
  { nom: 'Méthode par phases', methodKey: 'builtin.phases', de: '1.11.0', vers: '1.12.0' },
])('STU-08 — passage d’un projet de la $nom $de à la $vers', ({ methodKey, de, vers }) => {
  let env: TestEnv;
  let app: BackendApp;
  beforeEach(async () => {
    env = testEnv();
    app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace fictif' });
  });
  afterEach(() => env.cleanup());

  it('aucune perte, aucun blocage, aucun état à choisir ; éléments et valeurs gardés', async () => {
    const p = await app.call('projects.create', { name: 'Ancien', methodKey, methodVersion: de, fields: { contexte: 'Contexte gardé', enveloppe_budgetaire: 1000 } });
    const a = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action gardée', fields: { responsable: 'Camille Exemple' } });
    const d = await app.call('items.create', { projectId: p.id, typeKey: 'document', title: 'Document gardé', fields: { description: 'Texte' } });
    const plan = await app.call('projects.migrationPlan', { id: p.id, toVersion: vers });
    expect(plan.blocking).toEqual([]);
    expect(plan.dataLoss).toEqual([]);
    const fresh = (await app.call('projects.get', { id: p.id })).project;
    const r = await app.call('projects.migrate', { id: p.id, rev: fresh.rev, toVersion: vers });
    expect(r.project.methodVersion).toBe(vers);
    expect(r.project.fields).toMatchObject({ contexte: 'Contexte gardé', enveloppe_budgetaire: 1000 });
    const items = await app.call('items.list', { projectId: p.id });
    expect(items.find((i) => i.id === a.id)).toMatchObject({ title: 'Action gardée', fields: { responsable: 'Camille Exemple' } });
    expect(items.find((i) => i.id === d.id)).toMatchObject({ title: 'Document gardé', fields: { description: 'Texte' } });
  });
});

describe.each([
  { nom: 'Méthode simple', def: simpleMethod },
  { nom: 'Méthode par phases', def: phasesMethod },
])('STU-08 — « Créer ce livrable » sur la $nom courante', ({ def }) => {
  let env: TestEnv;
  let app: BackendApp;
  beforeEach(async () => {
    env = testEnv();
    app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace fictif' });
  });
  afterEach(() => env.cleanup());

  const call: StepCall = (method, params) => app.call(method as never, params as never) as never;

  it('procès-verbal de mise en production : les rubriques saisies sur le document sont reprises, aucune n’est signalée absente', async () => {
    const p = await app.call('projects.create', { name: 'Portail', code: 'POR', methodKey: def.key, fields: { chef_projet: 'Camille Exemple' } });
    const r = await createDeliverable(call, { libraryKey: 'generique.pv_mep', def, docTypeKey: 'document' });
    expect(r.ok).toBe(true);
    const fields = { objet: 'Nouveau portail', version_livree: '2.0', fenetre: 'Samedi 8 h – 12 h', participants: 'Camille, Alex', retour_arriere: 'Restaurer la version 1.4', reserves: 'Lenteur à surveiller' };
    const g = await app.call('documents.generate', { projectId: p.id, templateId: (r as { templateId: string }).templateId, title: 'PV', fields });
    const missing = g.report.missing.map((m) => m.slot);
    for (const slot of Object.keys(fields)) expect(missing, slot).not.toContain(slot);
  });

  it('dossier d’exploitation : service, contacts, exploitation et remise repris du document', async () => {
    const p = await app.call('projects.create', { name: 'Portail', code: 'POR', methodKey: def.key, fields: { chef_projet: 'Camille Exemple' } });
    const r = await createDeliverable(call, { libraryKey: 'generique.dossier_exploitation', def, docTypeKey: 'document' });
    expect(r.ok).toBe(true);
    const fields = {
      service: 'Portail des demandes',
      date_mise_en_service: '2026-12-01',
      responsable_service: 'Alex Exemple',
      contacts: 'Support : poste 1234',
      exploitation: 'Purge hebdomadaire',
      supervision: 'Sonde toutes les 5 minutes',
      sauvegardes: 'Chaque nuit',
      reprise: 'Restauration de la veille',
      remis_a: 'Équipe support',
      date_remise: '2026-12-15',
    };
    const g = await app.call('documents.generate', { projectId: p.id, templateId: (r as { templateId: string }).templateId, title: 'Dossier', fields });
    const missing = g.report.missing.map((m) => m.slot);
    for (const slot of Object.keys(fields)) expect(missing, slot).not.toContain(slot);
  });

  it('modèle préparé dans la version d’avant : gardé pour elle, un second est préparé pour la nouvelle, puis repris', async () => {
    const before = def.key === simpleMethod.key ? simpleMethod_1_13_0 : phasesMethod_1_11_0;
    const step = (d: typeof simpleMethod, writeRefusal: string | null = null) => createDeliverable(call, { libraryKey: 'generique.pv_mep', def: d, docTypeKey: 'document', writeRefusal });
    const old = await step(before);
    expect(old).toMatchObject({ ok: true, reused: false });
    const oldId = (old as { templateId: string }).templateId;
    // Sans droit d'écrire les modèles : l'ancien sert encore, comme avant.
    expect(await step(def, 'Refus')).toEqual({ ok: true, templateId: oldId, reused: true });
    const now = await step(def);
    expect(now).toMatchObject({ ok: true, reused: false });
    const newId = (now as { templateId: string }).templateId;
    expect(newId).not.toBe(oldId);
    expect((await app.call('documents.getTemplate', { templateId: newId })).name).toBe(`Procès-verbal de mise en production (modèle générique, méthode ${def.version})`);
    expect(await step(def)).toEqual({ ok: true, templateId: newId, reused: true });
    expect(await step(before)).toEqual({ ok: true, templateId: oldId, reused: true });

    const p = await app.call('projects.create', { name: 'Portail', code: 'POR', methodKey: def.key });
    const g = await app.call('documents.generate', { projectId: p.id, templateId: newId, title: 'PV', fields: { objet: 'Nouveau portail', version_livree: '2.0' } });
    expect(g.report.missing.map((m) => m.slot)).not.toContain('objet');
    // La recherche ne montre ni ne compte la signature invisible du repère.
    const [hit] = await app.call('documents.search', { projectId: p.id, query: 'signataires : à' });
    expect(hit!.excerpt).toContain('À rédiger : signataires');
    expect(hit!.excerpt).not.toMatch(/[\u200c\u200d]/);
  });

  it('note de cadrage, déjà complète dans la version d’avant : le même modèle est repris, sans second modèle', async () => {
    const before = def.key === simpleMethod.key ? simpleMethod_1_13_0 : phasesMethod_1_11_0;
    const old = await createDeliverable(call, { libraryKey: 'generique.note_cadrage', def: before, docTypeKey: 'document' });
    expect(await createDeliverable(call, { libraryKey: 'generique.note_cadrage', def, docTypeKey: 'document' })).toEqual({ ...old, reused: true });
  });
});
