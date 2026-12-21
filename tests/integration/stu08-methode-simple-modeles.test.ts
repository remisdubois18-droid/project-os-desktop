/**
 * STU-08 (audit du 21/12/2026) : la Méthode simple fournie remplit ses propres modèles de documents.
 * - Chaque modèle que « Créer ce livrable » propose est rempli à 80 % au moins de ses rubriques par la Méthode simple courante
 *   (règle unique de `deliverableGaps`, D-356 : rubrique « à rédiger » ou « à relier » = non remplie). La Méthode par phases,
 *   qui n'a pas changé de version dans ce chantier, reste sous le seuil pour deux modèles : écart connu, figé ici pour qu'il ne
 *   s'aggrave pas et pour qu'un progrès oblige à relever le seuil.
 * - 1.14.0 = 1.13.0 + champs du type Document : un projet resté en 1.13.0 y passe sans perte ni blocage, ses documents gardés.
 * - Le procès-verbal de mise en production et le dossier d'exploitation, préparés par « Créer ce livrable » sur un projet en
 *   1.14.0, se génèrent avec les valeurs saisies sur le document, sans marqueur pour ces rubriques.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { deliverableGaps } from '../../src/core/documents/deliverable-gaps';
import { PROJECT_DELIVERABLES } from '../../src/core/documents/library-deliverables';
import { phasesMethod, simpleMethod } from '../../src/core/methods/builtin';
import { simpleMethod_1_13_0 } from '../../src/core/methods/builtin/simple-1.13.0';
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

  it('Méthode par phases : sous le seuil pour deux modèles, écart connu (prochaine version de cette méthode)', () => {
    const c = coverage(phasesMethod);
    const below = Object.entries(c)
      .filter(([, v]) => v.filled / v.total < SEUIL)
      .map(([k, v]) => [k, `${v.filled}/${v.total}`]);
    expect(below).toEqual([
      ['generique.pv_mep', '3/8'],
      ['generique.dossier_exploitation', '5/16'],
    ]);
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
});

describe('STU-08 — passage d’un projet de la Méthode simple 1.13.0 à la 1.14.0', () => {
  let env: TestEnv;
  let app: BackendApp;
  beforeEach(async () => {
    env = testEnv();
    app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace fictif' });
  });
  afterEach(() => env.cleanup());

  it('aucune perte, aucun blocage, aucun état à choisir ; éléments et valeurs gardés', async () => {
    const p = await app.call('projects.create', { name: 'Ancien', methodKey: 'builtin.simple', methodVersion: '1.13.0', fields: { contexte: 'Contexte gardé', enveloppe_budgetaire: 1000 } });
    const a = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action gardée', fields: { responsable: 'Camille Exemple' } });
    const d = await app.call('items.create', { projectId: p.id, typeKey: 'document', title: 'Document gardé', fields: { description: 'Texte' } });
    const plan = await app.call('projects.migrationPlan', { id: p.id, toVersion: '1.14.0' });
    expect(plan.blocking).toEqual([]);
    expect(plan.dataLoss).toEqual([]);
    const fresh = (await app.call('projects.get', { id: p.id })).project;
    const r = await app.call('projects.migrate', { id: p.id, rev: fresh.rev, toVersion: '1.14.0' });
    expect(r.project.methodVersion).toBe('1.14.0');
    expect(r.project.fields).toMatchObject({ contexte: 'Contexte gardé', enveloppe_budgetaire: 1000 });
    const items = await app.call('items.list', { projectId: p.id });
    expect(items.find((i) => i.id === a.id)).toMatchObject({ title: 'Action gardée', fields: { responsable: 'Camille Exemple' } });
    expect(items.find((i) => i.id === d.id)).toMatchObject({ title: 'Document gardé', fields: { description: 'Texte' } });
  });
});

describe('STU-08 — « Créer ce livrable » sur la Méthode simple 1.14.0', () => {
  let env: TestEnv;
  let app: BackendApp;
  beforeEach(async () => {
    env = testEnv();
    app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace fictif' });
  });
  afterEach(() => env.cleanup());

  const call: StepCall = (method, params) => app.call(method as never, params as never) as never;

  it('procès-verbal de mise en production : les rubriques saisies sur le document sont reprises, seule « Réserves » reste à compléter', async () => {
    const p = await app.call('projects.create', { name: 'Portail', code: 'POR', methodKey: 'builtin.simple', fields: { chef_projet: 'Camille Exemple' } });
    const r = await createDeliverable(call, { libraryKey: 'generique.pv_mep', def: simpleMethod, docTypeKey: 'document' });
    expect(r.ok).toBe(true);
    const fields = { objet: 'Nouveau portail', version_livree: '2.0', fenetre: 'Samedi 8 h – 12 h', participants: 'Camille, Alex', retour_arriere: 'Restaurer la version 1.4', reserves: 'Lenteur à surveiller' };
    const g = await app.call('documents.generate', { projectId: p.id, templateId: (r as { templateId: string }).templateId, title: 'PV', fields });
    const missing = g.report.missing.map((m) => m.slot);
    for (const slot of Object.keys(fields)) expect(missing, slot).not.toContain(slot);
  });

  it('dossier d’exploitation : service, contacts, exploitation et remise repris du document', async () => {
    const p = await app.call('projects.create', { name: 'Portail', code: 'POR', methodKey: 'builtin.simple', fields: { chef_projet: 'Camille Exemple' } });
    const r = await createDeliverable(call, { libraryKey: 'generique.dossier_exploitation', def: simpleMethod, docTypeKey: 'document' });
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
});
