/**
 * BAO-10 étape 2 — droits de `procurement.summary` (UC-08), sur le modèle de `finance.budget`
 * (`acces-fuites-listes.test.ts`) : un compte qui ne lit pas un type ne reçoit aucune désignation d'un objet illisible
 * (marché, avenant, pièce, fournisseur, alerte), dans toute la réponse sérialisée, explications comprises ; mode
 * individuel, administrateur et lecteur de tout l'espace reçoivent la même réponse (`toEqual`).
 * Limite écrite (comme le budget, en attente de D9) : les montants d'un marché lisible restent ceux du projet entier.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { ProcurementSummary } from '../../src/core/contracts/api/procurement';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedFinance } from '../../src/core/finance';
import { withRecommendedProcurement } from '../../src/core/procurement';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
const readType = (typeKey: string): AccessPermission => ({ grant: READ, scope: { kind: 'type', typeKey } });

async function member(app: BackendApp, ownerId: string, name: string, permissions: AccessPermission[]) {
  await app.call('access.selectAccount', { accountId: ownerId });
  const acc = await app.call('access.createAccount', { name });
  const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
  await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
  await app.call('access.selectAccount', { accountId: acc.id });
  return acc;
}

const leaks = (value: unknown, secrets: string[]) => {
  const text = JSON.stringify(value);
  return secrets.filter((s) => text.includes(s));
};

describe('procurement.summary : seuls les objets lisibles', () => {
  it('lecteur des marchés et commandes seulement : ni fournisseur, ni devis, ni avenant, ni facture, ni ligne illisibles', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.marches', name: 'Méthode marchés' });
    const def: MethodDefinition = withRecommendedProcurement(withRecommendedFinance(draft.definition));
    def.modules!.procurement = { ...(def.modules!.procurement as object), thresholds: [{ label: 'Seuil de la méthode', amount: 1 }] };
    await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
    await app.call('methods.publish', { key: draft.key, version: draft.version });
    const p = await app.call('projects.create', { name: 'Achats', methodKey: draft.key });

    const fo = await app.call('items.create', { projectId: p.id, typeKey: 'fournisseur', title: 'Fournisseur SECRET-FO' });
    const mc = await app.call('items.create', { projectId: p.id, typeKey: 'marche', title: 'Marché lisible', fields: { titulaire: fo.id, montant_initial: 100 } });
    const av = await app.call('items.create', { projectId: p.id, typeKey: 'avenant', title: 'Avenant SECRET-AV', fields: { marche: mc.id, montant: 10 } });
    const dv = await app.call('items.create', { projectId: p.id, typeKey: 'devis', title: 'Devis SECRET-DV', fields: { marche: mc.id, fournisseur: fo.id, montant: 40 } });
    const ligne = await app.call('items.create', { projectId: p.id, typeKey: 'ligne_budgetaire', title: 'Ligne SECRET-LB', fields: { montant_prevu: 500 } });
    const bc = await app.call('items.create', { projectId: p.id, typeKey: 'commande', title: 'Commande lisible', fields: { marche: mc.id, devis: dv.id, fournisseur: fo.id, montant: 40, ligne_budgetaire: ligne.id } });
    const fa = await app.call('items.create', { projectId: p.id, typeKey: 'facture', title: 'Facture SECRET-FA', fields: { marche: mc.id, montant: 5 } });
    const secrets = [fo, av, dv, ligne, fa].flatMap((i) => [i.title, i.id, i.ref]);

    const call = () => app.call('procurement.summary', { projectId: p.id }) as Promise<ProcurementSummary>;
    const individual = await call();
    // La ligne budgétaire n'est désignée que par son identifiant (ni titre ni référence dans la réponse).
    expect(leaks(individual, secrets)).toEqual(secrets.filter((x) => x !== ligne.title && x !== ligne.ref));
    expect(individual.alerts.map((a) => a.kind).sort()).toEqual(['threshold', 'without_order']);

    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    expect(await call()).toEqual(individual);

    await member(app, owner.id, 'Basile', [group('projects'), group('finance'), readType('marche'), readType('commande')]);
    await expect(app.call('items.get', { id: dv.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const seen = await call();
    expect(leaks(seen, secrets)).toEqual([]);
    expect(seen.contracts.map((c) => c.id)).toEqual([mc.id]);
    expect(seen.contracts[0]!.supplier).toBeNull();
    expect(seen.contracts[0]!.amendmentIds).toEqual([]);
    expect(seen.contracts[0]!.pieceIds).toEqual([bc.id]);
    expect(seen.pieces.map((x) => x.id)).toEqual([bc.id]);
    expect(seen.pieces[0]).toMatchObject({ contractId: mc.id, previousId: null, budgetLineId: null, supplier: null });
    expect(seen.amendments).toEqual([]);
    expect(seen.suppliers).toEqual([]);
    // Alerte du marché lisible gardée ; alerte de la facture illisible retirée.
    expect(seen.alerts.map((a) => a.itemId)).toEqual([mc.id]);
    // Explications et montants : ceux du projet entier (limite écrite), sans désignation d'objet.
    expect(seen.contracts[0]!.explanations).toEqual(individual.contracts[0]!.explanations);
    expect(seen.contracts[0]!.current).toBe(110);
    expect(seen.explanations).toEqual(individual.explanations);

    // Lecteur de tout l'espace : réponse entière.
    await member(app, owner.id, 'Lou', [{ grant: READ, scope: WS }]);
    expect(await call()).toEqual(individual);

    // Compte sans le groupe « Budget et charge » : lecture refusée.
    await member(app, owner.id, 'Nora', [group('projects'), readType('marche')]);
    await expect(call()).rejects.toMatchObject({ code: 'FORBIDDEN' });
  }, 60_000);
});
