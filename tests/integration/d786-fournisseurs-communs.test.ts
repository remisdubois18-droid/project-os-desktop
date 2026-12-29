/** D-786 à D-788 : l'annuaire des fournisseurs et les marchés de tous les projets, par les vrais appels. */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { SupplierDirectory } from '../../src/core/suppliers';
import { projectMarkets, supplierLines } from '../../src/core/suppliers/markets';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Essai' });
});
afterEach(() => env.cleanup());

const vide = { otherNames: [] as string[], contact: '', phone: '', email: '', address: '', notes: '' };
const ajoute = (name: string, more: Partial<typeof vide> = {}) => app.call('suppliers.add', { ...vide, name, ...more });
const noms = async () => (await app.call('suppliers.list', {})).suppliers.map((s) => s.name);
const creer = (projectId: string, typeKey: string, title: string, fields: Record<string, string | number> = {}) => app.call('items.create', { projectId, typeKey, title, fields });

describe('D-786, annuaire', () => {
  it('ajoute, change, retire ; une fiche changée entre-temps ne s’écrase pas', async () => {
    const a = await ajoute(' Nord   Services ', { phone: '01 02', email: 'contact@exemple.fr' });
    expect(a).toMatchObject({ name: 'Nord Services', rev: 1 });
    const { id: _, ...valeurs } = a;
    const b = await app.call('suppliers.update', { ...valeurs, id: a.id, rev: 1, phone: '03 04' });
    expect(b).toMatchObject({ phone: '03 04', rev: 2, otherNames: [] });
    await expect(app.call('suppliers.update', { ...valeurs, id: a.id, rev: 1 })).rejects.toMatchObject({ code: 'CONFLICT' });
    // Rien de changé : ni révision, ni ligne au Journal.
    expect((await app.call('suppliers.update', { ...b, id: a.id })).rev).toBe(2);
    await expect(app.call('suppliers.remove', { id: a.id, rev: 1 })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(await app.call('suppliers.remove', { id: a.id, rev: 2 })).toEqual(b);
    expect(await noms()).toEqual([]);
    const journal = await app.call('history.list', { entityId: a.id });
    expect(journal.map((e) => e.action)).toEqual(['supplier.removed', 'supplier.updated', 'supplier.created']);
    // Le Journal dit ce qui change, jamais les coordonnées.
    expect(JSON.stringify(journal)).toContain('Téléphone');
    for (const secret of ['01 02', '03 04', 'contact@exemple.fr']) expect(JSON.stringify(journal)).not.toContain(secret);
  });

  it('un nom déjà pris est refusé, sous le nom où il est rangé ; renommer garde l’ancien nom', async () => {
    const nord = await ajoute('Nord Services');
    const { id, rev, ...valeurs } = nord;
    const renomme = await app.call('suppliers.update', { ...valeurs, id, rev, name: 'Groupe Nord' });
    expect(renomme.otherNames).toEqual(['Nord Services']);
    await expect(ajoute('NORD services')).rejects.toThrow(/sous le nom « Groupe Nord »/);
    await expect(ajoute('groupe nord')).rejects.toThrow(/déjà dans l’annuaire/);
    // Une simple majuscule n'est pas une autre écriture.
    expect((await app.call('suppliers.update', { ...renomme, name: 'GROUPE NORD' })).otherNames).toEqual(['Nord Services']);
  });

  it('ajoute en une fois les noms qui manquent, rattache une écriture et réunit deux fiches', async () => {
    const nord = await ajoute('Nord', { phone: '01' });
    const { added } = await app.call('suppliers.addNames', { names: ['NORD', 'Sud', 'sud ', 'Est'] });
    expect(added.map((s) => s.name)).toEqual(['Sud', 'Est']);
    expect((await app.call('suppliers.attachName', { id: nord.id, name: 'Nord SA' })).otherNames).toEqual(['Nord SA']);
    await expect(app.call('suppliers.attachName', { id: nord.id, name: 'Est' })).rejects.toMatchObject({ code: 'VALIDATION' });
    const sud = added[0]!;
    const { rev } = (await app.call('suppliers.list', {})).suppliers.find((s) => s.id === nord.id)!;
    await expect(app.call('suppliers.merge', { keepId: nord.id, keepRev: rev, otherId: nord.id, otherRev: rev })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await app.call('suppliers.merge', { keepId: nord.id, keepRev: rev, otherId: sud.id, otherRev: 1 })).toMatchObject({ name: 'Nord', phone: '01', otherNames: ['Nord SA', 'Sud'] });
    expect(await noms()).toEqual(['Est', 'Nord']);
  });
});

describe('D-787, marchés de tous les projets', () => {
  it('le même fournisseur dans deux projets fait une ligne, et les projets ne changent pas ; export PDF et Excel', async () => {
    const lus = [];
    const lignes: { projectId: string; id: string }[] = [];
    for (const [name, code, nom] of [['Écrans', 'ECR', 'Nord Services'], ['Réseau', 'RES', 'nord services']] as const) {
      const p = await app.call('projects.create', { name, code, methodKey: 'builtin.phases', methodVersion: '1.16.0' });
      const f = await creer(p.id, 'fournisseur', nom);
      const m = await creer(p.id, 'marche', `Marché ${name}`, { titulaire: f.id, montant_initial: 1000, date_fin: '2020-01-31' });
      // Une facture sans commande : comptée, et signalée.
      // Signé (D-866) : une facture sur un marché en préparation serait une alerte de plus.
      await app.call('items.transition', { id: m.id, rev: m.rev, to: 'notifie' });
      await creer(p.id, 'facture', 'Facture', { marche: m.id, montant: 100 });
      lignes.push({ projectId: p.id, id: m.id });
      lus.push({ project: { id: p.id, name }, markets: projectMarkets(await app.call('procurement.summary', { projectId: p.id })) });
    }
    const simple = await app.call('projects.create', { name: 'Sans achats', code: 'SAN', methodKey: 'builtin.simple' });
    expect(await app.call('procurement.summary', { projectId: simple.id })).toMatchObject({ configured: false, contracts: [], pieces: [] });

    await ajoute('Nord Services', { phone: '01 02' });
    const { suppliers } = await app.call('suppliers.list', {});
    const [ligne, ...reste] = supplierLines(lus, suppliers);
    expect(reste).toEqual([]);
    expect(ligne).toMatchObject({ name: 'Nord Services', openContracts: 2, alerts: 2, amounts: [{ currency: '€', ordered: 0, invoiced: 200 }] });
    expect(ligne!.projects).toHaveLength(2);
    expect(new SupplierDirectory(suppliers).find('NORD SERVICES')?.phone).toBe('01 02');

    const target = join(env.root, 'marches.xlsx');
    const ecrit = await app.call('documents.exportSheet', { sheet: { kind: 'markets', rows: [...lignes, { projectId: simple.id, id: lignes[0]!.id }] }, today: '2027-01-10', format: 'xlsx', targetPath: target });
    expect(ecrit.count).toBe(2);
    expect(existsSync(target)).toBe(true);
    await expect(app.call('documents.exportSheet', { sheet: { kind: 'markets', rows: [] }, today: '2027-01-10', format: 'xlsx', targetPath: join(env.root, 'v.xlsx') })).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});
