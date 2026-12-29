/**
 * BAO-10 étape 2 — module « procurement » en lecture, mode individuel : configuration, validation du bloc par le module
 * (publication d'une méthode), résumé calculé depuis les objets du projet (références réelles, champ calculé du préavis).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { toIsoDate } from '../../src/core/domain/dates';
import { withRecommendedFinance } from '../../src/core/finance';
import { withRecommendedProcurement } from '../../src/core/procurement';
import { passerCommande } from '../helpers/achats';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

async function workspace() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  return app;
}

async function procurementMethod(app: BackendApp, settings: Record<string, unknown> = {}): Promise<string> {
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.marches', name: 'Méthode marchés' });
  const def: MethodDefinition = withRecommendedProcurement(withRecommendedFinance(draft.definition));
  def.modules!.procurement = { ...(def.modules!.procurement as object), ...settings };
  await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
  await app.call('methods.publish', { key: draft.key, version: draft.version });
  return draft.key;
}

describe('procurement : module en lecture (mode individuel)', () => {
  it('config, validateConfig et summary calculé depuis les objets', async () => {
    const app = await workspace();
    const p = await app.call('projects.create', { name: 'Achats', methodKey: await procurementMethod(app, { warningRatio: 0.8 }) });
    const cfg = await app.call('procurement.config', { projectId: p.id });
    expect(cfg.source).toBe('method');
    expect(cfg.config!.warningRatio).toBe(0.8);

    const fo = await app.call('items.create', { projectId: p.id, typeKey: 'fournisseur', title: 'Fournisseur Exemple' });
    const mc = await app.call('items.create', {
      projectId: p.id,
      typeKey: 'marche',
      title: 'Marché de maintenance',
      fields: { numero: 'M-1', titulaire: fo.id, montant_initial: 1000, plafond: 1000, date_fin: '2030-12-31', preavis_jours: 60 },
    });
    expect(mc.fields.date_limite_preavis).toBe('2030-11-01');
    const av = await app.call('items.create', { projectId: p.id, typeKey: 'avenant', title: 'Avenant 1', fields: { marche: mc.id, montant: 200 } });
    // D-866 : pas encore signé, il ne compte pas ; signé, il compte. Le marché est signé avant qu'on y commande.
    expect((await app.call('procurement.summary', { projectId: p.id })).contracts[0]).toMatchObject({ amendmentsTotal: 0, amendmentsPending: 200, current: 1000 });
    await app.call('items.transition', { id: av.id, rev: av.rev, to: 'en_cours' });
    await app.call('items.transition', { id: mc.id, rev: mc.rev, to: 'notifie' });
    const ligne = await app.call('items.create', { projectId: p.id, typeKey: 'ligne_budgetaire', title: 'Ligne 1', fields: { montant_prevu: 5000 } });
    const bc = await app.call('items.create', { projectId: p.id, typeKey: 'commande', title: 'Commande 1', fields: { marche: mc.id, montant: 850, ligne_budgetaire: ligne.id } });
    await passerCommande((m, q) => app.call(m as never, q as never), bc.id);
    await app.call('items.create', { projectId: p.id, typeKey: 'facture', title: 'Facture 1', fields: { marche: mc.id, commande: bc.id, montant: 400, ligne_budgetaire: ligne.id } });

    const s = await app.call('procurement.summary', { projectId: p.id });
    expect(s.configured).toBe(true);
    expect(s.today).toBe(toIsoDate(new Date()));
    expect(s.budgetLinked).toBe(true);
    expect(s.contracts).toHaveLength(1);
    expect(s.contracts[0]).toMatchObject({ id: mc.id, initial: 1000, amendmentsTotal: 200, current: 1200, ordered: 850, invoiced: 400, cap: 1000, remaining: 150, noticeDeadline: '2030-11-01' });
    expect(s.contracts[0]!.supplier).toEqual({ itemId: fo.id, label: 'Fournisseur Exemple' });
    expect(s.alerts.map((a) => a.kind)).toEqual(['ceiling']);
    expect(s.pieces.find((x) => x.id === bc.id)!.budgetLineId).toBe(ligne.id);
    // Le budget saisi n'est pas touché (lecture seule).
    expect((await app.call('items.get', { id: ligne.id })).fields).toMatchObject({ montant_prevu: 5000 });
    expect((await app.call('items.get', { id: ligne.id })).fields.montant_engage).toBeUndefined();

    expect((await app.call('procurement.validateConfig', { block: { contracts: [] } })).issues[0]!.path).toBe('modules.procurement.contracts');
    expect((await app.call('procurement.validateConfig', { block: { contracts: [{ typeKey: 'x', initialAmountField: 'y' }] } })).issues).toEqual([]);
  }, 60_000);

  it('méthode sans bloc : non configuré ; bloc invalide refusé à la publication par le module', async () => {
    const app = await workspace();
    const p = await app.call('projects.create', { name: 'Sans', methodKey: 'builtin.simple' });
    expect(await app.call('procurement.config', { projectId: p.id })).toEqual({ config: null, source: 'none', issues: [] });
    expect((await app.call('procurement.summary', { projectId: p.id })).configured).toBe(false);

    const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.invalide', name: 'Invalide' });
    const def: MethodDefinition = { ...draft.definition, modules: { ...(draft.definition.modules ?? {}), procurement: { contracts: [{ typeKey: 'inconnu', initialAmountField: 'x' }] } } };
    const r = await app.call('methods.validate', { definition: def }).catch((e: unknown) => e);
    expect(JSON.stringify(r)).toContain('modules.procurement.contracts.0.typeKey');
  }, 60_000);
});

describe('étape 4 — date de paiement dans le résumé (D-270, réponses 3 et 6)', () => {
  it('paidDate lu comme la date', async () => {
    const app = await workspace();
    const p = await app.call('projects.create', { name: 'Paiements', methodKey: await procurementMethod(app) });
    const mc = await app.call('items.create', { projectId: p.id, typeKey: 'marche', title: 'Marché payé', fields: { montant_initial: 9000 } });
    const ligne = await app.call('items.create', { projectId: p.id, typeKey: 'ligne_budgetaire', title: 'Ligne P', fields: { montant_prevu: 9000 } });
    const bc = await app.call('items.create', { projectId: p.id, typeKey: 'commande', title: 'Commande P', fields: { marche: mc.id, montant: 6000, date_piece: '2026-03-10', ligne_budgetaire: ligne.id } });
    await passerCommande((m, q) => app.call(m as never, q as never), bc.id);
    const fa1 = await app.call('items.create', {
      projectId: p.id,
      typeKey: 'facture',
      title: 'Facture SECRET-PAYEE',
      fields: { marche: mc.id, commande: bc.id, montant: 2000, date_piece: '2026-12-20', date_paiement: '2027-01-10', ligne_budgetaire: ligne.id },
    });
    const fa2 = await app.call('items.create', { projectId: p.id, typeKey: 'facture', title: 'Facture SECRET-NONPAYEE', fields: { marche: mc.id, commande: bc.id, montant: 1000, ligne_budgetaire: ligne.id } });

    const s = await app.call('procurement.summary', { projectId: p.id });
    const row = (id: string) => s.pieces.find((x) => x.id === id)!;
    expect(row(fa1.id)).toMatchObject({ date: '2026-12-20', paidDate: '2027-01-10' });
    expect(row(fa2.id)).toMatchObject({ date: null, paidDate: null });
    expect(row(bc.id)).toMatchObject({ date: '2026-03-10', paidDate: null });
    // Montants du marché inchangés : une facture compte dans le facturé, payée ou non.
    expect(s.contracts[0]).toMatchObject({ ordered: 6000, invoiced: 3000 });
  }, 60_000);
});
