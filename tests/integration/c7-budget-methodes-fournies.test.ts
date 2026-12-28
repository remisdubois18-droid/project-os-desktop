/**
 * Audit du 2026-12-16, chantier C7, constat FUN-N17 (D-393) : les deux méthodes proposées en premier suivent le budget.
 * Critère d'acceptation : un projet créé avec la méthode proposée par défaut a la rubrique Budget (module configuré), l'encart
 * du tableau de bord (même condition, CockpitView) et une valeur dans la colonne Budget du portefeuille. Par phases : une
 * commande et une facture reliées à une ligne sont comptées sur cette ligne. Aucun seuil d'alerte imposé.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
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

const create = async (projectId: string, typeKey: string, title: string, fields: Record<string, unknown>) =>
  (await app.call('items.create', { projectId, typeKey, title, fields } as never)).id;

describe('C7 — budget des méthodes fournies (FUN-N17)', () => {
  it.each([
    ['builtin.simple', '1.18.0'],
    ['builtin.phases', '1.16.0'],
  ])('%s %s : budget configuré, sans seuil, enveloppe = « Budget envisagé », colonne du portefeuille remplie', async (methodKey, version) => {
    const p = await app.call('projects.create', { name: 'Projet budgété', methodKey, fields: { enveloppe_budgetaire: 20000 } } as never);
    expect(p.methodVersion).toBe(version);
    const config = await app.call('finance.config', { projectId: p.id });
    expect(config.source).toBe('method');
    expect(config.issues).toEqual([]);
    expect(config.config?.budget?.warningRatio).toBeUndefined();
    // D-674 : la charge des actions se règle aussi dans les deux méthodes (elle n'existait pas en D-393).
    expect(config.config?.workload).toMatchObject({ unit: 'j', types: [{ typeKey: 'action', loadField: 'charge' }] });

    await create(p.id, 'ligne_budgetaire', 'Licences', { categorie: 'logiciel', montant_prevu: 10000, montant_engage: 6000, montant_realise: 3000 });
    const b = await app.call('finance.budget', { projectId: p.id });
    expect(b.configured).toBe(true);
    expect(b.totals).toMatchObject({ planned: 10000, committed: 6000, actual: 3000 });
    expect(b.envelope).toEqual({ label: 'Budget envisagé', value: 20000 });
    expect(b.alerts).toEqual([]);
    expect(b.byCategory.map((g) => g.label)).toContain('Logiciel');

    const row = (await app.call('portfolio.overview', { today: '2026-12-17' })).rows.find((r) => r.projectId === p.id)!;
    expect(row.budget).toMatchObject({ applicable: true });
    expect((row.budget as { value: unknown }).value).toMatchObject({ currency: '€', planned: 10000, committed: 6000, actual: 3000, overrun: false });
  });

  it('par phases : la commande et la facture reliées à une ligne y sont comptées', async () => {
    const p = await app.call('projects.create', { name: 'Achats', methodKey: 'builtin.phases' });
    const ligne = await create(p.id, 'ligne_budgetaire', 'Serveur', { montant_prevu: 5000 });
    await passerCommande((method, params) => app.call(method as never, params as never), await create(p.id, 'commande', 'Commande du serveur', { ligne_budgetaire: ligne, montant: 4200, date_piece: '2026-11-02' }));
    await create(p.id, 'facture', 'Facture du serveur', { ligne_budgetaire: ligne, montant: 4200, date_piece: '2026-11-20', date_paiement: '2026-12-01' });
    const b = await app.call('finance.budget', { projectId: p.id });
    const l = b.lines.find((x) => x.title === 'Serveur')!;
    expect(l.linked).toMatchObject({ committed: 4200, paid: 4200 });
    expect(b.totals.committed).toBe(4200);
    expect(b.totals.actual).toBe(4200);
  });

  it('par phases : un montant saisi sur la ligne ne s’ajoute pas à la pièce reliée, et la ligne avance sans ressaisie', async () => {
    const p = await app.call('projects.create', { name: 'Achats 2', methodKey: 'builtin.phases' });
    const ligne = await create(p.id, 'ligne_budgetaire', 'Licences', { montant_prevu: 3000, montant_engage: 2500, montant_realise: 2500 });
    await passerCommande((method, params) => app.call(method as never, params as never), await create(p.id, 'commande', 'Commande des licences', { ligne_budgetaire: ligne, montant: 2800, date_piece: '2026-11-02' }));
    const b = await app.call('finance.budget', { projectId: p.id });
    expect(b.totals.committed).toBe(2800);
    const cfg = (await import('../../src/core/methods/builtin/phases-1.10.0')).phasesMethod_1_10_0;
    const achat = cfg.workflows.find((w) => w.key === 'achat')!;
    for (const tr of (achat.transitions ?? []).filter((x) => x.to === 'commandee' || x.to === 'payee')) expect(tr.conditions ?? []).toEqual([]);
  });
});
