/**
 * D-352 (audit du 2026-12-11, US-026 FUN-01 et US-027 FUN-04), par l'API réelle du produit, sur les méthodes fournies courantes
 * (aucune méthode d'essai) :
 *  - les blocs de modules des deux méthodes passent le contrôle des modules installés (`methods.validate`) ;
 *  - Méthode simple et Méthode par phases courantes (1.10.0 et 1.8.0 depuis D-362, mêmes types que 1.9.0 et 1.7.0) : une partie prenante cotée et une communication prévue se créent ;
 *  - Méthode par phases 1.7.0 : un marché, une commande et une facture comptent dans `procurement.summary` ; une campagne de
 *    recette compte une exécution réussie, une en échec et l'anomalie qui en découle ;
 *  - la note de cadrage générée pour un projet dont la fiche est remplie ne porte aucune « [Valeur absente : …] » ni section
 *    « À rédiger », pour les deux méthodes ;
 *  - un projet resté en Méthode simple 1.8.0 qui passe en 1.9.0 voit la perte des deux anciens champs annoncée par le plan
 *    (confirmation demandée ; valeurs gardées dans l'historique), comme pour la Méthode par phases 1.5.0 (D-312).
 * Valeurs attendues écrites à la main.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod, simpleMethod } from '../../src/core/methods/builtin';
import { qualityOverview } from '../../src/core/quality/campaigns';
import { resolveQualityConfig } from '../../src/core/quality/config';
import { createDeliverable } from '../../src/renderer/features/documents/create-deliverable-steps';
import type { StepCall } from '../../src/renderer/features/documents/example-model-steps';
import { passerCommande } from '../helpers/achats';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace fictif' });
});
afterEach(() => env.cleanup());

const CADRAGE: Record<string, string | number> = {
  objectifs: 'Réduire de moitié le délai de traitement',
  contexte: 'Outil de demandes vieillissant',
  besoin: 'Suivre chaque demande de bout en bout',
  perimetre: 'Services techniques',
  exclusions: 'Écoles',
  parties_prenantes: 'Services techniques, accueil',
  contraintes: 'Livraison avant l’été',
  hypotheses: 'Données de l’ancien outil reprenables',
  jalons: 'Pilote en mars, généralisation en juin',
  enveloppe_budgetaire: 45000,
  moyens: 'Deux personnes à mi-temps',
  organisation: 'Comité mensuel',
  decisions_attendues: 'Lancer la réalisation',
  criteres_reussite: 'Délai moyen sous dix jours',
};

const stepCall = ((m: string, p: unknown) => app.call(m as never, p as never)) as StepCall;

async function noteDeCadrage(def: MethodDefinition, projectId: string): Promise<string> {
  const r = await createDeliverable(stepCall, { libraryKey: 'generique.note_cadrage', def, docTypeKey: 'document' });
  expect(r.ok).toBe(true);
  if (!r.ok) throw new Error('note de cadrage non préparée');
  const g = await app.call('documents.generate', { projectId, templateId: r.templateId, title: 'Note de cadrage' });
  expect(g.report.missing).toEqual([]);
  return (await app.call('documents.previewFile', { documentId: g.document.item.id })).paragraphs.join('\n');
}

describe('D-352 — modules des méthodes fournies courantes', () => {
  it('les blocs de modules passent le contrôle des modules installés', async () => {
    for (const def of [simpleMethod, phasesMethod] as MethodDefinition[]) {
      expect((await app.call('methods.validate', { definition: def })).issues, `${def.key}@${def.version}`).toEqual([]);
    }
    expect(Object.keys(simpleMethod.modules ?? {}).sort()).toEqual(['checklists', 'finance', 'followups', 'raid', 'risks', 'stakeholders']);
    expect(Object.keys(phasesMethod.modules ?? {}).sort()).toEqual(['changes', 'checklists', 'deliverables', 'finance', 'followups', 'procurement', 'quality', 'raid', 'risks', 'stakeholders', 'visits']);
  });

  for (const [label, key, version] of [
    ['Méthode simple', 'builtin.simple', '1.18.0'],
    ['Méthode par phases', 'builtin.phases', '1.17.0'],
  ] as const) {
    it(`${label} : projet neuf en ${version}, partie prenante et communication prévue, note de cadrage complète`, async () => {
      const p = await app.call('projects.create', { name: 'Demandes', code: 'DEM', methodKey: key, fields: { ...CADRAGE, chef_projet: 'Camille Exemple' } });
      expect(p.methodVersion).toBe(version);
      const pp = await app.call('items.create', { projectId: p.id, typeKey: 'partie_prenante', title: 'Services techniques', fields: { influence: 'forte', interet: 'fort', attentes: 'Être consultés avant chaque jalon' } });
      expect(pp.ref).toBe('PP-1');
      const cp = await app.call('items.create', { projectId: p.id, typeKey: 'communication_prevue', title: 'Annonce du pilote', fields: { destinataire: pp.id, echeance: '2027-03-01' } });
      expect(cp.state).toBe('a_faire');
      await app.call('items.create', { projectId: p.id, typeKey: 'risque', title: 'Retard du prestataire', fields: { probabilite: 'probable', impact: 'fort' } });

      const def = (await app.call('methods.get', { key, version })).definition;
      const text = await noteDeCadrage(def, p.id);
      expect(text).not.toContain('À compléter : ');
      expect(text).not.toMatch(/À rédiger/);
      for (const v of ['Outil de demandes vieillissant', 'Services techniques, accueil', 'Comité mensuel', 'Délai moyen sous dix jours', 'Camille Exemple', 'Retard du prestataire']) expect(text).toContain(v);
    });
  }
});

describe('D-352 — Méthode par phases 1.7.0 : marchés et recette', () => {
  it('marché, commande et facture comptés ; campagne de recette avec exécutions et anomalie', async () => {
    const p = await app.call('projects.create', { name: 'Téléphonie', methodKey: 'builtin.phases' });
    const fo = await app.call('items.create', { projectId: p.id, typeKey: 'fournisseur', title: 'Opérateur fictif' });
    const mc = await app.call('items.create', { projectId: p.id, typeKey: 'marche', title: 'Téléphonie fixe', fields: { numero: 'M-2027-01', titulaire: fo.id, montant_initial: 20000, date_fin: '2030-12-31' } });
    const bc = await app.call('items.create', { projectId: p.id, typeKey: 'commande', title: 'Postes', fields: { marche: mc.id, fournisseur: fo.id, montant: 8000, date_piece: '2027-01-10' } });
    await passerCommande((method, params) => app.call(method as never, params as never), bc.id);
    await app.call('items.create', { projectId: p.id, typeKey: 'facture', title: 'Facture postes', fields: { marche: mc.id, commande: bc.id, fournisseur: fo.id, montant: 8000, date_piece: '2027-02-01' } });
    const s = await app.call('procurement.summary', { projectId: p.id });
    expect(s.configured).toBe(true);
    const row = s.contracts.find((c) => c.id === mc.id)!;
    expect(row).toMatchObject({ number: 'M-2027-01', initial: 20000, ordered: 8000, invoiced: 8000 });
    expect(row.pieceIds).toHaveLength(2);

    const ct1 = await app.call('items.create', { projectId: p.id, typeKey: 'cas_de_test', title: 'Appel sortant', fields: { resultat_attendu: 'Tonalité' } });
    const ct2 = await app.call('items.create', { projectId: p.id, typeKey: 'cas_de_test', title: 'Messagerie vocale', fields: { resultat_attendu: 'Message déposé' } });
    const ca = await app.call('items.create', { projectId: p.id, typeKey: 'campagne', title: 'Recette du pilote', fields: { debut: '2027-03-01', fin: '2027-03-15' } });
    expect(ca.ref).toBe('CA-1');
    const ex1 = await app.call('items.create', { projectId: p.id, typeKey: 'execution', title: 'Appel sortant, pilote', fields: { cas_de_test: ct1.id, campagne: ca.id } });
    await app.call('items.transition', { id: ex1.id, rev: ex1.rev, to: 'reussie' });
    const ex2 = await app.call('items.create', { projectId: p.id, typeKey: 'execution', title: 'Messagerie, pilote', fields: { cas_de_test: ct2.id, campagne: ca.id } });
    // Passer en échec demande le résultat obtenu.
    await expect(app.call('items.transition', { id: ex2.id, rev: ex2.rev, to: 'en_echec' })).rejects.toBeTruthy();
    const ex2b = await app.call('items.update', { id: ex2.id, rev: ex2.rev, fields: { resultat_obtenu: 'Aucun message' } });
    await app.call('items.transition', { id: ex2b.id, rev: ex2b.rev, to: 'en_echec' });
    await app.call('items.create', { projectId: p.id, typeKey: 'anomalie', title: 'Messagerie muette', fields: { execution: ex2.id, gravite: 'majeure' } });
    await app.call('items.create', { projectId: p.id, typeKey: 'reserve', title: 'Messagerie à reprendre', fields: { campagne: ca.id } });

    const def = (await app.call('methods.get', { key: 'builtin.phases', version: '1.7.0' })).definition;
    const cfg = resolveQualityConfig(def).config!;
    const items = await app.call('items.list', { projectId: p.id });
    const o = qualityOverview(def, cfg, items);
    const camp = o.campaigns.find((c) => c.id === ca.id)!;
    expect(camp.executions).toMatchObject({ passed: 1, failed: 1, total: 2 });
    expect(camp.anomalies.open).toBe(1);
    expect(camp.anomalies.bySeverity.filter((x) => x.count > 0).map((x) => [x.key, x.count])).toEqual([['majeure', 1]]);
    expect(camp.reserves.open).toBe(1);
  });
});

describe('D-352 — passage de la Méthode simple 1.8.0 à la 1.9.0', () => {
  it('le plan annonce la perte de « objectif » et « responsable » (devenus « objectifs » et « chef_projet »), valeurs comprises ; les types ajoutés sont dits', async () => {
    const p0 = await app.call('projects.create', { name: 'Ancien', methodKey: 'builtin.simple', methodVersion: '1.8.0' });
    const p1 = await app.call('projects.update', { id: p0.id, rev: p0.rev, fields: { objectif: 'Un objectif', responsable: 'Camille Exemple' } });
    const plan = await app.call('projects.migrationPlan', { id: p1.id, toVersion: '1.9.0' });
    expect(plan.blocking).toEqual([]);
    expect(plan.dataLoss.map((l) => [l.itemId, l.field, l.value]).sort()).toEqual([
      [null, 'objectif', 'Un objectif'],
      [null, 'responsable', 'Camille Exemple'],
    ]);
    expect(plan.types.find((t) => t.typeKey === 'partie_prenante')).toMatchObject({ change: 'added', itemCount: 0 });
  });
});
